// Giá cá nhân hóa: ưu đãi theo lịch sử mua của chính khách, tính ở máy chủ để khách không tự sửa được số tiền.
//
// Quy tắc minh bạch, ai cũng áp dụng như nhau, chỉ dựa vào việc mua hàng (không dùng thông tin nhạy cảm).
// Ưu đãi cá nhân gắn với TÀI KHOẢN đã đăng nhập (không phải email gõ vào ô): khách chưa đăng nhập vẫn mua được nhưng không có
// ưu đãi cá nhân, và được mời đăng nhập hoặc tạo tài khoản để nhận:
//   1. Hạng thành viên theo tổng chi tiêu đã thanh toán: Bạc (từ 1.000.000 ₫) giảm 3%, Vàng (từ 3.000.000 ₫) giảm 5%.
//   2. Khách mới (chưa có đơn đã thanh toán) được "Chào bạn mới" giảm 5%. Hạng thành viên và "Chào bạn mới" không cộng dồn: lấy mức cao hơn.
//   3. Mã giới thiệu của bạn bè (chỉ đơn đầu tiên, không dùng mã của chính mình) giảm thêm 30.000 ₫.
//   4. Ưu đãi cá nhân và mã giảm giá phần trăm (LACHTACH10) không cộng dồn: khách được mức có lợi hơn. FREESHIP cộng dồn được.
// Hai chốt chặn để không bán lỗ: tổng ưu đãi cá nhân không quá 12% tạm tính và 150.000 ₫ một đơn; và doanh thu hàng hóa sau giảm
// không thấp hơn giá vốn cộng 10%. Mọi ưu đãi trả về kèm lý do để giao diện giải thích cho khách.

import { customerByCode, customerStats, getProduct } from '#database/repositories/index.js';
import { priceCart, PROMOS } from '#shared/commerce/pricing.js';

export const TIERS = [
  { id: 'vang', label: 'Thành viên Vàng', minSpendVnd: 3_000_000, rate: 0.05 },
  { id: 'bac', label: 'Thành viên Bạc', minSpendVnd: 1_000_000, rate: 0.03 },
  { id: 'thanh-vien', label: 'Thành viên', minSpendVnd: 0, rate: 0 },
];

export const RULES = {
  tierCapVnd: 100_000,
  welcomeRate: 0.05,
  welcomeCapVnd: 50_000,
  referralVnd: 30_000,
  maxRate: 0.12,
  maxVnd: 150_000,
  minMarginOverCost: 0.1,
};

export const tierFor = (spendVnd) => TIERS.find((t) => spendVnd >= t.minSpendVnd);

/** Phần còn thiếu để lên hạng kế tiếp, hoặc null nếu đã ở hạng cao nhất. */
export function nextTier(spendVnd) {
  const higher = [...TIERS].reverse().find((t) => t.minSpendVnd > spendVnd);
  return higher ? { id: higher.id, label: higher.label, remainingVnd: higher.minSpendVnd - spendVnd, rate: higher.rate } : null;
}

/**
 * Báo giá một giỏ hàng cho một khách. Không ghi gì vào cơ sở dữ liệu.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {{ lines: {id: string, variant?: string, qty: number}[], shipping?: string, promo?: string, account?: object|null, ref?: string }} input
 *   account: hàng trong bảng customers của khách đã đăng nhập, hoặc null nếu là khách vãng lai
 */
export function quote(db, { lines, shipping = 'standard', promo = '', account = null, ref = '', paymentFeeVnd = 0 }) {
  const lookup = (id) => {
    const p = getProduct(db, id);
    return p?.active ? p : undefined;
  };
  const stats = account ? customerStats(db, account.email) : { customer: null, orders: 0, spendVnd: 0, referrals: 0 };
  const tier = tierFor(stats.spendVnd);

  // Ưu đãi cá nhân theo tạm tính của các món còn bán.
  const plain = priceCart({ lines, country: 'VN', shipping, promo, lookup });
  const subtotal = plain.subtotalVnd;
  const offers = [];

  const loyalty = [];
  if (account && tier.rate > 0)
    loyalty.push({
      id: `tier-${tier.id}`,
      label: tier.label,
      vnd: Math.min(Math.round(subtotal * tier.rate), RULES.tierCapVnd),
      reason: `Bạn đã mua ${stats.orders} đơn, tổng ${stats.spendVnd.toLocaleString('vi-VN')} ₫: giảm ${Math.round(tier.rate * 100)}%`,
    });
  if (account && stats.orders === 0)
    loyalty.push({
      id: 'welcome',
      label: 'Chào bạn mới',
      vnd: Math.min(Math.round(subtotal * RULES.welcomeRate), RULES.welcomeCapVnd),
      reason: 'Đơn đầu tiên của bạn: giảm 5%, tối đa 50.000 ₫',
    });
  const best = loyalty.sort((a, b) => b.vnd - a.vnd)[0];
  if (best) offers.push(best);

  const referrer = ref ? customerByCode(db, ref) : null;
  if (account && referrer && stats.orders === 0 && referrer.id !== account.id) {
    offers.push({ id: 'referral', label: 'Bạn bè giới thiệu', vnd: RULES.referralVnd, reason: 'Mã giới thiệu của bạn bè: giảm 30.000 ₫ cho đơn đầu tiên' });
  }

  // Chốt chặn: tối đa 12% và 150.000 ₫; không thấp hơn giá vốn cộng 10%.
  let personal = offers.reduce((s, o) => s + o.vnd, 0);
  const notes = [];
  const capped = Math.min(personal, Math.round(subtotal * RULES.maxRate), RULES.maxVnd);
  if (capped < personal) notes.push('Ưu đãi được giới hạn tối đa 12% giá trị giỏ hàng và 150.000 ₫ mỗi đơn');
  personal = capped;

  // Mã phần trăm và ưu đãi cá nhân không cộng dồn: lấy mức cao hơn.
  const code = PROMOS[String(promo).trim().toUpperCase()];
  let priced = plain;
  let appliedPromo = plain.promo?.code ?? null;
  if (code?.type === 'percent') {
    if (personal > plain.discountVnd) {
      priced = priceCart({ lines, country: 'VN', shipping, promo: '', lookup });
      appliedPromo = null;
      notes.push(`Ưu đãi dành riêng cho bạn có lợi hơn mã ${code.code}, nên áp dụng ưu đãi dành riêng`);
    } else {
      personal = 0;
      offers.length = 0;
      notes.push(`Mã ${code.code} có lợi hơn ưu đãi dành riêng cho bạn, nên áp dụng mã`);
    }
  }

  // Giá vốn cộng 10%: không bán dưới mức này.
  const cost = priced.items.reduce((s, i) => s + i.product.costVnd * i.qty, 0);
  const floor = Math.ceil(cost * (1 + RULES.minMarginOverCost));
  const room = Math.max(0, priced.subtotalVnd - priced.discountVnd - floor);
  if (personal > room) {
    personal = room;
    notes.push('Ưu đãi được giảm để giữ giá không thấp hơn giá vốn cộng 10%');
  }

  // Chia lại số tiền thực tế cho từng ưu đãi (theo tỷ lệ) để các dòng cộng đúng bằng tổng.
  const rawSum = offers.reduce((s, o) => s + o.vnd, 0) || 1;
  let left = personal;
  const applied = offers.map((o, i) => {
    const vnd = i === offers.length - 1 ? left : Math.round((o.vnd / rawSum) * personal);
    left -= vnd;
    return { ...o, vnd };
  });

  return {
    ...priced,
    personal: {
      loggedIn: Boolean(account),
      tier: account ? { id: tier.id, label: tier.label, rate: tier.rate } : null,
      next: account ? nextTier(stats.spendVnd) : null,
      orders: stats.orders,
      spendVnd: stats.spendVnd,
      offers: applied.filter((o) => o.vnd > 0),
      notes,
      // Khách chưa đăng nhập: cho biết đăng nhập sẽ được gì để giao diện mời đăng nhập
      invite: account
        ? null
        : {
            welcomeRate: RULES.welcomeRate,
            welcomeCapVnd: RULES.welcomeCapVnd,
            referralVnd: RULES.referralVnd,
            tiers: TIERS.filter((t) => t.rate > 0)
              .map((t) => ({ label: t.label, minSpendVnd: t.minSpendVnd, rate: t.rate }))
              .sort((a, b) => a.minSpendVnd - b.minSpendVnd),
          },
    },
    personalDiscountVnd: personal,
    promoApplied: appliedPromo,
    paymentFeeVnd,
    totalVnd: priced.totalVnd - personal + paymentFeeVnd,
  };
}
