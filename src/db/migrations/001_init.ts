export const MIGRATION_001 = `
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('owner','manager','operator','accountant')), pin_hash TEXT NOT NULL, pin_salt TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE audit_logs (id INTEGER PRIMARY KEY, at TEXT NOT NULL DEFAULT (datetime('now','localtime')), user_id INTEGER REFERENCES users(id), action TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER, detail TEXT);

CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, category TEXT NOT NULL CHECK(category IN ('raw_stone','crushed_stone','stone_dust','granite')), base_unit TEXT NOT NULL, hsn TEXT, density_kg_per_m3 INTEGER, low_stock_milli INTEGER NOT NULL DEFAULT 0);
CREATE TABLE tax_rates (id INTEGER PRIMARY KEY, hsn TEXT NOT NULL, rate_bps INTEGER NOT NULL, effective_from TEXT NOT NULL, UNIQUE(hsn, effective_from));

CREATE TABLE parties (id INTEGER PRIMARY KEY, type TEXT NOT NULL CHECK(type IN ('customer','supplier')), name TEXT NOT NULL, business_name TEXT, phone TEXT, address TEXT, gstin TEXT, state TEXT, opening_balance_paise INTEGER NOT NULL DEFAULT 0);

CREATE TABLE accounts (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('asset','liability','equity','income','expense')), is_system INTEGER NOT NULL DEFAULT 0);
CREATE TABLE journal_entries (id INTEGER PRIMARY KEY, date TEXT NOT NULL, narration TEXT, source_type TEXT, source_id INTEGER, reverses_entry_id INTEGER REFERENCES journal_entries(id), posted_by INTEGER REFERENCES users(id), created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
CREATE TABLE journal_lines (id INTEGER PRIMARY KEY, entry_id INTEGER NOT NULL REFERENCES journal_entries(id), account_id INTEGER NOT NULL REFERENCES accounts(id), debit_paise INTEGER NOT NULL DEFAULT 0 CHECK(debit_paise>=0), credit_paise INTEGER NOT NULL DEFAULT 0 CHECK(credit_paise>=0), CHECK((debit_paise>0) <> (credit_paise>0)));
CREATE INDEX idx_jl_entry ON journal_lines(entry_id);
CREATE INDEX idx_jl_account ON journal_lines(account_id);
CREATE INDEX idx_je_date ON journal_entries(date);
CREATE TRIGGER journal_no_update BEFORE UPDATE ON journal_lines BEGIN SELECT RAISE(ABORT,'Posted journal lines are immutable'); END;
CREATE TRIGGER journal_no_delete BEFORE DELETE ON journal_lines BEGIN SELECT RAISE(ABORT,'Posted journal lines are immutable'); END;
CREATE TRIGGER journal_hdr_no_delete BEFORE DELETE ON journal_entries BEGIN SELECT RAISE(ABORT,'Posted journals cannot be deleted; reverse instead'); END;

CREATE TABLE stock_movements (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), at TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('inward','outward','adjustment','production_in','production_out','return')), qty_milli INTEGER NOT NULL, unit_cost_paise INTEGER NOT NULL DEFAULT 0, batch_ref TEXT, source_type TEXT, source_id INTEGER, note TEXT);
CREATE INDEX idx_stock_product ON stock_movements(product_id, at);
CREATE TABLE slabs (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), code TEXT NOT NULL UNIQUE, length_mm INTEGER, width_mm INTEGER, thickness_mm INTEGER, colour TEXT, cost_paise INTEGER, price_paise INTEGER, status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available','reserved','sold')), photo_uri TEXT);

CREATE TABLE machines (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, hours_milli INTEGER NOT NULL DEFAULT 0, next_service_date TEXT);
CREATE TABLE machine_maintenance (id INTEGER PRIMARY KEY, machine_id INTEGER NOT NULL REFERENCES machines(id), date TEXT NOT NULL, description TEXT, spare_parts TEXT, cost_paise INTEGER NOT NULL DEFAULT 0, journal_entry_id INTEGER REFERENCES journal_entries(id));
CREATE TABLE production_batches (id INTEGER PRIMARY KEY, batch_no TEXT NOT NULL UNIQUE, at TEXT NOT NULL, machine_id INTEGER REFERENCES machines(id), operator TEXT, shift TEXT, raw_input_milli INTEGER NOT NULL, crushed_milli INTEGER NOT NULL, dust_milli INTEGER NOT NULL, loss_milli INTEGER NOT NULL, electricity_paise INTEGER NOT NULL DEFAULT 0, diesel_paise INTEGER NOT NULL DEFAULT 0, labour_paise INTEGER NOT NULL DEFAULT 0, hours_milli INTEGER NOT NULL DEFAULT 0, downtime_min INTEGER NOT NULL DEFAULT 0, notes TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')), approved_by INTEGER REFERENCES users(id), CHECK(crushed_milli+dust_milli+loss_milli=raw_input_milli));

-- Company fleet ONLY. Buyer trucks never go here.
CREATE TABLE vehicles (id INTEGER PRIMARY KEY, reg_no TEXT NOT NULL UNIQUE, type TEXT, driver_name TEXT, driver_phone TEXT, insurance_expiry TEXT, permit_expiry TEXT, puc_expiry TEXT, odometer_km INTEGER, owner_type TEXT NOT NULL DEFAULT 'company' CHECK(owner_type='company'));
CREATE TABLE vehicle_expenses (id INTEGER PRIMARY KEY, vehicle_id INTEGER NOT NULL REFERENCES vehicles(id), date TEXT NOT NULL, category TEXT NOT NULL, amount_paise INTEGER NOT NULL, note TEXT, journal_entry_id INTEGER REFERENCES journal_entries(id));
CREATE TABLE incoming_trips (id INTEGER PRIMARY KEY, vehicle_id INTEGER NOT NULL REFERENCES vehicles(id), supplier_id INTEGER REFERENCES parties(id), purchase_id INTEGER, pickup_location TEXT, arrived_at TEXT NOT NULL, gross_milli INTEGER NOT NULL, tare_milli INTEGER NOT NULL, net_milli INTEGER NOT NULL, slip_doc_id INTEGER, fuel_litres_milli INTEGER, expense_paise INTEGER NOT NULL DEFAULT 0, odometer_km INTEGER, CHECK(gross_milli>=tare_milli AND net_milli=gross_milli-tare_milli));

CREATE TABLE purchases (id INTEGER PRIMARY KEY, supplier_id INTEGER NOT NULL REFERENCES parties(id), invoice_no TEXT, date TEXT NOT NULL, due_date TEXT, taxable_paise INTEGER NOT NULL DEFAULT 0, gst_paise INTEGER NOT NULL DEFAULT 0, total_paise INTEGER NOT NULL, paid_paise INTEGER NOT NULL DEFAULT 0, journal_entry_id INTEGER REFERENCES journal_entries(id), UNIQUE(supplier_id, invoice_no));
CREATE TABLE purchase_items (id INTEGER PRIMARY KEY, purchase_id INTEGER NOT NULL REFERENCES purchases(id), product_id INTEGER NOT NULL REFERENCES products(id), qty_milli INTEGER NOT NULL, rate_paise INTEGER NOT NULL, gst_bps INTEGER NOT NULL DEFAULT 0, taxable_paise INTEGER NOT NULL);
CREATE TABLE sales_invoices (id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, kind TEXT NOT NULL DEFAULT 'tax_invoice' CHECK(kind IN ('quotation','order','tax_invoice','credit_note')), customer_id INTEGER NOT NULL REFERENCES parties(id), date TEXT NOT NULL, place_of_supply TEXT, taxable_paise INTEGER NOT NULL, cgst_paise INTEGER NOT NULL DEFAULT 0, sgst_paise INTEGER NOT NULL DEFAULT 0, igst_paise INTEGER NOT NULL DEFAULT 0, loading_charge_paise INTEGER NOT NULL DEFAULT 0, total_paise INTEGER NOT NULL, received_paise INTEGER NOT NULL DEFAULT 0, journal_entry_id INTEGER REFERENCES journal_entries(id));
CREATE INDEX idx_inv_customer ON sales_invoices(customer_id, date);
CREATE TABLE invoice_items (id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL REFERENCES sales_invoices(id), product_id INTEGER NOT NULL REFERENCES products(id), qty_milli INTEGER NOT NULL, rate_paise INTEGER NOT NULL, discount_paise INTEGER NOT NULL DEFAULT 0, taxable_paise INTEGER NOT NULL, gst_bps INTEGER NOT NULL);

-- Buyer-owned trucks: plain text fields only, deliberately NO foreign key to the company fleet.
CREATE TABLE dispatches (id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL REFERENCES sales_invoices(id), customer_id INTEGER NOT NULL REFERENCES parties(id), product_id INTEGER NOT NULL REFERENCES products(id), customer_vehicle_no TEXT NOT NULL, driver_name TEXT, driver_phone TEXT, loaded_at TEXT NOT NULL, gross_milli INTEGER NOT NULL, tare_milli INTEGER NOT NULL, net_milli INTEGER NOT NULL, slip_doc_id INTEGER, status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','dispatched','cancelled')), stock_deducted_milli INTEGER NOT NULL DEFAULT 0, CHECK(gross_milli>=tare_milli AND net_milli=gross_milli-tare_milli));

CREATE TABLE payments (id INTEGER PRIMARY KEY, party_id INTEGER NOT NULL REFERENCES parties(id), direction TEXT NOT NULL CHECK(direction IN ('received','paid')), date TEXT NOT NULL, amount_paise INTEGER NOT NULL CHECK(amount_paise>0), method TEXT NOT NULL, reference TEXT, notes TEXT, verified INTEGER NOT NULL DEFAULT 0, verified_by INTEGER REFERENCES users(id), fingerprint TEXT, journal_entry_id INTEGER REFERENCES journal_entries(id));
CREATE UNIQUE INDEX idx_payment_fp ON payments(fingerprint) WHERE fingerprint IS NOT NULL AND reference IS NOT NULL AND reference<>'';
CREATE TABLE payment_allocations (id INTEGER PRIMARY KEY, payment_id INTEGER NOT NULL REFERENCES payments(id), invoice_id INTEGER REFERENCES sales_invoices(id), purchase_id INTEGER REFERENCES purchases(id), amount_paise INTEGER NOT NULL CHECK(amount_paise>0));

CREATE TABLE documents (id INTEGER PRIMARY KEY, category TEXT NOT NULL, title TEXT NOT NULL, file_uri TEXT NOT NULL, mime TEXT, linked_type TEXT, linked_id INTEGER, added_at TEXT NOT NULL DEFAULT (datetime('now','localtime')));
`;
