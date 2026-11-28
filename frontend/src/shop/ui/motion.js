// Chuyển động của cửa hàng. Mọi thứ ở đây chỉ phản hồi thao tác của người dùng: bấm nút, cuộn tới.
// Không có gì tự chạy khi người dùng bật "giảm chuyển động".

const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
export const prefersReducedMotion = () => reduceQuery.matches;

const REVEAL = '.card, .cat-tile, .section-head, .brew-tile, .gift-tile, .promise li, .values li, .order-card, .related h2, .brew-card, .photo';

// Hiện dần khi cuộn tới
let observer;

/** Đánh dấu các khối ở dưới màn hình để chúng hiện dần khi cuộn tới. Khối đã nhìn thấy sẵn thì giữ nguyên. */
export function revealWithin(root) {
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) return;
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        observer.unobserve(el);
        el.classList.add('in');
        // Xong thì bỏ lớp để các hiệu ứng rê chuột riêng của khối đó không bị ghi đè.
        setTimeout(() => el.classList.remove('reveal', 'in'), 1200);
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
  );

  const seen = new Map();
  for (const el of root.querySelectorAll(REVEAL)) {
    if (el.getBoundingClientRect().top < innerHeight * 0.92) continue;
    const parent = el.parentElement;
    const index = seen.get(parent) ?? 0;
    seen.set(parent, index + 1);
    el.style.setProperty('--i', String(Math.min(index, 6)));
    el.classList.add('reveal');
    observer.observe(el);
  }
}

// Thanh tiến độ cuộn
function initScrollProgress() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  bar.setAttribute('aria-hidden', 'true');
  header.append(bar);
  let pending = false;
  const update = () => {
    pending = false;
    // Hero trang chủ đi theo thanh cuộn: --hp chạy từ 0 (đầu trang) tới 1 (hero vừa khuất). Đọc kích thước trước khi ghi để không ép trình duyệt tính lại bố cục.
    const hero = prefersReducedMotion() ? null : document.querySelector('.hero');
    const heroProgress = hero ? Math.min(1, Math.max(0, scrollY / (hero.offsetHeight || 1))) : 0;
    hero?.style.setProperty('--hp', heroProgress.toFixed(3));
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.setProperty('--p', max > 0 ? String(Math.min(1, scrollY / max)) : '0');
    // Đầu trang thu gọn khi cuộn xuống; hạt trên logo xoay theo thanh cuộn.
    header.classList.toggle('is-stuck', scrollY > 60);
    header.style.setProperty('--spin', `${Math.round(scrollY * 0.18) % 360}deg`);
  };
  addEventListener(
    'scroll',
    () => {
      if (!pending) {
        pending = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
  addEventListener('resize', update);
  update();
}

// Mực loang khi bấm nút (như giọt mực đóng dấu), và chuyển trang loang ra từ chỗ vừa bấm
function initInk() {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const x = e.clientX;
      const y = e.clientY;
      // Chuyển trang kiểu mực loang: nhớ chỗ bấm để vòng loang bắt đầu từ đó.
      document.documentElement.style.setProperty('--vt-x', `${x}px`);
      document.documentElement.style.setProperty('--vt-y', `${y}px`);
      if (prefersReducedMotion()) return;
      const btn = e.target instanceof Element ? e.target.closest('.btn:not(:disabled), .taste-pill, .quiz-option') : null;
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const ink = document.createElement('span');
      ink.className = 'ink-drop';
      ink.setAttribute('aria-hidden', 'true');
      const size = Math.max(r.width, r.height) * 2.2;
      Object.assign(ink.style, { left: `${x - r.left - size / 2}px`, top: `${y - r.top - size / 2}px`, width: `${size}px`, height: `${size}px` });
      btn.append(ink);
      ink.addEventListener('animationend', () => ink.remove(), { once: true });
    },
    { passive: true, capture: true },
  );
}

// Số đếm lên khi hiện ra (dashboard)
let countObserver;
function animateNumber(el) {
  const text = el.textContent;
  const m = text.match(/\d[\d.]*(,\d+)?/);
  if (!m) return;
  const decimals = m[1] ? m[1].length - 1 : 0;
  const target = Number(m[0].replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(target) || target === 0) return;
  const start = performance.now();
  const dur = 900;
  const fmt = (v) => v.toLocaleString('vi-VN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - (1 - t) ** 3;
    el.textContent = text.replace(m[0], fmt(target * eased));
    if (t < 1) requestAnimationFrame(tick);
    else el.textContent = text;
  };
  requestAnimationFrame(tick);
}

export function countUpWithin(root) {
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) return;
  countObserver ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        countObserver.unobserve(entry.target);
        animateNumber(entry.target);
      }
    },
    { threshold: 0.6 },
  );
  for (const el of root.querySelectorAll('.kpi-value, [data-count]')) countObserver.observe(el);
}

// Chuyển trang: ô sản phẩm bay thành ảnh lớn ở trang chi tiết
function initSharedElement() {
  document.addEventListener(
    'click',
    (e) => {
      const link = e.target instanceof Element ? e.target.closest('a.card-link, a.gift-tile') : null;
      const tile = link?.querySelector('.art-tile');
      if (!tile || prefersReducedMotion()) return;
      for (const old of document.querySelectorAll('[data-vt]')) {
        old.style.viewTransitionName = '';
        delete old.dataset.vt;
      }
      tile.style.viewTransitionName = 'hero-art';
      tile.dataset.vt = '';
    },
    true,
  );
}

export function initMotion() {
  initScrollProgress();
  initSharedElement();
  initInk();
}

/** Đặt tên chuyển cảnh cho ảnh lớn ở trang sản phẩm để khớp với ô sản phẩm vừa bấm. */
export function pairHeroArt(art) {
  if (!art || prefersReducedMotion()) return;
  art.style.viewTransitionName = 'hero-art';
  art.dataset.vt = '';
}

/** Chạy một thay đổi DOM trong chuyển cảnh nếu trình duyệt hỗ trợ. */
export async function withTransition(update) {
  if (prefersReducedMotion() || typeof document.startViewTransition !== 'function') {
    await update();
    return;
  }
  let ran = false;
  const transition = document.startViewTransition(() => {
    ran = true;
    return update();
  });
  // Chuyển cảnh bị bỏ dở (người dùng bấm sang trang khác giữa chừng, tab bị ẩn…) là chuyện bình thường: nuốt lỗi.
  transition.ready.catch(() => {});
  transition.finished
    .catch(() => {})
    .finally(() => {
      for (const el of document.querySelectorAll('[data-vt]')) {
        el.style.viewTransitionName = '';
        delete el.dataset.vt;
      }
    });
  try {
    await transition.updateCallbackDone;
  } catch (error) {
    // Trình duyệt bỏ chuyển cảnh (tab ẩn, bị chồng bởi lần chuyển khác): không phải lỗi của trang. Lỗi thật thì ném tiếp.
    if (!(error instanceof DOMException)) throw error;
    if (!ran) await update();
  }
}

// Hình bay vào giỏ
/** Nhân đôi ô sản phẩm, cho bay theo đường cong tới biểu tượng giỏ rồi thu nhỏ. Trả về Promise khi hạ cánh. */
export function flyToCart(tile) {
  const cart = document.querySelector('.cart-btn');
  if (!tile || !cart || prefersReducedMotion() || !tile.animate) return Promise.resolve();

  const from = tile.getBoundingClientRect();
  const to = cart.getBoundingClientRect();
  const clone = tile.cloneNode(true);
  clone.classList.add('fly');
  clone.removeAttribute('data-vt');
  clone.removeAttribute('style');
  Object.assign(clone.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, viewTransitionName: '' });
  document.body.append(clone);

  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const animation = clone.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1, offset: 0 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 90}px) scale(0.55) rotate(-8deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(0.1) rotate(10deg)`, opacity: 0.6, offset: 1 },
    ],
    { duration: 760, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'forwards' },
  );
  return animation.finished.catch(() => {}).finally(() => clone.remove());
}

// Tim bắn ra khi bấm yêu thích
export function burstHearts(button) {
  if (prefersReducedMotion() || !button.animate) return;
  for (let i = 0; i < 9; i++) {
    const heart = document.createElement('span');
    heart.className = 'burst';
    heart.setAttribute('aria-hidden', 'true');
    heart.style.background = i % 3 === 0 ? 'var(--turmeric)' : i % 3 === 1 ? 'var(--lotus)' : 'var(--vermilion)';
    button.append(heart);
    const angle = (Math.PI * 2 * i) / 9 + Math.random() * 0.5;
    const distance = 26 + Math.random() * 22;
    heart
      .animate(
        [
          { transform: 'translate(0, 0) scale(0.4)', opacity: 1 },
          { transform: `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance - 10}px) scale(1.1)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${Math.cos(angle) * distance * 1.2}px, ${Math.sin(angle) * distance * 1.2 + 14}px) scale(0.5)`, opacity: 0 },
        ],
        { duration: 700 + Math.random() * 200, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
      )
      .finished.finally(() => heart.remove());
  }
}

// Hạt cà phê bắn ra từ giỏ khi hình sản phẩm hạ cánh
export function burstBeans(target) {
  if (!target || prefersReducedMotion() || !target.animate) return;
  const r = target.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  for (let i = 0; i < 10; i++) {
    const bean = document.createElement('span');
    bean.className = 'burst-bean';
    bean.setAttribute('aria-hidden', 'true');
    bean.style.cssText = `left:${cx}px;top:${cy}px;background-color:${i % 4 === 0 ? 'var(--honey)' : i % 4 === 1 ? 'var(--leaf-mid)' : 'var(--bean)'}`;
    document.body.append(bean);
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
    const dist = 38 + Math.random() * 44;
    bean
      .animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.3) rotate(0deg)', opacity: 1 },
          {
            transform: `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist}px)) scale(1) rotate(${120 + Math.random() * 160}deg)`,
            opacity: 1,
            offset: 0.55,
          },
          {
            transform: `translate(calc(-50% + ${Math.cos(angle) * dist * 1.25}px), calc(-50% + ${Math.sin(angle) * dist * 1.25 + 46}px)) scale(0.8) rotate(${260 + Math.random() * 200}deg)`,
            opacity: 0,
          },
        ],
        { duration: 760 + Math.random() * 240, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      )
      .finished.finally(() => bean.remove());
  }
}
