// Optional extension to the bound Apps Script. Call inside the existing
// doPost script lock, after flush. Never fail a completed write over logging.
function recentSubmissionHistory() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty("ghanchi.submissions.v1");
    const rows = JSON.parse(raw || "[]");
    return Array.isArray(rows) ? rows.slice(0, 30) : [];
  } catch (error) {
    return [];
  }
}

function recordSubmissionHistory(type, results) {
  try {
    const action = {addExpense:"add", editExpense:"edit", deleteExpense:"delete"}[type];
    if (!action || !results.length) return;
    const item = {time: Date.now(), action, count: results.length,
      saved: results.filter(r => r.status === "success").length};
    const entries = [item].concat(recentSubmissionHistory()).slice(0, 30);
    PropertiesService.getScriptProperties().setProperty("ghanchi.submissions.v1", JSON.stringify(entries));
  } catch (error) {
    console.warn("Could not update submission history");
  }
}
