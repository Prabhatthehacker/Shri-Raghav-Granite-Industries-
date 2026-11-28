export type Unit = 't' | 'kg' | 'm3' | 'ft3' | 'pcs' | 'slab';
const W: Record<string, number> = { t: 1000, kg: 1 };           // kg per unit
const V: Record<string, number> = { m3: 1, ft3: 0.028316846592 }; // m3 per unit

/** Weight↔volume conversion is refused unless a verified material density is supplied. */
export function convertQty(q: number, from: Unit, to: Unit, densityKgPerM3?: number): number {
  if (from === to) return q;
  const fw = from in W, tw = to in W, fv = from in V, tv = to in V;
  if (fw && tw) return Math.round((q * W[from]) / W[to]);
  if (fv && tv) return Math.round((q * V[from]) / V[to]);
  if ((fw && tv) || (fv && tw)) {
    if (!densityKgPerM3 || densityKgPerM3 <= 0) throw new Error('Verified material density required for weight/volume conversion');
    if (fw) return Math.round((q * W[from]) / densityKgPerM3 / V[to]);
    return Math.round((q * V[from] * densityKgPerM3) / W[to]);
  }
  throw new Error(`Cannot convert ${from} to ${to}`);
}
