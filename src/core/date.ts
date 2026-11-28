const p = (n: number) => String(n).padStart(2, '0');
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
export const nowIso = (d = new Date()) => `${todayStr(d)}T${p(d.getHours())}:${p(d.getMinutes())}`;
