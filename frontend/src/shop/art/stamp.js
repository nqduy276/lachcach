// Con dấu tròn ngày rang ở hero trang chủ: chữ chạy quanh viền, giữa là ngày làm mẻ. Kiểu CSS `fl-*` nằm ở styles/home.css.

let counter = 0;

/** `date` dạng "06.10". */
export function stampSeal(date) {
  const id = `sr${++counter}`;
  const text = 'LÁCH TÁCH · RANG XAY & SAO TAY · THEO MẺ NHỎ · IN NGÀY · ';
  return `<svg class="fl-stamp" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
    <defs><path id="${id}" d="M100 100m-70 0a70 70 0 1 1 140 0a70 70 0 1 1-140 0"/></defs>
    <circle cx="100" cy="100" r="95" fill="none" stroke="currentColor" stroke-width="4"/>
    <circle cx="100" cy="100" r="86" fill="none" stroke="currentColor" stroke-width="1.600"/>
    <text class="fl-ring" fill="currentColor"><textPath href="#${id}" textLength="436" lengthAdjust="spacing">${text}</textPath></text>
    <circle cx="100" cy="100" r="52" fill="none" stroke="currentColor" stroke-width="2.600"/>
    <text class="fl-mid-s" x="100" y="80" text-anchor="middle" fill="currentColor">NGÀY LÀM</text>
    <text class="fl-mid-b" x="100" y="116" text-anchor="middle" fill="currentColor">${date}</text>
    <g transform="translate(100 132) rotate(18)"><path d="M0 -10C5 -7 8.500 -3 8.500 1.500C8.500 7 4 11 0 11C-4 11 -8.500 7 -8.500 1.500C-8.500 -3 -5 -7 0 -10Z" fill="currentColor"/><path d="M0 -10C2 -3 -3 2 0 11" stroke="#f3ecdd" stroke-width="1.800" fill="none" stroke-linecap="round"/></g>
  </svg>`;
}
