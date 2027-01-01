export const limit = 200;
export const permissions = {add:"allowInsert",edit:"allowEdit",delete:"allowDelete"};
export const labels = {category:"Category",subType:"Subcategory",payment:"Payment source",merchant:"Merchant",
  notes:"Notes",amount:"Amount",cashback:"Cashback",refunds:"Refunds"};
export const moneyFields = ["amount","cashback","refunds"];
export const allowedAction = (configs, action) =>
  configs?.allowGet === 1 && configs[permissions[action]] === 1;

export function editableIds(rows) {
  const ids = new Set(), duplicates = new Set();
  for (const {txnId} of rows) {
    if (!/^TXN-\d{8}-\d{4}$/.test(txnId)) continue;
    if (ids.has(txnId)) duplicates.add(txnId);
    ids.add(txnId);
  }
  for (const id of duplicates) ids.delete(id);
  return ids;
}

export function draft(row) {
  const values = {date:row.date};
  for (const key of Object.keys(labels)) values[key] = String(row[key] ?? "");
  if (values.payment==="—") values.payment="";
  return values;
}

// A repeat purchase has its own date and credits. Only copy editable purchase fields.
export function duplicateDraft(row, today) {
  return {values:draft({...row,date:today,cashback:0,refunds:0})};
}

// A new selection can cross filters and sort orders. Preserve staged values by ID.
export function batchItems(rows, staged=[]) {
  const byId=new Map(staged.map(item=>[item.original.txnId,item]));
  return rows.map(original=>byId.get(original.txnId) || {original,values:draft(original)});
}

function normalized(values) {
  return Object.fromEntries(Object.entries(values).map(([k,v])=>[k,moneyFields.includes(k) ? Number(v) : v.trim()]));
}

export function changedFields({original,values}) {
  const current=normalized(values);
  const before=original && normalized(draft(original));
  return Object.keys(labels).filter(k=>!before || before[k]!==current[k]);
}

export function problem(values, configs, original) {
  const row=normalized(values);
  if (!/^\d{4}-\d\d-\d\d$/.test(row.date) || !Number.isFinite(Date.parse(row.date)) ||
      new Date(row.date).toISOString().slice(0,10)!==row.date) return "Choose a valid date.";
  for (const k of moneyFields) {
    if ((k==="amount" || values[k].trim()) && (!/^\d+(\.\d+)?$/.test(values[k].trim()) ||
        !Number.isFinite(row[k]))) return "Enter a non-negative number for "+labels[k].toLowerCase()+".";
  }
  if (row.merchant.includes("|")) return "Remove the | character from the merchant name.";
  if (!row.payment || row.payment==="—") return "Choose a payment source.";
  if (!row.category || (configs && !configs.categories.includes(row.category) && row.category!==original?.category)) return "Choose a category.";
  if (!row.notes) return "Enter notes for this transaction.";
  if (row.subType && configs && !configs.subCategories.includes(row.subType) && row.subType!==original?.subType) return "Choose a subcategory or leave it blank.";
}

export function payload(action, item) {
  const {original,values}=item;
  if (action==="delete") return {txn_id:original.txnId};
  const row=normalized(values);
  const data=original ? {txn_id:original.txnId} : {date:row.date};
  const names={category:"type",payment:"source"};
  for (const field of changedFields(item)) {
    if (field==="merchant" || field==="notes") {
      data.notes = [row.merchant, row.notes].filter(Boolean).join("|");
    } else data[names[field] || field]=row[field];
  }
  return data;
}

function safeError(message="") {
  if (/Monthly sheet not found/i.test(message)) return "The monthly sheet is missing.";
  if (/Ambiguous monthly/i.test(message)) return "More than one sheet matches this month.";
  if (/Transaction not found/i.test(message)) return "Transaction no longer found. Refresh and check the list.";
  if (/duplicate txn/i.test(message)) return "Multiple entries match. Check the sheet.";
  if (/date/i.test(message)) return "Check the transaction date.";
  if (/header|formula/i.test(message)) return "Check the monthly sheet layout and formulas.";
  return "Could not save this transaction. Check its details and the sheet.";
}

export async function sendBatch(url, configs, action, items, request=fetch) {
  if (!url || !allowedAction(configs,action)) return {denied:true};
  if (!items.length || items.length>limit) throw new Error("Invalid batch size");
  const endpoint=new URL(url);
  endpoint.searchParams.set("type",action+"Expense");
  const body=items.map(item=>payload(action,item));
  const response=await request(endpoint.href,{
    method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},
    body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(180000)
  });
  const result=await response.json();
  if (result?.code==="OPERATION_NOT_PERMITTED") return {denied:true};
  if (!response.ok || result?.results?.length!==items.length || !Array.isArray(result.results))
    throw new Error("Unconfirmed batch");
  const seen=new Set();
  const failures=[];
  for (const {index,status,message,txn_id:id} of result.results) {
    if (!Number.isInteger(index) || !items[index] || seen.has(index) ||
        !["success","error"].includes(status) || (action!=="add" && id!==body[index].txn_id))
      throw new Error("Unconfirmed transaction");
    seen.add(index);
    if (status==="error") failures.push({...items[index],error:safeError(message)});
  }
  return {saved:items.length-failures.length, failures};
}
