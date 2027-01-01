// Profile-specific configuration has no expiry. Keep it separate from expense data.
const pending = new Map();
const temporary = new Map();
const lists = ["categories", "subCategories", "paymentSources"];
const permissions = ["allowGet", "allowEdit", "allowDelete", "allowInsert"];

function valid(data) {
  return data?.success === true &&
    permissions.every(key=>[0,1].includes(data.dataConfigs?.[key])) &&
    lists.every(key=>Array.isArray(data[key]) && data[key].every(value=>typeof value==="string")) &&
    Array.isArray(data.cardConfigs) && data.cardConfigs.every(card=>typeof card?.name==="string");
}

function read(key,url) {
  let entry=temporary.get(key);
  if (!entry) {
    try { entry=JSON.parse(localStorage.getItem(key)); }
    catch { return null; }
  }
  return entry?.url===url && valid(entry.data) && Number.isFinite(entry.savedAt) ? entry : null;
}

async function download(key,url) {
  const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error("Could not reach the configuration API.");
  const data=await response.json();
  if (data?.code==="OPERATION_NOT_PERMITTED") {
    throw Object.assign(new Error("Viewing expenses is not permitted."),{denied:true});
  }
  if (!valid(data)) throw new Error("Check the configuration response.");
  for (const key of lists) {
    data[key]=[...new Set(data[key].map(value=>value.trim()).filter(Boolean))];
  }
  const entry={url,data,savedAt:Date.now()};
  try {
    localStorage.setItem(key,JSON.stringify(entry));
    temporary.delete(key);
  } catch {
    // Keep the configuration for this tab when persistent storage is unavailable.
    temporary.set(key,entry);
  }
  return entry;
}

export function loadConfiguration(person,apiUrl,refresh=false) {
  const endpoint=new URL(apiUrl);
  endpoint.searchParams.set("type","configs");
  const url=endpoint.href;
  const key="ghanchi:configs:v1:"+person;
  // A view switch or React Strict Mode remount can share an in-flight download.
  if (pending.has(url)) return pending.get(url);
  if (!refresh) {
    const cached=read(key,url);
    if (cached) return cached;
  }
  const request=download(key,url).finally(()=>pending.delete(url));
  pending.set(url,request);
  return request;
}
