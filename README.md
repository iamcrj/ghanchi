# GhanChi

Mobile-first, read-only expense dashboard built with React and Vite. Uses INR and shows all dates by default. The month picker updates the summary and list. Search, category and payment filters narrow the list and update its subtotals.

The dashboard uses the current API fields directly. It adds merchant, subcategory and refund-aware details, with filterable category, subcategory, merchant, payment source and free-text search. It also provides monthly bars, category and subcategory breakdowns, payment rewards, a transaction audit list and transaction detail panels. The default transaction list shows the latest 30 calendar days. Adding a search or filter expands the list to matching history across the complete API response. Aggregates and the Analytics, Cards and More sections always use the complete response.

## Exploring expenses

Enable **More → Settings → Always show current month** to default to the newest month with transactions. Overview, Pivot and Analytics share a period, while Cards and Transactions each have an independent period. Manual selections including All time override the default until reload or a change to the setting. Recurring and Year recap keep their full history.

- The Overview chart shows up to six calendar months ending in the selected month, or the latest recorded month for All time. Switch between Gross, Net and Cashback. Year recap opens the year of the chart’s final month.
- Use Show more to expand category, payment source, subcategory and cashback breakdowns. Cashback percentages show the share of total cashback. Select a transaction to expand its details inline. Free-text search is available in Transactions and Pivot.
- Open **More → Advanced reports** to group filtered expenses by any combination of date, month, year, category, subcategory, merchant, payment source and notes. Remove fields with ×, swap axes or reset to category by month. Cashback rates use total cashback divided by total spend.
- Run `node --test` to check the calculations.

## Transactions

- Search notes, categories, merchants and sources. Smart search uses local keyword rules. Relative months use the latest transaction date.
- Use Filters for inclusive date and amount ranges and multi-select categories, subcategories, merchants and payment sources. Saved filters include your search text and stay in this browser. Reset returns to all history.
- Alerts compare purchases with category medians and flag monthly increases of at least 25%. Lifestyle groups expenses by label. Timeline highlights months with the highest spend and cashback.
- Cashback estimates use observed rates from at least three purchases per card and exclude refunded transactions. They cannot account for future offers, eligibility or reward caps.
- Subscriptions shows charges and recent payment patterns. Mark usage manually. Review labels are saved locally and do not cancel or change a subscription.

## Expense data model

The API response is normalized to `date`, `amount`, `type`, `subType`, `source`, `merchant`, `notes`, `cashback` and `refunds`. Dates in `DD-MMM-YYYY` format are converted to ISO calendar dates without applying the browser's local timezone. Merchant and notes are shown separately when both are present.

Gross spend is the sum of `amount`. Net spend is `amount - cashback - refunds`. A refund record is preserved even when it exceeds its transaction's cashback or represents a partial return.

## Dashboard sections

- **More → Year recap** covers the selected calendar year regardless of the default month. Net spend subtracts cashback and refunds. Monthly averages use gross spend across months with transactions. Choose a chart metric and a month to see details. Year-over-year comparisons use overlapping calendar dates and only months with records in both years.

- **Analytics** shares month and spending filters with Overview. Its rolling 30-day, 90-day and custom periods are local to Analytics and compare against the preceding equal number of days. All time shows full totals and a separate latest-month comparison. Weekday averages include days without matching spend. Select calendar days or expand merchant rankings to see transactions. Merchant names take priority over notes and descriptions.
- **Cards** has its own period and payment source selectors. Group activity by category, subcategory, merchant or month and expand a row for transactions. Compare sources by recorded cashback divided by gross spend, including purchases without rewards. The minimum transaction filter applies per source within each category or subcategory. Unspecified sources are excluded from the highlights and category rankings.
- **Overview** shows transaction details on selection. Privacy mode under Settings masks amounts on screen. It does not restrict API access.
- **More** includes recurring estimates, annual summaries and settings. A recurring estimate needs one positive charge per month for three consecutive months with matching category and note and a maximum ten-day spread in payment dates. Selecting an expected payment reveals all recorded past payments and highlights missing months for review. Estimates use the last amount and median payment day. Annual cost assumes twelve similar payments.
- **More → Settings** offers Light, Dark and System themes. Hide when away switches on Hide amounts when the page becomes hidden. Turn off Hide amounts to reveal values again. Expense data shows the transaction count, last refresh and cache expiry. Clearing the cache removes the browser’s saved expense copy and preserves preferences. The current view stays available until reload.
- **Installation** is available in Settings. Run `npm run build` followed by `npm run preview` to test the installable version locally. On HTTPS or localhost the service worker caches the app files. Offline expenses require a previously loaded, unexpired cache.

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
