// Nền động của cửa hàng.
//
// 1. Nền chung là tờ giấy (màu và hạt giấy nằm ở styles/base.css), không có mảng màu loang.
// 2. Nền theo mặt hàng: rê chuột vào một sản phẩm thì màu loang ra từ chỗ đó và hiện các hạt đúng chất liệu
//    của món (xem backdrop-themes.js). Ở trang chi tiết, nền giữ chủ đề của món đang xem.
//
// Hero trang chủ có hai nửa màu riêng che kín nền chung nên không tham gia; nền chỉ phản ứng ngoài hero.

import { h } from '../../common/dom.js';
import { productById } from '../state/catalog-store.js';
import { themeForArt } from './backdrop-themes.js';
import { prefersReducedMotion } from './motion.js';

// ── Hình các loại hạt (dùng chung qua <use>) ──────────────────────
const SYMBOLS = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
  <filter id="ink-rough" x="-6%" y="-6%" width="112%" height="112%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.600" xChannelSelector="R" yChannelSelector="G"/></filter>
  <filter id="paper-torn" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".02 .028" numOctaves="3" seed="7" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="22" xChannelSelector="R" yChannelSelector="G"/></filter>
  <symbol id="bd-bean" viewBox="0 0 24 24"><g transform="rotate(-28 12 12)"><ellipse cx="12" cy="12" rx="7.5" ry="10.5" fill="currentColor"/><path d="M10.500 3.500c-3.500 5.500 4 10 0 17" stroke="#f3ecdd" stroke-opacity=".8" stroke-width="1.700" fill="none" stroke-linecap="round"/></g></symbol>
  <symbol id="bd-leaf" viewBox="0 0 24 24"><path d="M12 22.500C3 15.500 4 6 12 1.500c8 4.500 9 14 0 21Z" fill="currentColor"/><path d="M12 20.500V6" stroke="#f3ecdd" stroke-opacity=".8" stroke-width="1.200" stroke-linecap="round"/></symbol>
  <symbol id="bd-petal" viewBox="0 0 24 24"><path d="M12 1.500C5.500 8 5.500 16.500 12 22.500c6.500-6 6.500-14.500 0-21Z" fill="currentColor"/></symbol>
  <symbol id="bd-grain" viewBox="0 0 24 24"><ellipse cx="12" cy="12" rx="3.200" ry="10" fill="currentColor" transform="rotate(32 12 12)"/></symbol>
  <symbol id="bd-bokeh" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="currentColor"/></symbol>
  <symbol id="bd-spark" viewBox="0 0 24 24"><path d="M12 .5l2.600 8.900L23.500 12l-8.900 2.600L12 23.500l-2.600-8.900L.5 12l8.900-2.600z" fill="currentColor"/></symbol>
  <symbol id="bd-ring" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.500" fill="none" stroke="currentColor" stroke-width="1.800"/></symbol>
  <symbol id="bd-ribbon" viewBox="0 0 48 24"><path d="M2 12C8 2 14 22 24 12s16 10 22 0" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round"/></symbol>
</defs></svg>`;

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function particle(theme) {
  const kind = pick(theme.kinds);
  const speed = rand(...theme.speed);
  const wide = kind === 'ribbon';
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('class', `bd-pt bd-${theme.motion}`);
  el.setAttribute('viewBox', wide ? '0 0 48 24' : '0 0 24 24');
  const size = rand(...theme.size);
  el.style.cssText = [
    `--x:${rand(-2, 98).toFixed(1)}%`,
    `--y:${rand(0, 100).toFixed(1)}%`,
    `--w:${size.toFixed(0)}px`,
    `--h:${(wide ? size / 2 : size).toFixed(0)}px`,
    `--d:${speed.toFixed(1)}s`,
    `--dl:${(-rand(0, speed)).toFixed(1)}s`,
    `--dx:${rand(-110, 110).toFixed(0)}px`,
    `--r:${rand(-260, 260).toFixed(0)}deg`,
    `--c:${pick(theme.colors)}`,
    `--o:${rand(...theme.opacity).toFixed(2)}`,
  ].join(';');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#bd-${kind}`);
  el.append(use);
  return el;
}

/** Lớp trang trí thêm của chủ đề (núi, sương, gợn nước, ánh sáng, dải lụa). */
function extras(kind, origin) {
  const at = `left:${origin.x}px;top:${origin.y}px`;
  switch (kind) {
    case 'ridge': {
      const el = h('div', { class: 'bd-ridge' });
      el.innerHTML = `<svg viewBox="0 0 1200 220" preserveAspectRatio="none"><path class="r1" d="M0 220V120L120 70l130 60 120-80 140 90 110-70 150 80 130-60 140 70 160-50v160Z"/><path class="r2" d="M0 220V150l140-50 120 50 160-70 140 80 130-50 150 60 120-70 240 60v110Z"/></svg>`;
      return [el];
    }
    case 'mist':
      return [h('div', { class: 'bd-mist m1' }), h('div', { class: 'bd-mist m2' })];
    case 'ripples':
      return [0, 1, 2].map((i) => h('span', { class: 'bd-ripple', style: `${at};animation-delay:${i * 1.2}s` }));
    case 'glow':
      return [h('span', { class: 'bd-glow', style: at })];
    case 'ribbons': {
      const el = h('div', { class: 'bd-ribbons' });
      el.innerHTML = `<svg viewBox="0 0 1200 300" preserveAspectRatio="none"><path d="M-20 80C200 0 300 170 520 90S860 10 1220 110"/><path d="M-20 170C220 100 360 260 600 180s420-90 620 20"/><path d="M-20 250C160 200 340 300 560 250s440-70 660 0"/></svg>`;
      return [el];
    }
    default:
      return [];
  }
}

function createBackdrop(container, { ambient = false } = {}) {
  const root = h('div', { class: `bd${ambient ? ' bd-ambient' : ''}`, 'aria-hidden': 'true' });
  const washes = [h('div', { class: 'bd-wash' }), h('div', { class: 'bd-wash' })];
  root.append(...washes);
  container.append(root);

  let flip = 0;
  let key = null;
  let set = null;

  return {
    root,
    setTheme(theme, themeKey, origin = { x: root.clientWidth / 2, y: root.clientHeight * 0.35 }) {
      if (themeKey === key) return;
      key = themeKey;

      // Loang màu: hai lớp luân phiên để màu mới hiện dần trong khi màu cũ mờ đi.
      const next = washes[(flip ^= 1)];
      const prev = washes[flip ^ 1];
      prev.classList.remove('on');
      if (theme) {
        next.style.setProperty('--wash', theme.wash);
        next.style.setProperty('--wx', `${origin.x}px`);
        next.style.setProperty('--wy', `${origin.y}px`);
        next.classList.add('on');
      } else {
        next.classList.remove('on');
      }

      // Hạt và lớp trang trí: bộ mới hiện dần, bộ cũ mờ đi rồi gỡ.
      if (set) {
        const old = set;
        old.classList.remove('in');
        setTimeout(() => old.remove(), 1000);
        set = null;
      }
      if (!theme || prefersReducedMotion()) return;

      const area = { w: root.clientWidth, h: root.clientHeight };
      const next2 = h('div', { class: 'bd-set', style: `--H:${area.h}px;--W:${area.w}px` });
      const count = Math.round(theme.count * (area.w < 700 ? 0.55 : 1));
      for (let i = 0; i < count; i++) next2.append(particle(theme));
      next2.append(...extras(theme.extra, origin));
      root.append(next2);
      requestAnimationFrame(() => requestAnimationFrame(() => next2.classList.add('in')));
      set = next2;
    },
    destroy() {
      root.remove();
    },
  };
}

// ── Quản lý: nền chung, chủ đề theo con trỏ và theo trang ─────────
let stage = null;
let hovered = null;
let pageThemeId = null;
let clearTimer = 0;

const themeOf = (productId) => {
  const product = productById(productId);
  return product ? { theme: themeForArt(product.art), key: product.art } : { theme: null, key: null };
};

function centerIn(el, container) {
  const r = el.getBoundingClientRect();
  const c = container.getBoundingClientRect();
  return { x: r.left + r.width / 2 - c.left, y: r.top + r.height / 2 - c.top };
}

function apply() {
  if (!stage) return;
  // Món đang rê chuột có thể đã bị gỡ khỏi trang (vừa chuyển trang): coi như con trỏ không còn ở trên món nào.
  if (hovered && !hovered.isConnected) hovered = null;

  // Nền chung: chủ đề của món đang rê chuột hoặc của trang đang xem.
  if (hovered) {
    const { theme, key } = themeOf(hovered.dataset.theme);
    stage.setTheme(theme, key, centerIn(hovered, stage.root));
  } else if (pageThemeId) {
    const { theme, key } = themeOf(pageThemeId);
    stage.setTheme(theme, key);
  } else {
    stage.setTheme(null, null);
  }
}

function onOver(e) {
  if (e.pointerType && e.pointerType !== 'mouse') return;
  const host = e.target instanceof Element ? e.target.closest('[data-theme]') : null;
  clearTimeout(clearTimer);
  if (host === hovered) return;
  if (host) {
    hovered = host;
    apply();
  } else {
    // Ra khỏi sản phẩm: đợi một chút để khi con trỏ lướt qua khe giữa hai món nền không nhấp nháy.
    clearTimer = setTimeout(() => {
      hovered = null;
      apply();
    }, 160);
  }
}

export function initBackdrop() {
  if (stage) return;
  document.body.insertAdjacentHTML('afterbegin', SYMBOLS);
  const el = h('div', { class: 'bd-stage' });
  document.body.prepend(el);
  stage = createBackdrop(el, { ambient: true });

  document.addEventListener('pointerover', onOver, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => {
    hovered = null;
    apply();
  });
  // Mảng màu nền lệch dần theo thanh cuộn.
  let pending = false;
  addEventListener(
    'scroll',
    () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        el.style.setProperty('--sy', String(Math.round(scrollY)));
      });
    },
    { passive: true },
  );
}

/** Giữ chủ đề của một món cho cả trang (trang chi tiết sản phẩm); truyền null để bỏ. */
export function setPageTheme(productId) {
  pageThemeId = productId;
  apply();
}
