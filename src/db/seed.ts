import type { SQLiteDatabase } from 'expo-sqlite';

const ACCOUNTS: [string, string, string][] = [
  ['1000', 'Cash', 'asset'], ['1010', 'Bank', 'asset'], ['1100', 'Accounts Receivable', 'asset'],
  ['1200', 'Inventory - Finished Goods', 'asset'], ['1210', 'Inventory - Raw Stone', 'asset'],
  ['1301', 'Input CGST', 'asset'], ['1302', 'Input SGST', 'asset'], ['1303', 'Input IGST', 'asset'],
  ['2000', 'Accounts Payable', 'liability'],
  ['2101', 'Output CGST', 'liability'], ['2102', 'Output SGST', 'liability'], ['2103', 'Output IGST', 'liability'],
  ['3000', 'Owner Capital', 'equity'],
  ['4000', 'Sales', 'income'],
  ['5000', 'Cost of Goods Sold', 'expense'], ['5100', 'Electricity', 'expense'], ['5200', 'Diesel & Fuel', 'expense'],
  ['5300', 'Labour', 'expense'], ['5400', 'Fleet Expenses', 'expense'], ['5500', 'Repairs & Maintenance', 'expense'],
  ['5600', 'Other Expenses', 'expense'], ['5900', 'Production Cost Absorbed', 'expense'],
];
const PRODUCTS: [string, string, string][] = [
  ['Raw Stone', 'raw_stone', 't'], ['Crushed Stone', 'crushed_stone', 't'],
  ['Stone Dust', 'stone_dust', 't'], ['Granite', 'granite', 'slab'],
];
const SETTINGS: Record<string, string> = {
  business_name: 'Shri Raghav Granite Industries', address: '', gstin: '', phone: '', state: '',
  costing_method: 'weighted_average', invoice_footer: 'Subject to terms agreed at the time of sale.',
};

export async function seedIfEmpty(db: SQLiteDatabase) {
  const a = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM accounts');
  if (a && a.n > 0) return;
  await db.withTransactionAsync(async () => {
    for (const [c, n, t] of ACCOUNTS) await db.runAsync('INSERT INTO accounts(code,name,type,is_system) VALUES(?,?,?,1)', c, n, t);
    for (const [n, c, u] of PRODUCTS) await db.runAsync('INSERT INTO products(name,category,base_unit) VALUES(?,?,?)', n, c, u);
    for (const [k, v] of Object.entries(SETTINGS)) await db.runAsync('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', k, v);
  });
}
