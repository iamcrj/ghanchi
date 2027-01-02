# GhanChi

Mobile-first INR expense dashboard built with React and Vite. Overview opens on the latest year unless a different period is set in Settings. Choose a year or month, then open Filters to select one or more categories, subcategories, merchants and payment sources. The preview shows the matching transaction count and net spend. Clear filters keeps your chosen period.

The dashboard uses the current API fields directly. It adds merchant, subcategory and refund-aware details, with filterable category, subcategory, merchant, payment source and free-text search. It also provides monthly bars, category and subcategory breakdowns, payment rewards, a transaction audit list and transaction detail panels. The default transaction list shows the latest 30 calendar days. Adding a search or filter expands the list to matching history across the complete API response. Aggregates and the Analytics, Cards and More sections always use the complete response.

## Exploring expenses

Enable **More → Settings → Always show current month** to default to the newest month with transactions. Overview, Pivot and Analytics share a period, while Cards and Transactions each have an independent period. Manual selections including All time override the default until reload or a change to the setting. Recurring and Year recap keep their full history.

- The Overview chart shows up to six calendar months ending in the selected month, or the latest recorded month for All time. Switch between Gross, Net and Cashback. Year recap opens the year of the chart’s final month.
- Use Show more to expand category, payment source, subcategory and cashback breakdowns. Cashback percentages show the share of total cashback. Select a transaction to expand its details inline. Free-text search is available in Transactions and Pivot.
- Open **More → Advanced reports** to group filtered expenses by any combination of date, month, year, category, subcategory, merchant, payment source and notes. Remove fields with ×, swap axes or reset to category by month. Cashback rates use total cashback divided by total spend.
- Run `node --test` to check the calculations.

## Transactions

- Search notes, categories, merchants and sources. Smart search uses local keyword rules. Relative months use the latest transaction date.
- Use Filters for inclusive date and amount ranges and multi-select categories, subcategories, merchants and payment sources. Filters last for the current session.
- Alerts compare purchases with category medians and flag monthly increases of at least 25%. Lifestyle groups expenses by label. Timeline highlights months with the highest spend and cashback.
- Cashback estimates use observed rates from at least three purchases per card and exclude refunded transactions. They cannot account for future offers, eligibility or reward caps.
- Subscriptions shows charges, detected monthly schedules and possible payment gaps. A missing record does not confirm a missed payment.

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
- **Installation** is available in Settings. Run `npm run build` followed by `npm run preview` to test the installable version locally. On HTTPS or localhost the service worker caches the app files. A new sign-in requires network access, even when expenses are cached.

## Local preview

Use Node.js 22.12+. Copy `.env.example` to `.env` and configure `VITE_AUTH_API_URL`. Run `npm ci`, then `npm run dev`. Without `VITE_API_URL` the page shows sample expenses after sign-in. Run `npm run lint` and `npm run build` before publishing.

## Passphrase sign-in

Set `VITE_AUTH_API_URL` to the direct HTTPS authentication endpoint. Local development also accepts HTTP on localhost. During `npm run dev`, the browser posts to `/__ghanchi/auth` on the same local origin. Vite forwards the request to the configured authentication endpoint. Restart Vite after editing the environment.

GitHub Pages and production builds contact the Worker directly. The Worker must return `Access-Control-Allow-Origin: https://iamcrj.github.io` on both successful and failed authentication responses. Use the exact origin of the published site if it changes. The origin excludes the repository path. A browser can reject an HTTP 200 response that curl can read.

For a Cloudflare Worker, keep the existing verification logic and wrap its response before returning it. This example assumes that the existing handler is named `verify`.

```js
const result = await verify(request, env);
const response = new Response(result.body, result);
response.headers.set("Access-Control-Allow-Origin", "https://iamcrj.github.io");
response.headers.set("Cache-Control", "no-store");
return response;
```

GhanChi rejects blank input and sends a POST with the UTF-8 passphrase encoded as raw Base64 text (`text/plain;charset=UTF-8`). Only a direct HTTP 200 grants access. Return 401 or 403 for an invalid passphrase. A 200 response containing an error message still grants access. Redirects, timeouts, and missing configuration block sign-in.

After a successful sign-in the browser remembers access across reloads, tabs and restarts, for seven days from the latest successful login. Reopening the app does not extend that period. Older sign-ins without a timestamp require a fresh login. **Settings → Privacy → Sign out** clears the remembered sign-in and expense cache, and signs out other tabs on the same site. Clearing site data or changing any API URL also requires signing in again. If persistent storage is blocked, access lasts only for the current page. The app saves neither the passphrase nor its Base64 encoding.

The browser marker is editable and cannot be revoked by changing the passphrase on the Worker. Anyone using the same browser profile can view expenses until sign-out or expiry. Use a dedicated passphrase and avoid logging request bodies.

This controls the dashboard UI only. All configured URLs are visible in built code. Each expense endpoint must independently enforce authorization to protect its data. The existing local cache remains readable on the device until cleared.

## Expense views

Choose Chirag, Ghanishtha or Combined from the sidebar dropdown. On mobile, tap the name beneath GhanChi to open the view picker. **Settings → Preferences → Default expense view** sets the view for future visits in this browser. Chirag is the initial default. One sign-in opens all views.

Set `VITE_API_URL` for Chirag and `VITE_GHANISHTHA_API_URL` for Ghanishtha in both the local environment and GitHub Actions variables. Each accepts its own Apps Script deployment URL ending in `/exec` or `/exec?type=allExpenses`. Missing or identical secondary URLs disable the additional views.

Each person's data has its own 24-hour cache and permissions. Combined requires both sources, keeps matching transaction IDs distinct and labels payment sources with their owner. Refreshing Combined requests both sources. Combined has no write endpoint. Switch to the individual view to make changes.

## Google Sheets

**Only use data suitable for public viewing.** The static site exposes its API URL to visitors. Anyone with access to the public endpoint can read every returned row. For private expenses use an authenticated backend before connecting real data.

### Expense and configuration endpoints

Set VITE_API_URL in .env and in the GitHub Actions repository variables to the full Apps Script URL ending in `/exec?type=allExpenses`. Restart Vite after editing .env. The app uses the same deployment for `?type=configs`, preserving other URL parameters.

The first load fetches each profile’s configuration once and stores it separately in localStorage with no expiry. **Settings → Expense data → Refresh configuration** reloads the configuration and expenses for the active profile, or both profiles in Combined. Ordinary refreshes, expense cache expiry, and transaction submissions reuse the saved configuration. Clearing site storage or changing a deployment URL requires a fresh configuration.

The Add and Edit menus use `categories`, `subCategories` and `paymentSources` from this response. Filters use only values in the transactions. Card terms and statement cycles use `cardConfigs`. Permissions come from `dataConfigs`. The API must still enforce permissions on every request, since browser permissions stay cached until manually refreshed.

The dashboard maps notes to description, type to category and source to payment. Empty notes use the category. Dates retain the day shown in the sheet. Totals use the original amounts and show cashback separately.

### Managing transactions

In **Transactions → Activity**, choose **Add** and use **Add another** to queue purchases. Expand a row and choose **Duplicate transaction** to start an editable purchase dated today in India, with cashback and refunds reset to zero. Review it individually or use **Add another** to build a batch. Expand a row for **Edit** or **Delete**. Submit that edit or confirm that deletion individually, or choose **Add to batch** to keep the row selected while you pick others. Choose **Review batch** to edit any remaining entries or confirm the selection. You can also start with **Select**. Drafts stay in memory until submitted or discarded. Leaving the page can discard them. Review each batch before submitting. Dates are fixed for existing purchases. Date, amount, payment source, category and notes are required. Subcategory, merchant, cashback and refunds are optional.

The Submitted checkmark acknowledges the batch while the app saves changes in the background. Keep the tab open until the progress bar disappears. You can navigate between pages and expense views. Open **Needs your attention** for failure details. Review and resubmit only confirmed failures. Pending work and alerts live in memory for the current session.

The full Apps Script deployment must support the following operations on the same endpoint. The optional sample script below only supports reading expenses. A missing configuration leaves the app read-only.

| Query type | Required flag in `dataConfigs` | Request |
| --- | --- | --- |
| `allExpenses` | `allowGet` | GET |
| `addExpense` | `allowInsert` | POST an array of new expenses |
| `editExpense` | `allowEdit` | POST an array of identifiers and changed fields |
| `deleteExpense` | `allowDelete` | POST an array of identifiers |

Only numeric 1 enables a write. Each submission sends one JSON array of up to 200 entries using a text/plain body. After successful writes the app refreshes the full list and cache. Partial responses keep failed entries for review. If the result is uncertain, check the sheet before resubmitting, especially for additions.

**Deployment warning** — The browser sign-in and global flags do not authenticate requests to Apps Script. An anonymously accessible deployment accepts writes from anyone with the URL while the corresponding flags are enabled. Protect the endpoint before enabling writes on a public deployment. Cached expense data may remain readable until refresh or cache expiry.

### Optional setup for a new spreadsheet

1. Create a tab named **Expenses**. Use columns A through E in this order, with headers in row 1.

   | Date | Description | Category | Amount | Payment |
   | --- | --- | --- | ---: | --- |
   | 2026-12-18 | Weekly groceries | Groceries | 2450 | UPI |

   Use Sheets date cells or YYYY-MM-DD text and nonnegative numeric amounts in rupees. Category and payment can be blank.
2. Open **Extensions → Apps Script** in the sheet. Paste [Code.gs](apps-script/Code.gs) and save.
3. For public data, choose **Deploy → New deployment → Web app**, execute as yourself and allow access to **Anyone**. Authorize and copy the deployed URL ending in /exec.
4. Copy .env.example to .env and set VITE_API_URL to that URL. Restart Vite.

The dashboard stores the expense response in browser local storage. Page loads reuse it for 24 hours after a successful fetch. The header refresh button and mobile pull-to-refresh share a five-minute cooldown per profile after a successful manual refresh. Combined reuses recently refreshed data and requests only the remaining profile. Settings can refresh at any time. A successful refresh starts a new 24-hour expense cache period. A failed refresh leaves the previous cache intact. Clear site data to remove saved expenses from a shared device.

An existing API may return an array or the following JSON object.

```json
{"expenses":[{"date":"2026-12-18","description":"Weekly groceries","category":"Groceries","amount":2450,"payment":"UPI"}]}
```

## GitHub Pages

1. In the target GitHub repository, select **Settings → Pages → Source → GitHub Actions**.
2. Under **Settings → Secrets and variables → Actions → Variables**, add `VITE_AUTH_API_URL` for sign-in, `VITE_API_URL` for Chirag and `VITE_GHANISHTHA_API_URL` for Ghanishtha. Never put passphrases or credentials in these variables.
3. Push the project to main. The included workflow builds and deploys dist. Relative asset paths support repository subdirectories. Run the workflow again after changing the URL. Use the dashboard refresh button to see sheet edits immediately.

### Monthly reports and submission history

Open **More → Monthly report** for estimates, records and month comparisons. **Calendar → Heatmap** shows the year by category. Under **Insights → Merchants**, choose **Compare merchants** to compare up to three merchants within a period. Hold a supported summary metric or press Shift + Enter to see the formula.

The header information button shows cache and refresh details. To optionally retain submission history in the API, repeat these steps for each profile’s separate Apps Script project.

1. Add the contents of [SubmissionHistory.gs](apps-script/SubmissionHistory.gs) as a new script file in the existing project. Keep the current expense and configuration handlers.
2. In the existing `doPost`, insert `recordSubmissionHistory(type, results);` after `SpreadsheetApp.flush();`, before the single-result return and while the script lock is held.
3. Include `submissionHistory: recentSubmissionHistory(),` in every successful `allExpenses` response, including the empty response. Keep the existing read permission check.
4. Deploy a new version of the existing deployment, then refresh expenses in Settings.

The helper retains the latest 30 processed batches per script project. It saves the time, action, batch size and success count. Anyone who can read the API can see these summaries. History starts after deployment. Existing purchases cannot reconstruct past edits and deletions.

### Financial Wrapped and shortcuts

Open **More → Financial Wrapped** or use the desktop sidebar. Choose a year or month, then swipe, select a progress segment or use the arrow keys within the story. Wrapped uses the active profile’s full period, independent of Overview filters. Streaks cover the dates between the first and last recorded purchases. The card ranking uses estimated issuer rewards only where a split is available. Spending styles are descriptive patterns based on your recorded purchases.

**Share card** creates a PNG in the browser. It excludes names, payment sources, merchants and notes. Amounts are off by default. The image still includes the period, purchase count, no-spend streak and spending style. Use Download if device sharing is unavailable.

Press **Ctrl/⌘ + K** to search pages and actions. Use the arrow keys and Enter to run an action. In Overview, open **Spending trend → Focus** to zoom the trend with a pinch or the zoom controls. Touch feedback and animations respect the device’s reduced-motion setting.

### Visual reports

Choose **Visual reports** in the sidebar or More menu. Open it from Analytics to carry over the selected period and filters. Focus expands the chart in the browser. Select a chart label to inspect the total or use the list to reach smaller items.

- **Flow** connects payment sources to categories and subcategories by gross spend. Each column shows up to five leading groups plus a combined remainder when there are more than six. A selected flow highlights the corresponding portion of connected ribbons.
- **Treemap** sizes tiles by gross spend. Select a category and choose Explore subcategories to see its breakdown.
- **Race** ranks each month independently, including gaps between recorded months. Play or use the slider to change months.
- **Cashback** accumulates recorded cashback on purchase dates, including merchant bonuses. Refunds and Paid Back are excluded.
- **Merchants** sizes circles by spend at named merchants. The list includes smaller merchants beyond the first 15.
- **Calendar** shows daily gross, net or cashback with month navigation. Select a day to review purchases.

The charts run locally using the active profile. Hiding amounts also hides these reports.

### Interaction shortcuts

- Press `?` for keyboard shortcuts, `Q` for quick actions, `P` to toggle amount privacy and `Ctrl/Cmd + K` to search.
- In Activity, swipe left to edit an eligible transaction, swipe right for actions or hold to select multiple transactions. Swiping alone never submits a change.
- Open a spending breakdown to inspect matching transactions. Choose the full Activity view for additional filters.
- The 3M and 6M ranges include the latest recorded month and end on the latest transaction date. YTD starts on January 1 of that year.
- Drag the desktop sidebar edge to resize it or double-click to reset. On a keyboard, focus the edge and use the arrow keys.
