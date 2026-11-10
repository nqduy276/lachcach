// Sinh mã giả nhưng ổn định (cùng seed → cùng mã) để bản ghi, test và hình con dấu luôn khớp nhau.

export function hash32(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
const UPPER = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function fakeId(seed, prefix = '', length = 16, upper = false) {
  const rnd = mulberry32(hash32(`${prefix}:${seed}`));
  const chars = upper ? UPPER : ALPHABET;
  let out = '';
  for (let i = 0; i < length; i++) out += chars[Math.floor(rnd() * chars.length)];
  return prefix ? `${prefix}_${out}` : out;
}

export function fakeDigits(seed, label, length) {
  const rnd = mulberry32(hash32(`${label}:${seed}`));
  let out = '';
  for (let i = 0; i < length; i++) out += Math.floor(rnd() * 10);
  return out;
}

export function randomOrderId() {
  const tail = Array.from({ length: 6 }, () => UPPER[Math.floor(Math.random() * UPPER.length)]).join('');
  return `ORD-${tail}`;
}
