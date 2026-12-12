# JESA NextGen — Business Tracker

A web app to track clients, projects, payments, invoices, expenses, revenue and goals for JESA NextGen.

## How to open
Double-click **index.html**. It opens in Chrome or Edge. You don't need to install anything, and it works offline.

To explore the app first, go to **Settings → Load demo data**. When you're ready to start for real, use **Settings → Delete all data**.

## Deploy on Vercel
It's a static site with no build step. `vercel.json` holds the config.
```
vercel login      # first time only
vercel --prod     # deploy / update the live site
```
## Cloud sync (Firebase, free)
Follow **FIREBASE_SETUP.md** once. After that, data is saved in Firebase Firestore and shared with your team. People sign in with Google, and only the emails listed in `firestore.rules` get access. Until `js/firebase-config.js` is filled in, the app runs local-only (browser storage), as before.

## Modules
| Page | What it does |
|---|---|
| **Dashboard** | Today, this week and this month revenue, each compared with the previous period. Also shows net profit, pending dues, active projects, client count and overdue invoices. Charts: daily revenue for the last 30 days, month progress against the goal pace, a collection calendar, 12 months of revenue vs expenses, and revenue by service. Lists recent payments, pending dues (with WhatsApp reminders) and upcoming deadlines. |
| **Clients** | Add, edit and delete clients, with search and filters (status, lead source). Shows paid amount and balance for each client. The client detail page has projects, payment history and invoices. One click opens WhatsApp. CSV export. |
| **Projects** | Project value, amount received, balance, progress, deadline (overdue ones are flagged) and status. Table or Board (kanban) view. From each project you can record a payment or create an invoice. |
| **Payments** | Every rupee received, with method (UPI, bank, cash…) and type (advance, milestone, final, AMC). Period filters: today, week, month, last month, FY, custom. CSV export. |
| **Invoices** | GST invoices with line items, discount, and CGST/SGST split. Print or save as PDF, share on WhatsApp, mark as paid (this also records the payment). Shows overdue invoices. |
| **Expenses** | Expense tracking by category, with net profit and margin for the chosen period. |
| **Goals** | Daily, weekly, monthly and yearly revenue targets, plus a new-clients target. You can override the goal for any single month. Also shows achievement history, your daily-goal streak and your best month. |
| **Reports** | Pick any period (month, quarter, FY, year, custom). Shows revenue, expenses, profit, projects won, average deal size and collection rate. Breakdowns: top clients, service, payment method and lead source. Month-by-month table. CSV export. |
| **Settings** | Company profile, GSTIN, bank/UPI details for invoices, invoice prefix, dark mode, backup and restore. |

## Your data
- **With Firebase set up:** data is in the cloud, shared with your team, and the same on every device. Still download a backup now and then.
- **Without Firebase (local-only):** data is saved in **this browser on this computer** (localStorage) and is not sent anywhere.
- **Back up every week:** Settings → Download backup. Keep the `.json` file in Google Drive.
- To move to another computer or browser: Settings → Restore from file.
- If you clear your browser data, you lose the data unless you have a backup.

## Tips
- Press `/` anywhere to search.
- In the payment form, **Fill balance** enters the remaining due amount for you.
- Goals → **Auto-fill from monthly** works out your daily, weekly and yearly goals from your monthly target.

## Files
```
index.html        app shell
css/styles.css    styling (light + dark theme)
js/utils.js       date, money (₹ Lakh/Crore) and DOM helpers
js/store.js       data model, localStorage, demo data
js/cloud.js       Firebase sync + Google sign-in
js/firebase-config.js  your Firebase project keys
firestore.rules   who can access the data (paste into Firebase)
vercel.json       Vercel hosting config
js/charts.js      SVG charts (no external libraries)
js/app.js         pages, forms, calculations, reports
```
