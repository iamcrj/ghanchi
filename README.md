# GhanChi

Mobile-first, read-only expense dashboard built with React and Vite. Uses INR and shows all dates by default. The month picker updates the summary and list. Search, category and payment filters narrow the list and update its subtotals.

## Exploring expenses

- Select a month on the chart to update the overview. Switch between spending, cashback and net spend (expenses minus cashback). The latest month compares through the last recorded day with the same period of the previous month. Missing comparison data is omitted.
- Switch the breakdown between categories and payment sources. Select a row to see matching expenses. Category percentages show share of total spend. Payment rows show cashback earned.
- Filter by cashback and sort by date, amount, cashback, cashback rate or net spend. Each amount includes cashback details and net spend beneath it. Zero-amount expenses show a dash for the rate. Filtered rates use total cashback divided by total spend. The list displays 25 more results at a time. Totals include all matching expenses.
- Run `node --test` to check the calculations.

## Dashboard sections

- **Analytics** compares recorded spending with the preceding month. A custom date range uses the preceding equal number of days where history is available. The calendar covers a full month and links to individual days. Empty dates within the recorded history count as no-spend days. Merchant comparisons group matching descriptions, so different spellings remain separate.
- **Cards** ranks payment sources. Choose a source for monthly trends and select a category to see matching expenses. Rates are calculated from total cashback divided by total gross spending.
- **Expenses** exports all matching transactions in the current sort order as CSV, including rows beyond the first 25. The eye button hides monetary values and disables export. Privacy mode does not restrict API access.
- **More** includes device-local monthly budgets, recurring estimates, annual summaries and settings. Budget projections use gross spending through the most recent recorded date. A recurring estimate needs one positive charge per month for three consecutive months with matching category and note and a maximum ten-day spread in payment dates. Estimates use the last amount and median payment day. Annual cost assumes twelve similar payments.
- **Settings** under More includes dark mode and installation instructions. Run `npm run build` followed by `npm run preview` to test the installable version locally. On HTTPS or localhost the service worker caches the app files. Offline expenses require a previously loaded, unexpired cache. The refresh info button shows the last successful fetch time.

## Local preview

Use Node.js 22.12+ and run `npm ci`, then `npm run dev`. Without a URL the page shows labeled sample data. Run `npm run lint` and `npm run build` before publishing.

## Google Sheets

**Only use data suitable for public viewing.** The static site exposes its API URL to visitors. Anyone with access to the public endpoint can read every returned row. For private expenses use an authenticated backend before connecting real data.

### Existing allExpenses endpoint

Set VITE_API_URL in .env and in the GitHub Actions repository variables to the full Apps Script URL ending in `/exec?type=allExpenses`. Restart Vite after editing .env. No script changes are needed for this endpoint.

The dashboard maps notes to description, type to category and source to payment. Empty notes use the category. Dates retain the day shown in the sheet. Totals use the original amounts and show cashback separately.

### Optional setup for a new spreadsheet

1. Create a tab named **Expenses**. Use columns A through E in this order, with headers in row 1.

   | Date | Description | Category | Amount | Payment |
   | --- | --- | --- | ---: | --- |
   | 2026-12-18 | Weekly groceries | Groceries | 2450 | UPI |

   Use Sheets date cells or YYYY-MM-DD text and nonnegative numeric amounts in rupees. Category and payment can be blank.
2. Open **Extensions → Apps Script** in the sheet. Paste [Code.gs](apps-script/Code.gs) and save.
3. For public data, choose **Deploy → New deployment → Web app**, execute as yourself and allow access to **Anyone**. Authorize and copy the deployed URL ending in /exec.
4. Copy .env.example to .env and set VITE_API_URL to that URL. Restart Vite.

The dashboard stores the expense response in browser local storage. Page loads reuse it for 24 hours after a successful fetch. The dashboard refresh button bypasses the cache and starts a new 24-hour period on success. A failed refresh leaves the previous cache intact. Clear site data to remove saved expenses from a shared device.

An existing API may return an array or the following JSON object.

```json
{"expenses":[{"date":"2026-12-18","description":"Weekly groceries","category":"Groceries","amount":2450,"payment":"UPI"}]}
```

## GitHub Pages

1. In the target GitHub repository, select **Settings → Pages → Source → GitHub Actions**.
2. Add VITE_API_URL as a repository variable under **Settings → Secrets and variables → Actions → Variables**. Leave it unset for the demo.
3. Push the project to main. The included workflow builds and deploys dist. Relative asset paths support repository subdirectories. Run the workflow again after changing the URL. Use the dashboard refresh button to see sheet edits immediately.
