# Ledger — Personal Finance

An installable, mobile-first personal finance PWA with a pure-black interface, offline transaction storage and MongoDB Atlas persistence.

## Features

- Username/password login, one-time owner enrollment, salted password hashing, server-side sessions and sign-out.
- Income, expenses, transaction history, CSV export, spending analytics, budgets and savings goals.
- Main bank balance, credit-card limit, outstanding debt and available credit.
- Credit-card repayments recorded as transfers, not duplicate expenses.
- Offline-first transaction queue with IndexedDB and foreground synchronization when online.
- Install on iPhone from Safari using **Share → Add to Home Screen**.

This is a single-owner app, not a multi-tenant service. Transactions are manually recorded; no bank integration is included.

## Stack

React 19, TypeScript, Vite, Lucide icons, Vercel Functions, MongoDB Atlas, IndexedDB and a service worker. Node.js 22 is the deployment runtime.

## Run and test

```sh
npm install
npm test
npm run build
```

The build generates the PWA service worker and precaches versioned assets. Local builds skip the live database migration and QA. A plain Vite dev server serves the interface but not the serverless API; use Vercel's development tooling for full-stack testing or a separate HTTPS deployment with a test database.

## Deploy

### Existing Ledger instance (preserve all records)

Connect this GitHub repository to the existing Vercel project only if you intend Git commits to deploy it. Keep the existing server-only environment variables and Atlas database. The production build recognizes the existing migration marker and does not recreate or import the data. Do not change the one-time access hash or point the existing instance to a new database.

### Independent fresh instance

1. Create a dedicated MongoDB Atlas database/cluster and database user with read/write access to the `ledger` database. Configure its network access for your deployment.
2. Copy `.env.example` to `.env.local` (ignored by Git). Add your own MongoDB connection URI, SHA-256 hash of a strong randomly generated enrollment key, and a random session secret.
3. Initialize the new, empty database explicitly with `node --env-file=.env.local scripts/init-empty-db.mjs`. Never run this against a database you intend to migrate from another storage provider.
4. Import the repository into Vercel (Vite preset, Node 22, output directory `dist`) and add the three server-only environment variables in Vercel. Leave legacy Blob migration variables unset.
5. Visit the HTTPS deployment and use the enrollment key once to choose your username and password. Keep that key offline and never commit it.

To generate an enrollment key and hash privately on your own machine:

```sh
node -e 'const c=require("node:crypto");const k=c.randomBytes(32).toString("base64url");console.log("Enrollment key (keep private):",k);console.log("LEDGER_ACCESS_HASH:",c.createHash("sha256").update(k).digest("hex"));console.log("LEDGER_SESSION_SECRET:",c.randomBytes(32).toString("hex"))'
```

The enrollment key is not an ordinary login password. Keep all credentials and database records out of Git. Production integration checks use isolated temporary collections and remove those collections afterward.

## Balances

Set starting balances from **Home → Accounts**. Historical transactions do not change opening amounts; newly tracked bank/UPI, debit-card and credit-card entries update the corresponding account. Cash and Other entries are recorded in history, without affecting the two tracked balances. Use **Repay** to record money transferred from the bank to the credit card.

The mobile app remains functional offline after initial online access. Keep the app open after reconnecting until queued transactions have synced. Account setup and budget/goal edits require internet access. Self-service password recovery is not implemented.

## Repository hygiene

This repository contains source code and app assets only. Real credentials, financial records and deployment-specific environment files are intentionally excluded.

## iPhone Shortcuts

Use an Open URLs action with `https://ledger-solo-finance.vercel.app/#quick=expense` or `#quick=income`. The app settings sheet (tap the sync status in the top bar) contains copyable links and instructions.

To prefill a form, use a URL fragment, for example `/#quick=expense&amount=250&title=Coffee&category=Food%20%26%20drinks&account=UPI`. Encode each dynamic value separately. Allowed payment methods: UPI, Cash, Bank, Card, Other. Amounts are INR with at most two decimals. Never put credentials or private data into URLs. Fragments stay out of the server request, but may still be visible in device history or the shortcut itself. A shortcut only opens a review form; the user must save it.

On iPhone, a URL shortcut may launch Safari rather than the installed standalone PWA. Sign in and open the app online in the browser context you intend to use before relying on offline recording. Existing installed Ledger remains unchanged.

## Ashta brand icon

The eight-petal Ashta icon uses the pure-black and periwinkle palette. The vector is in `public/ashta.svg`; `scripts/generate-icons.mjs` writes the exact PNG renders at 180, 192 and 512 pixels before development or build. Use `npm run dev` for the interface, or `npm run build` for deployment. Existing iOS Home Screen installations can cache their icon. Re-add from Safari only after verifying all pending transactions are synchronized.

## Credit card management

Open Home → Accounts → Manage card. Set up the current statement using the issuer's statement date, due date, billed amount, minimum due and any payment already made but not linked to this statement. New repayments dated on or after the statement date are linked to the current statement; existing repayments aren't retroactively counted. A new statement replaces the previous active statement, while repayment transactions remain in Activity.

The card page shows available credit, total outstanding, utilization, estimated unbilled amount, remaining statement amount and minimum due. Due reminders appear in the app, and the calendar download can be imported into a calendar (with a two-day reminder if supported). This is not a web-push notification.

EMI tracking is manual: log the amount per installment, installment count, completed count and next due date. EMI tracking alone does not add a transaction or change the account balances. Offline repayments are queued and synced as before; statement and EMI edits require connectivity. Existing cached plan data remains viewable offline.

## Cash forecast and safe-to-spend
Open **Home → Safe to spend** after setting up tracked bank and card balances. The current month forecast is independent of the overview month selector. Add planned **unrecorded bank** expenses/income with expected dates, and choose a persistent personal cash reserve. Remove a planned item after recording the actual transaction; it does not create a transaction automatically. Overdue plans remain included until removed. Future-dated recorded transactions through month-end are included, and future income is not counted as available cash today.

Safe to spend is the conservative remaining bank cash after future recorded outflows, outstanding card debt (or remaining statement if larger), planned expenses through month-end and the cash reserve. The month-end bank estimate also includes expected income and assumes payment of the remaining credit card statement if due by month-end. The projected free cash reserves remaining card debt and the buffer. Card repayments already recorded are not deducted twice, and card EMI schedules and budgets are not added as duplicate cash commitments. This is a rules-based estimate, not live bank data, automatic payments, or a guarantee. Forecast planning is synced to MongoDB and cached locally; edits require internet access.
