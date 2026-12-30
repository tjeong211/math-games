// Exact fractions on safe integers. F values are always reduced with d > 0.

const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

export function F(n, d = 1) {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d === 0) throw new RangeError(`bad fraction ${n}/${d}`);
  const g = gcd(n, d) * Math.sign(d);
  return { n: n / g + 0, d: d / g }; // + 0 turns -0 into 0
}

export const add = (a, b) => F(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a, b) => F(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a, b) => F(a.n * b.n, a.d * b.d);
export const div = (a, b) => F(a.n * b.d, a.d * b.n);
export const eq = (a, b) => a.n === b.n && a.d === b.d;

// "-1.50" -> F(-3, 2); null if not a decimal or too big to hold exactly.
export function fromDecimalString(s) {
  const m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || !(m[2] || m[3])) return null;
  const places = (m[3] || '').replace(/0+$/, '');
  const n = Number(m[2] + places);
  const d = 10 ** places.length;
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) return null;
  return F(m[1] ? -n : n, d);
}

export function toMixed({ n, d }) {
  const a = Math.abs(n);
  const whole = Math.floor(a / d);
  const rest = a % d;
  const body = !rest ? `${whole}` : whole ? `${whole} ${rest}/${d}` : `${rest}/${d}`;
  return (n < 0 ? '-' : '') + body;
}

// Exact decimal string, or null if it does not end within maxPlaces.
export function toDecimal({ n, d }, maxPlaces) {
  const a = Math.abs(n);
  let rest = a % d;
  let digits = '';
  while (rest && digits.length < maxPlaces) {
    rest *= 10;
    digits += Math.floor(rest / d);
    rest %= d;
  }
  if (rest) return null;
  return (n < 0 ? '-' : '') + Math.floor(a / d) + (digits && `.${digits}`);
}
