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
Data is not shared between the local file and the Vercel link, or between devices. To move it, use Settings → Download backup, then Settings → Restore from file on the new link.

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
- Data is saved in **this browser on this computer** (localStorage). It is not sent anywhere.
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
js/charts.js      SVG charts (no external libraries)
js/app.js         pages, forms, calculations, reports
```
