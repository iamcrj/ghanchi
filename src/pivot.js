import { summarize } from "./analytics.js";

export const dimensions = {
  category: "Category", subType: "Subcategory", payment: "Payment source",
  merchant: "Merchant", year: "Year", month: "Month", date: "Date", notes: "Notes",
};

function bucket(map, key, row) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(row);
}

export function pivot(rows, vertical, horizontal) {
  const groups = new Map(), columns = new Map();
  for (const row of rows) {
    const fields = { ...row, year: row.date.slice(0, 4), month: row.date.slice(0, 7) };
    const key = axis => JSON.stringify(axis.map(field => fields[field] || "Unspecified"));
    const y = key(vertical), x = key(horizontal);
    if (!groups.has(y)) groups.set(y, new Map());
    bucket(groups.get(y), x, row);
    bucket(columns, x, row);
  }
  return {
    columns: [...columns.keys()].sort().map(key => ({ key, total: summarize(columns.get(key)) })),
    groups: [...groups.keys()].sort().map(key => {
      const cells = groups.get(key);
      return { key, total: summarize([...cells.values()].flat()), cells };
    }),
    total: summarize(rows),
  };
}
