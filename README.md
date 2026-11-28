# Shri Raghav Granite Industries — ERP (Android APK)

Offline-first React Native (Expo) app: production, inventory, purchases, sales/GST invoices, company fleet, buyer-truck dispatch,
double-entry accounting, reports, FileVault, PIN login with roles, backups. All data lives in local SQLite.

## Build the APK (GitHub Actions — no Expo account needed)
1. Create a GitHub repository and push this folder to it.
2. Open the **Actions** tab → **Build Android APK** → **Run workflow**.
3. When it finishes (~15–25 min), download **SRGI-ERP-apk** from the run's *Artifacts* and install `SRGI-ERP.apk` on the phone
   (allow "install unknown apps").
4. Pushing a tag like `v1.0.0` also attaches the APK to a GitHub Release.

The workflow runs `npx expo prebuild` and `./gradlew assembleRelease`. The APK is signed with the default debug key — fine for
direct installs, but not for Play Store upload (add your own keystore for that).

## Local build (optional)
```
npm install && npx expo install --fix
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
```
Tests: `npm test`

## First run
Create the owner PIN → Settings: enter state, GSTIN, address; set HSN per product; add your GST rates (none are preloaded);
add customers/suppliers, a purchase of raw stone, a machine, then production batches.

## Business rules enforced
- Money = integer paise; quantities = integer milli-units; no floats in accounting.
- Posted journal lines are immutable (DB triggers); corrections use reversal entries.
- Production batches are `pending` until approved; approval moves stock + posts the journal in one transaction.
- Dispatch is idempotent: re-saving only posts the weight difference; negative stock is rejected.
- Buyer trucks are plain text on the dispatch row — no link to the company fleet and no vehicle expenses.
- Weight↔volume conversion is refused without a verified density.
- Payments: duplicate detection, auto-allocation, advances; verification is a manual, role-gated step.

## Not yet built (be aware)
Quotations/sales orders, credit notes & sales/purchase returns, multi-line invoice/purchase UI (services accept many lines),
FIFO costing in services (logic exists in `src/core/inventory.ts`; services use weighted average), slab register UI,
manual journal-entry screen, customer/supplier statement view, linking trips to purchases in the UI.
GST output is a report for accountant review; the app does not file returns.
