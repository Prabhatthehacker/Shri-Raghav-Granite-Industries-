/** Indian financial year April–March. */
export const financialYear = (d: string): string => {
  const y = +d.slice(0, 4), m = +d.slice(5, 7);
  const s = m >= 4 ? y : y - 1;
  return `${s}-${String((s + 1) % 100).padStart(2, '0')}`;
};
export const fyStart = (d: string): string => {
  const y = +d.slice(0, 4), m = +d.slice(5, 7);
  return `${m >= 4 ? y : y - 1}-04-01`;
};
