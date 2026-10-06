import { CATEGORIES, STORE } from '../../data/catalog.js';
import { METHODS } from '../../data/methods.js';
import { h } from '../../shared/dom.js';
import { price } from '../logic/format.js';
import { icon } from '../ui/icons.js';
import { PHOTOS, figure } from '../ui/photos.js';
import { PROMOS, SHIPPING_ZONES } from '../logic/pricing.js';
import { store } from '../state/store.js';

export function mountAbout(root) {
  const values = [
    ['flame', 'Rang xay, sao tay theo mẻ nhỏ', 'Mỗi mẻ chỉ vài chục ký để hương còn nguyên. Mỗi gói in ngày rang hoặc ngày sao, bạn biết mình đang uống cà phê hay trà của tuần nào.'],
    ['mountain', 'Rõ nguồn gốc', 'Cà phê từ Buôn Ma Thuột và Cầu Đất, trà từ Mộc Châu, Hà Giang, Thái Nguyên. Vùng trồng, độ cao và cách chế biến đều ghi trên phiếu sản phẩm.'],
    ['box', 'Đi xa vẫn tươi', 'Túi có van một chiều, hộp thiếc kín nắp, hộp quà lót chống va. Giao trong 48 giờ kể từ lúc rang, tới tận tay trên toàn quốc.'],
  ];
  const meaning = [
    ['Lách tách', 'là tiếng hạt cà phê nứt vỏ trong lò rang, lúc người thợ biết mẻ rang đã chạm đúng ngưỡng. Với trà, đó cũng là tiếng lá khô xào xạc trên chảo sao.'],
    ['Tách', 'là chiếc tách bạn cầm trên tay. Một nửa tên gọi là tiếng của người làm ra, nửa còn lại là chỗ người uống bắt đầu.'],
    ['Biểu tượng', 'là một hình giọt chia đôi bằng đường cong chữ S: nửa nâu là hạt cà phê, nửa xanh là lá trà. Đường cong ấy vừa là rãnh của hạt vừa là gân chính của lá.'],
  ];
  root.append(
    h(
      'article',
      { class: 'wrap prose-page' },
      h('h1', null, 'Câu chuyện Lách Tách'),
      h('p', { class: 'lead' }, 'Lách tách là tiếng hạt cà phê nứt vỏ trong lò rang. Tách là chiếc tách trên tay bạn. Cửa hàng mang tên của cả hai, và bán cả cà phê lẫn trà để ở đâu trên đất nước này, bạn cũng pha được một tách ngon như ở nhà.'),
      h('p', null, `${STORE.pitch} Chúng tôi chỉ bán những thứ liên quan tới một tách uống ngon: cà phê, trà, dụng cụ pha và hộp quà ghép sẵn. Không bán lan man, để mỗi món đều chọn kỹ.`),
      h('div', { class: 'photo-pair' }, figure(PHOTOS.caPhe, { caption: 'Cà phê chín trên cành, Tây Nguyên' }), figure(PHOTOS.laTra, { caption: 'Búp trà non, mép lá có răng cưa nhỏ' })),
      h('h2', null, 'Cái tên và biểu tượng'),
      h('dl', { class: 'name-meaning' }, meaning.flatMap(([term, text]) => [h('dt', null, term), h('dd', null, text)])),
      h('p', null, h('a', { href: '#/nhan-dien' }, 'Xem bộ nhận diện, phông chữ và cách dùng biểu tượng')),
      h('h2', null, 'Điều chúng tôi giữ'),
      h('ul', { class: 'values' }, values.map(([ic, t, p]) => h('li', { class: 'ic-host' }, h('span', { class: 'value-ic' }, icon(ic, { size: 28, stroke: 1.5 })), h('h3', null, t), h('p', null, p)))),
      h('h2', null, 'Bốn nhóm hàng'),
      h('ul', { class: 'plain' }, CATEGORIES.map((c) => h('li', null, h('a', { href: `#/cua-hang?cat=${c.id}` }, c.name), `: ${c.blurb}`))),
      h('p', null, h('a', { class: 'btn btn-primary', href: '#/cua-hang' }, 'Xem cửa hàng')),
    ),
  );
}

export function mountHelp(root) {
  const { country } = store.get();
  const rows = [
    ['Thẻ Visa / Mastercard', 'Ngân hàng xác thực, có thể hỏi mã OTP.', 'Ngân hàng giữ chỗ số tiền khi bạn đặt, trừ thật khi cửa hàng giao hàng.'],
    ['PayPal', 'Đăng nhập PayPal, chọn nguồn tiền. PayPal tính bằng USD nên số tiền được quy đổi theo tỷ giá của PayPal.', 'Trừ ngay khi bạn đồng ý.'],
    ['Apple Pay / Google Pay', 'Face ID hoặc vân tay trên điện thoại.', 'Giữ chỗ tiền khi đặt, trừ khi cửa hàng giao hàng.'],
    ['VietQR', 'PIN hoặc vân tay trong ứng dụng ngân hàng.', 'Trừ ngay khi bạn chuyển khoản.'],
  ];
  const zoneRows = (label, zone) => Object.values(zone.options).map((o) => h('tr', null, h('th', { scope: 'row' }, `${label}: ${o.label}`), h('td', null, o.days), h('td', { class: 'num' }, price(o.vnd, country)), h('td', { class: 'num' }, o === zone.options.standard ? `Từ ${price(zone.freeFromVnd, country)}` : 'Không')));

  const faq = [
    ['Khi nào tiền của tôi bị trừ?', 'Với thẻ và ví điện thoại, ngân hàng giữ chỗ số tiền ngay khi bạn đặt hàng nhưng chỉ trừ thật khi cửa hàng giao hàng. Nếu đơn bị hủy, khoản giữ chỗ được nhả ra. Mục Đơn hàng cho thấy trạng thái này.'],
    ['Vì sao ngân hàng hỏi mã OTP?', 'Ngân hàng phát hành thẻ tự kiểm tra giao dịch để bảo vệ bạn. Đơn giá trị lớn hoặc thẻ phát hành ở nước ngoài thường bị hỏi mã. Nhập sai ba lần thì giao dịch dừng, không có khoản tiền nào bị thu.'],
    ['Vì sao PayPal hiện số tiền bằng USD?', 'PayPal tại Việt Nam chỉ xử lý theo đường quốc tế và tính bằng USD. Bạn trả đúng số USD hiển thị trong cửa sổ PayPal (quy đổi từ số VND của đơn theo tỷ giá của PayPal); cửa hàng nhận lại bằng VND, bước quy đổi và phí quốc tế do cửa hàng chịu. Muốn trả đúng bằng VND thì dùng thẻ, ví điện thoại hoặc VietQR.'],
    ['Cà phê giao tới tay còn tươi không?', `Chúng tôi rang theo mẻ nhỏ và giao đi trong ${STORE.freshHours} giờ kể từ lúc rang. Ngày rang in trên túi. Cà phê ngon nhất trong 3 tháng sau ngày rang, trà trong 12 tháng khi còn kín hộp.`],
    ['Tôi có mã giảm giá thì nhập ở đâu?', `Nhập ở bước giỏ hàng hoặc thanh toán. Mã đang có: ${Object.values(PROMOS).map((p) => `${p.code} (${p.label.toLowerCase()})`).join(', ')}.`],
    ['Cửa hàng có lưu số thẻ của tôi không?', 'Không. Số thẻ đi thẳng tới cổng thanh toán, cửa hàng chỉ nhận một mã đại diện (token) và bốn số cuối để đối chiếu.'],
  ];

  root.append(
    h(
      'article',
      { class: 'wrap prose-page' },
      h('h1', null, 'Thanh toán và giao hàng'),
      h('h2', null, 'Phương thức thanh toán'),
      h('div', { class: 'table-wrap', tabIndex: 0, role: 'region', 'aria-label': 'Bảng phương thức thanh toán' }, h('table', null, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Phương thức'), h('th', { scope: 'col' }, 'Xác thực'), h('th', { scope: 'col' }, 'Tiền bị trừ khi nào'))), h('tbody', null, rows.map(([a, b, c]) => h('tr', null, h('th', { scope: 'row' }, a), h('td', null, b), h('td', null, c)))))),
      h('p', { class: 'muted small' }, `Có ${Object.keys(METHODS).length} phương thức. VietQR chỉ dùng được với tài khoản ngân hàng Việt Nam. PayPal luôn đi qua mạng quốc tế của PayPal nên có thêm bước quy đổi USD.`),
      h('h2', null, 'Giao hàng'),
      h('p', { class: 'muted' }, 'Lách Tách chỉ giao hàng trong nước Việt Nam.'),
      h('div', { class: 'table-wrap', tabIndex: 0, role: 'region', 'aria-label': 'Bảng phí giao hàng' }, h('table', null, h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Hình thức'), h('th', { scope: 'col' }, 'Thời gian'), h('th', { scope: 'col' }, 'Phí'), h('th', { scope: 'col' }, 'Miễn phí'))), h('tbody', null, zoneRows('Toàn quốc', SHIPPING_ZONES.domestic)))),
      h('h2', null, 'Đổi trả'),
      h('p', null, 'Hàng có lỗi do sản xuất hoặc vận chuyển được đổi hoặc hoàn tiền trong 14 ngày kể từ khi nhận. Cà phê và trà đã mở gói không đổi trả, trừ khi giao sai hàng hoặc hàng hỏng.'),
      h('h2', null, 'Câu hỏi thường gặp'),
      h('div', { class: 'accordion' }, faq.map(([q, a]) => h('details', null, h('summary', null, q), h('p', null, a)))),
    ),
  );
}

export function mountPolicy(root) {
  const sections = [
    ['Thông tin chúng tôi thu thập', ['Họ tên, số điện thoại, email và địa chỉ giao hàng: chỉ để xử lý và giao đơn của bạn, liên hệ khi cần.', 'Lịch sử đơn hàng và danh sách yêu thích: lưu để bạn xem lại.', 'Số thẻ không bao giờ được lưu trên hệ thống của cửa hàng. Thông tin thẻ đi thẳng tới cổng thanh toán, cửa hàng chỉ nhận mã đại diện và bốn số cuối.']],
    ['Cách chúng tôi dùng và bảo vệ thông tin', ['Không bán hoặc chia sẻ thông tin của bạn cho bên thứ ba, ngoài đơn vị vận chuyển và cổng thanh toán cần để hoàn tất đơn.', 'Trang web dùng kết nối HTTPS; mọi nội dung nhập vào đều được kiểm tra trước khi hiển thị.', 'Bạn có thể yêu cầu xem, sửa hoặc xóa thông tin của mình bất cứ lúc nào.']],
    ['Đổi trả và hoàn tiền', ['Hàng lỗi do sản xuất hoặc vận chuyển: đổi hoặc hoàn tiền trong 14 ngày kể từ khi nhận.', 'Cà phê và trà đã mở gói: không đổi trả, trừ khi giao sai hoặc hỏng.', 'Hoàn tiền về đúng phương thức đã thanh toán; thẻ và ví mất từ 3 đến 10 ngày làm việc tùy ngân hàng.']],
    ['Điều khoản mua hàng', ['Giá niêm yết bằng đồng Việt Nam đã bao gồm thuế. Riêng PayPal tính bằng USD nên số tiền được quy đổi theo tỷ giá của PayPal tại thời điểm thanh toán.', 'Đơn được xác nhận khi thanh toán thành công. Cửa hàng có thể hủy đơn và hoàn tiền nếu hết hàng.', 'Lách Tách là website thực hiện cho đồ án học phần, các thông tin về cửa hàng mang tính minh họa.']],
  ];
  root.append(h('article', { class: 'wrap prose-page' }, h('h1', null, 'Chính sách đổi trả và bảo mật'), sections.flatMap(([title, items]) => [h('h2', null, title), h('ul', { class: 'plain' }, items.map((t) => h('li', null, t)))])));
}
