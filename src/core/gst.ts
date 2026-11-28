import { Paise, percentOf } from './money';

export interface GstResult { taxable: Paise; cgst: Paise; sgst: Paise; igst: Paise; totalTax: Paise; total: Paise }

/** rateBps: 1800 = 18%. Intra-state → CGST+SGST, inter-state → IGST. */
export function computeGst(taxable: Paise, rateBps: number, sellerState: string, placeOfSupply: string): GstResult {
  if (taxable < 0) throw new Error('Taxable value cannot be negative');
  const totalTax = percentOf(taxable, rateBps);
  if (sellerState.trim().toLowerCase() === placeOfSupply.trim().toLowerCase()) {
    const cgst = Math.floor(totalTax / 2);
    const sgst = totalTax - cgst;
    return { taxable, cgst, sgst, igst: 0, totalTax, total: taxable + totalTax };
  }
  return { taxable, cgst: 0, sgst: 0, igst: totalTax, totalTax, total: taxable + totalTax };
}

export interface TaxRate { hsn: string; rateBps: number; effectiveFrom: string }
export const rateOn = (rates: TaxRate[], hsn: string, date: string): number => {
  const r = rates.filter(x => x.hsn === hsn && x.effectiveFrom <= date)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  if (!r) throw new Error(`No GST rate configured for HSN ${hsn} on ${date}. Add it in Settings → Products & GST.`);
  return r.rateBps;
};
