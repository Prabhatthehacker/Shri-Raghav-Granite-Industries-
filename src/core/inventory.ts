import { Milli, Paise } from './money';

/** Idempotent dispatch stock: only the difference vs. what was already deducted is posted. */
export function dispatchStockDelta(alreadyDeducted: Milli, newNet: Milli, available: Milli): Milli {
  if (newNet < 0) throw new Error('Net quantity cannot be negative');
  const delta = newNet - alreadyDeducted;
  if (delta > 0 && delta > available) throw new Error('Insufficient stock: negative stock not allowed');
  return delta;
}

export function productionResult(i: { rawInput: Milli; crushed: Milli; dust: Milli; loss: Milli; costPaise: Paise }) {
  if (i.crushed + i.dust + i.loss !== i.rawInput) throw new Error('Output + loss must equal raw input');
  const output = i.crushed + i.dust;
  return {
    yieldBps: i.rawInput ? Math.round((output * 10000) / i.rawInput) : 0,
    lossBps: i.rawInput ? Math.round((i.loss * 10000) / i.rawInput) : 0,
    costPerUnit: output ? Math.round((i.costPaise * 1000) / output) : 0, // paise per whole unit
  };
}

export interface Layer { qty: Milli; unitCost: Paise }
export function consumeFifo(layers: Layer[], qty: Milli): { cost: Paise; remaining: Layer[] } {
  const total = layers.reduce((s, l) => s + l.qty, 0);
  if (qty > total) throw new Error('Insufficient stock');
  let need = qty, cost = 0; const remaining: Layer[] = [];
  for (const l of layers) {
    const take = Math.min(l.qty, need); need -= take;
    cost += Math.round((take * l.unitCost) / 1000);
    if (l.qty - take > 0) remaining.push({ qty: l.qty - take, unitCost: l.unitCost });
  }
  return { cost, remaining };
}

export function weightedAvg(qty: Milli, avg: Paise, inQty: Milli, inCost: Paise): Paise {
  const t = qty + inQty;
  return t === 0 ? 0 : Math.round((qty * avg + inQty * inCost) / t);
}
