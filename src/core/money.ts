// All money = integer paise. All quantities = integer milli-units (1.250 t = 1250).
export type Paise = number;
export type Milli = number;

export const rupeesToPaise = (r: string): Paise => {
  const t = r.trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) throw new Error(`Invalid amount: ${r}`);
  const neg = t.startsWith('-');
  const [i, f = ''] = t.replace('-', '').split('.');
  const p = parseInt(i, 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
  return neg ? -p : p;
};

export const formatINR = (p: Paise): string => {
  const neg = p < 0, a = Math.abs(p);
  const rs = Math.floor(a / 100).toString();
  const last3 = rs.slice(-3), rest = rs.slice(0, -3);
  const grouped = rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3 : last3;
  return `${neg ? '-' : ''}₹${grouped}.${String(a % 100).padStart(2, '0')}`;
};

export const parseMilli = (s: string): Milli => {
  const t = s.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(t)) throw new Error(`Invalid quantity: ${s}`);
  const [i, f = ''] = t.split('.');
  return parseInt(i, 10) * 1000 + parseInt((f + '000').slice(0, 3), 10);
};
export const parseSignedMilli = (s: string): Milli =>
  s.trim().startsWith('-') ? -parseMilli(s.trim().slice(1)) : parseMilli(s.trim().replace(/^\+/, ''));
export const fmtQty = (m: Milli): string => (m / 1000).toFixed(3).replace(/\.?0+$/, '');

/** qty (milli) × rate (paise per whole unit), rounded half-up to paise. */
export const lineAmount = (qty: Milli, ratePaise: Paise): Paise => Math.round((qty * ratePaise) / 1000);

/** bps: 1800 = 18%. */
export const percentOf = (amount: Paise, bps: number): Paise => Math.round((amount * bps) / 10000);

export const netWeight = (gross: Milli, tare: Milli): Milli => {
  if (tare > gross) throw new Error('Tare weight cannot exceed gross weight');
  return gross - tare;
};
