// Bind this script to the spreadsheet containing the Expenses tab.
function doGet() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = book.getSheetByName("Expenses");
  const zone = book.getSpreadsheetTimeZone();
  const rows = sheet.getRange(1, 1, Math.max(1, sheet.getLastRow()), 5).getValues();
  const expenses = rows.slice(1)
    .filter(row => row.some(value => value !== ""))
    .map(([date, description, category, amount, payment]) => ({
      date: date instanceof Date ? Utilities.formatDate(date, zone, "yyyy-MM-dd") : date,
      description, category, amount, payment,
    }));
  return ContentService.createTextOutput(JSON.stringify({ expenses }))
    .setMimeType(ContentService.MimeType.JSON);
}
