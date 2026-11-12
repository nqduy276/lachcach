import { PROMOS, SHIPPING_ZONES } from '#shared/commerce/pricing.js';
import { CATEGORIES, STORE } from '#shared/data/catalog.js';
import { METHODS } from '#shared/data/methods.js';

import { h } from '../../common/dom.js';
import { price } from '../logic/format.js';
import { store } from '../state/store.js';
import { icon } from '../ui/icons.js';
import { figure, PHOTOS } from '../ui/photos.js';

export function mountAbout(root) {
  const values = [
    ['flame', 'Làm theo mẻ nhỏ', 'Mỗi mẻ chỉ vài chục ký. Rang hoặc sao xong trong tuần giao đi, nên hương còn nguyên khi tới tay bạn.'],
    [
      'mountain',
      'Ghi ngày, ghi nguồn',
      'Gói nào cũng in ngày rang hoặc ngày sao, ghi rõ vùng trồng, độ cao và cách chế biến. Bạn biết mình uống gì, của vùng nào, làm hôm nào.',
    ],
    ['box', 'Giao đi trong 48 giờ', 'Túi có van một chiều, hộp thiếc kín nắp, hộp quà lót chống va. Từ lúc làm xong đến lúc rời kho không quá 48 giờ.'],
  ];
  const meaning = [
    [
      'Lách tách',
      'là tiếng hạt cà phê nứt vỏ trong lò rang, lúc người thợ biết mẻ rang đã chạm đúng ngưỡng. Với trà, đó là tiếng lá khô xào xạc trên chảo sao.',
    ],
    ['Tách', 'là chiếc tách bạn cầm trên tay. Một nửa tên gọi là tiếng của người làm ra, nửa còn lại là chỗ người uống bắt đầu.'],
    [
      'Biểu tượng',
      'là một hình giọt chia đôi bằng đường cong chữ S: nửa nâu là hạt cà phê, nửa xanh là lá trà. Đường cong ấy vừa là rãnh của hạt vừa là gân chính của lá.',
    ],
  ];
  root.append(
    h(
      'article',
      { class: 'wrap prose-page' },
      h('h1', null, 'Một tiếng lách tách, hai thức uống'),
      h(
        'p',
        { class: 'lead' },
        'Lách tách là tiếng hạt cà phê nứt vỏ trong lò rang. Cũng là tiếng lá trà chạm chảo sao nóng. Hai thức uống khác nhau, một âm thanh: tiếng lửa đang làm việc.',
      ),
      h(
        'div',
        { class: 'photo-pair' },
        figure(PHOTOS.caPhe, { caption: 'Cà phê chín trên cành, Tây Nguyên' }),
        figure(PHOTOS.laTra, { caption: 'Búp trà non, mép lá có răng cưa nhỏ' }),
      ),
      h('h2', null, 'Sao lại có trà?'),
      h(
        'p',
        null,
        'Vì ở nhà mình, một ngày có hai tách. Sáng là ly cà phê phin nhỏ giọt cho tỉnh người. Chiều là ấm trà trên bàn, lúc khách đến hay cả nhà ngồi lại. Cà phê gọi bạn dậy, trà giữ bạn ngồi lại.',
      ),
      h(
        'p',
        null,
        'Vậy mà tiệm thường chỉ lo một bên. Tiệm rang bán cà phê, tiệm trà bán trà, và ít nơi cho bạn biết hạt hay lá trong tay làm ra từ ngày nào.',
      ),
      h(
        'p',
        null,
        'Hai thứ ấy lại chung một nghề lửa. Hạt cà phê chín ở lò rang, lá trà dừng men ở chảo sao, và cả hai đều do tay người quyết định lúc nào thì dừng. Lách Tách làm cả hai theo một cách: mẻ nhỏ, in ngày lên từng gói, ghi rõ vùng trồng.',
      ),
      h('h2', null, 'Cái tên và biểu tượng'),
      h(
        'dl',
        { class: 'name-meaning' },
        meaning.flatMap(([term, text]) => [h('dt', null, term), h('dd', null, text)]),
      ),
      h('p', null, h('a', { href: '#/nhan-dien' }, 'Xem bộ nhận diện, phông chữ và cách dùng biểu tượng')),
      h('h2', null, 'Ba điều chúng tôi giữ'),
      h(
        'ul',
        { class: 'values' },
        values.map(([ic, t, p]) =>
          h('li', { class: 'ic-host' }, h('span', { class: 'value-ic' }, icon(ic, { size: 28, stroke: 1.5 })), h('h3', null, t), h('p', null, p)),
        ),
      ),
      h('h2', null, 'Bốn nhóm hàng'),
      h(
        'ul',
        { class: 'plain' },
        CATEGORIES.map((c) => h('li', null, h('a', { href: `#/cua-hang?cat=${c.id}` }, c.name), `: ${c.blurb}`)),
      ),
      h('p', null, 'Chỉ bốn nhóm, để món nào cũng được chọn kỹ.'),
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
  const zoneRows = (label, zone) =>
    Object.values(zone.options).map((o) =>
      h(
        'tr',
        null,
        h('th', { scope: 'row' }, `${label}: ${o.label}`),
        h('td', null, o.days),
        h('td', { class: 'num' }, price(o.vnd, country)),
        h('td', { class: 'num' }, o === zone.options.standard ? `Từ ${price(zone.freeFromVnd, country)}` : 'Không'),
      ),
    );

  const faq = [
    [
      'Khi nào tiền của tôi bị trừ?',
      'Với thẻ và ví điện thoại, ngân hàng giữ chỗ số tiền ngay khi bạn đặt hàng nhưng chỉ trừ thật khi cửa hàng giao hàng. Nếu đơn bị hủy, khoản giữ chỗ được nhả ra. Mục Đơn hàng cho thấy trạng thái này.',
    ],
    [
      'Vì sao ngân hàng hỏi mã OTP?',
      'Ngân hàng phát hành thẻ tự kiểm tra giao dịch để bảo vệ bạn. Đơn giá trị lớn hoặc thẻ phát hành ở nước ngoài thường bị hỏi mã. Nhập sai ba lần thì giao dịch dừng, không có khoản tiền nào bị thu.',
    ],
    [
      'Vì sao PayPal hiện số tiền bằng USD?',
      'PayPal tại Việt Nam chỉ xử lý theo đường quốc tế và tính bằng USD. Bạn trả đúng số USD hiển thị trong cửa sổ PayPal (quy đổi từ số VND của đơn theo tỷ giá của PayPal); cửa hàng nhận lại bằng VND, bước quy đổi và phí quốc tế do cửa hàng chịu. Muốn trả đúng bằng VND thì dùng thẻ, ví điện thoại hoặc VietQR.',
    ],
    [
      'Cà phê giao tới tay còn tươi không?',
      `Chúng tôi rang theo mẻ nhỏ và giao đi trong ${STORE.freshHours} giờ kể từ lúc rang. Ngày rang in trên túi. Cà phê ngon nhất trong 3 tháng sau ngày rang, trà trong 12 tháng khi còn kín hộp.`,
    ],
    [
      'Tôi có mã giảm giá thì nhập ở đâu?',
      `Nhập ở bước giỏ hàng hoặc thanh toán. Mã đang có: ${Object.values(PROMOS)
        .map((p) => `${p.code} (${p.label.toLowerCase()})`)
        .join(', ')}.`,
    ],
    [
      'Cửa hàng có lưu số thẻ của tôi không?',
      'Không. Số thẻ đi thẳng tới cổng thanh toán, cửa hàng chỉ nhận một mã đại diện (token) và bốn số cuối để đối chiếu.',
    ],
  ];

  root.append(
    h(
      'article',
      { class: 'wrap prose-page' },
      h('h1', null, 'Thanh toán và giao hàng'),
      h('h2', null, 'Phương thức thanh toán'),
      h(
        'div',
        { class: 'table-wrap', tabIndex: 0, role: 'region', 'aria-label': 'Bảng phương thức thanh toán' },
        h(
          'table',
          null,
          h(
            'thead',
            null,
            h('tr', null, h('th', { scope: 'col' }, 'Phương thức'), h('th', { scope: 'col' }, 'Xác thực'), h('th', { scope: 'col' }, 'Tiền bị trừ khi nào')),
          ),
          h(
            'tbody',
            null,
            rows.map(([a, b, c]) => h('tr', null, h('th', { scope: 'row' }, a), h('td', null, b), h('td', null, c))),
          ),
        ),
      ),
      h(
        'p',
        { class: 'muted small' },
        `Có ${Object.keys(METHODS).length} phương thức. VietQR chỉ dùng được với tài khoản ngân hàng Việt Nam. PayPal luôn đi qua mạng quốc tế của PayPal nên có thêm bước quy đổi USD.`,
      ),
      h('h2', null, 'Giao hàng'),
      h('p', { class: 'muted' }, 'Lách Tách chỉ giao hàng trong nước Việt Nam.'),
      h(
        'div',
        { class: 'table-wrap', tabIndex: 0, role: 'region', 'aria-label': 'Bảng phí giao hàng' },
        h(
          'table',
          null,
          h(
            'thead',
            null,
            h(
              'tr',
              null,
              h('th', { scope: 'col' }, 'Hình thức'),
              h('th', { scope: 'col' }, 'Thời gian'),
              h('th', { scope: 'col' }, 'Phí'),
              h('th', { scope: 'col' }, 'Miễn phí'),
            ),
          ),
          h('tbody', null, zoneRows('Toàn quốc', SHIPPING_ZONES.domestic)),
        ),
      ),
      h('h2', null, 'Đổi trả'),
      h(
        'p',
        null,
        'Hàng có lỗi do sản xuất hoặc vận chuyển được đổi hoặc hoàn tiền trong 14 ngày kể từ khi nhận. Cà phê và trà đã mở gói không đổi trả, trừ khi giao sai hàng hoặc hàng hỏng.',
      ),
      h('h2', null, 'Câu hỏi thường gặp'),
      h(
        'div',
        { class: 'accordion' },
        faq.map(([q, a]) => h('details', null, h('summary', null, q), h('p', null, a))),
      ),
    ),
  );
}
