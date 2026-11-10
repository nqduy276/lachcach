// Nội dung các trang chính sách của cửa hàng. Chữ trong {{...}} được thay bằng thông tin cửa hàng nhập ở khu quản trị
// ({{store}}, {{address}}, {{phone}}, {{email}}, {{hours}}, {{taxId}}). Chủ cửa hàng cần đọc lại và điều chỉnh cho đúng thực tế
// kinh doanh của mình, và nhờ tư vấn pháp lý trước khi mở bán.

import { SHIPPING_ZONES } from '#shared/commerce/pricing.js';

const zone = SHIPPING_ZONES.domestic;
const money = (n) => `${n.toLocaleString('vi-VN')} ₫`;

export const POLICIES = [
  {
    slug: 'doi-tra',
    title: 'Chính sách đổi trả và hoàn tiền',
    sections: [
      [
        'Khi nào được đổi hoặc hoàn tiền',
        [
          'Hàng lỗi do sản xuất hoặc hư hỏng khi vận chuyển, giao sai sản phẩm hoặc sai số lượng: đổi sản phẩm mới hoặc hoàn tiền trong 14 ngày kể từ khi nhận hàng.',
          'Cà phê và trà đã mở gói không đổi trả vì lý do an toàn thực phẩm, trừ khi hàng hỏng hoặc giao sai.',
          'Dụng cụ pha và hộp quà còn nguyên vẹn, chưa sử dụng: đổi trong 7 ngày nếu bạn chưa ưng ý (khách chịu phí vận chuyển chiều đổi).',
        ],
      ],
      [
        'Cách yêu cầu',
        [
          'Liên hệ {{store}} qua email {{email}} hoặc điện thoại {{phone}} ({{hours}}), kèm mã đơn và ảnh chụp sản phẩm, bao bì, phiếu giao hàng.',
          'Chúng tôi phản hồi trong 24 giờ làm việc và hướng dẫn gửi hàng về nếu cần. Phí vận chuyển do {{store}} chịu khi lỗi thuộc về chúng tôi.',
        ],
      ],
      [
        'Hoàn tiền',
        [
          'Đơn chuyển khoản: hoàn về đúng tài khoản đã chuyển trong 7 ngày làm việc kể từ khi xác nhận đổi trả.',
          'Đơn thanh toán khi nhận hàng: hoàn bằng chuyển khoản vào tài khoản ngân hàng bạn cung cấp trong 7 ngày làm việc.',
          'Đơn hủy trước khi giao: hoàn đủ số tiền đã nhận (nếu có).',
        ],
      ],
    ],
  },
  {
    slug: 'van-chuyen',
    title: 'Chính sách vận chuyển và kiểm hàng',
    sections: [
      [
        'Phạm vi và thời gian',
        [
          '{{store}} giao hàng trong nước Việt Nam qua các đơn vị vận chuyển đối tác.',
          `Giao tiêu chuẩn: ${zone.options.standard.days}, phí ${money(zone.options.standard.vnd)}; miễn phí cho đơn từ ${money(zone.freeFromVnd)}.`,
          `Giao nhanh: ${zone.options.express.days}, phí ${money(zone.options.express.vnd)}.`,
          'Cà phê và trà được rang hoặc sao theo mẻ nhỏ rồi giao đi trong 48 giờ kể từ lúc làm xong; ngày rang, ngày sao in trên gói.',
          'Thời gian tính từ lúc đơn được xác nhận (đơn chuyển khoản tính từ lúc nhận được tiền), chưa gồm ngày lễ và vùng xa.',
        ],
      ],
      [
        'Theo dõi đơn',
        ['Khi giao cho vận chuyển, chúng tôi cập nhật mã vận đơn ở mục Đơn hàng của bạn. Bạn tra được đơn bằng mã đơn và email đặt hàng, không cần tài khoản.'],
      ],
      [
        'Kiểm hàng khi nhận',
        [
          'Bạn được kiểm tra bao bì ngoài khi nhận. Nếu hộp móp, rách hoặc ướt, hãy chụp ảnh ngay và báo cho chúng tôi trong 48 giờ để được xử lý.',
          'Không giao được (không liên lạc được, từ chối nhận): đơn có thể được hủy và hoàn tiền sau khi trừ phí vận chuyển phát sinh.',
        ],
      ],
    ],
  },
  {
    slug: 'thanh-toan',
    title: 'Chính sách thanh toán',
    sections: [
      [
        'Các cách thanh toán',
        [
          'Chuyển khoản ngân hàng: quét mã VietQR hoặc chuyển theo thông tin tài khoản hiển thị sau khi đặt hàng, ghi đúng nội dung chuyển khoản. Đơn được xác nhận khi {{store}} nhận được tiền.',
          'Thanh toán khi nhận hàng (COD): trả tiền mặt cho người giao hàng khi nhận; có thể phát sinh phí thu hộ nếu cửa hàng áp dụng (hiển thị trước khi đặt).',
        ],
      ],
      [
        'Giá và hóa đơn',
        [
          'Giá niêm yết bằng đồng Việt Nam. Hóa đơn điện tử được xuất theo quy định khi bạn yêu cầu ngay lúc đặt hàng hoặc trong 24 giờ sau khi nhận hàng, kèm mã số thuế.',
        ],
      ],
      [
        'Đơn chuyển khoản chưa nhận được tiền',
        [
          'Chúng tôi giữ hàng cho đơn chuyển khoản trong 24 giờ. Quá thời hạn mà chưa nhận được tiền, đơn tự hủy và hàng được trả về kho; bạn có thể đặt lại bất cứ lúc nào. Nếu đã chuyển khoản mà đơn bị hủy, hãy liên hệ để được xử lý ngay.',
        ],
      ],
    ],
  },
  {
    slug: 'bao-mat',
    title: 'Chính sách bảo mật thông tin',
    sections: [
      [
        'Chúng tôi thu thập gì và để làm gì',
        [
          'Họ tên, số điện thoại, email, địa chỉ giao hàng: để xử lý, giao đơn và liên hệ khi cần.',
          'Lịch sử đơn hàng và thông tin tài khoản (mật khẩu được lưu dạng mã băm, không đọc lại được): để bạn xem đơn và nhận ưu đãi theo hạng.',
          'Số đếm lượt xem và mua hàng ẩn danh, không gắn với danh tính: để cải thiện cửa hàng.',
          'Chúng tôi không lưu số thẻ ngân hàng.',
        ],
      ],
      [
        'Trợ lý trò chuyện',
        [
          'Khách đã đăng nhập: lịch sử trò chuyện được lưu theo tài khoản tối đa 30 ngày và bạn xóa được bất cứ lúc nào. Khách chưa đăng nhập: không lưu nội dung.',
          'Một số câu hỏi tự do được gửi tới dịch vụ AI của Google (Gemini) để trả lời, sau khi đã che email và số điện thoại. Vì vậy xin đừng nhập thông tin cá nhân vào khung trò chuyện.',
        ],
      ],
      [
        'Chia sẻ thông tin',
        [
          'Chúng tôi không bán thông tin của bạn. Thông tin chỉ được chuyển cho đơn vị vận chuyển (họ tên, số điện thoại, địa chỉ) để giao hàng, và cơ quan nhà nước khi có yêu cầu hợp pháp.',
        ],
      ],
      [
        'Quyền của bạn',
        [
          'Bạn có quyền xem, sửa, xóa thông tin cá nhân và rút lại đồng ý bất cứ lúc nào: gửi yêu cầu tới {{email}}. Chúng tôi xử lý trong 72 giờ làm việc.',
          'Thông tin được lưu trong thời gian cần thiết để phục vụ đơn hàng và nghĩa vụ kế toán, thuế theo quy định.',
          'Khi có sự cố ảnh hưởng tới dữ liệu cá nhân, chúng tôi sẽ thông báo cho bạn và cơ quan có thẩm quyền theo quy định.',
        ],
      ],
      [
        'Cookie và lưu trữ trên trình duyệt',
        [
          'Cửa hàng lưu giỏ hàng, danh sách yêu thích và phiên đăng nhập trong bộ nhớ của trình duyệt (localStorage) để hoạt động. Không dùng cookie quảng cáo của bên thứ ba.',
        ],
      ],
    ],
  },
  {
    slug: 'dieu-khoan',
    title: 'Điều khoản sử dụng và mua hàng',
    sections: [
      [
        'Đặt hàng',
        [
          'Đơn hàng được coi là đã đặt khi bạn hoàn tất bước thanh toán. Chúng tôi xác nhận đơn qua email và trang Đơn hàng.',
          'Chúng tôi có thể từ chối hoặc hủy đơn khi hết hàng, sai giá do lỗi hiển thị, hoặc nghi ngờ gian lận; khi đó hoàn đủ số tiền đã nhận.',
          'Số lượng mỗi sản phẩm mỗi đơn tối đa 99.',
        ],
      ],
      [
        'Giá, khuyến mãi và ưu đãi',
        [
          'Giá do máy chủ tính lại khi đặt hàng. Mã giảm giá và ưu đãi theo hạng thành viên có điều kiện và giới hạn ghi rõ ở giỏ hàng; không cộng dồn trừ khi có nêu khác.',
        ],
      ],
      [
        'Thông tin sản phẩm',
        [
          'Chúng tôi cố gắng mô tả đúng nguồn gốc, khối lượng, hương vị; màu sắc ảnh có thể lệch nhẹ do màn hình. Hương vị cảm nhận khác nhau theo cách pha và khẩu vị.',
        ],
      ],
      [
        'Trách nhiệm và pháp luật áp dụng',
        ['{{store}} chịu trách nhiệm về chất lượng sản phẩm do mình cung cấp theo quy định pháp luật Việt Nam. Điều khoản này tuân theo pháp luật Việt Nam.'],
      ],
    ],
  },
  {
    slug: 'khieu-nai',
    title: 'Giải quyết khiếu nại và tranh chấp',
    sections: [
      [
        'Các bước',
        [
          'Bước 1: gửi phản ánh tới {{email}} hoặc gọi {{phone}} ({{hours}}), nêu mã đơn và nội dung.',
          'Bước 2: chúng tôi xác nhận đã nhận trong 24 giờ làm việc và phản hồi hướng xử lý trong 7 ngày làm việc.',
          'Bước 3: nếu hai bên chưa thống nhất, bạn có thể nhờ tổ chức bảo vệ quyền lợi người tiêu dùng hoặc cơ quan quản lý nhà nước hòa giải, hoặc khởi kiện tại tòa án có thẩm quyền.',
        ],
      ],
      ['Địa chỉ nhận khiếu nại', ['{{store}}, {{address}}. Mã số thuế: {{taxId}}.']],
    ],
  },
];

export const policyBySlug = (slug) => POLICIES.find((p) => p.slug === slug);

/** Thay {{khóa}} bằng thông tin cửa hàng; thiếu thì ghi "đang cập nhật" để không để lộ chữ thừa. */
export function fillPolicy(text, profile = {}) {
  const values = {
    store: profile.legalName || 'Lách Tách',
    address: profile.address,
    phone: profile.phone,
    email: profile.email,
    hours: profile.hours,
    taxId: profile.taxId,
  };
  return text.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] || 'đang cập nhật');
}
