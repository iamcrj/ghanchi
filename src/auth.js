export function authEndpoint(value) {
  try {
    const url = new URL(value);
    const local = ["localhost","127.0.0.1","[::1]"].includes(url.hostname);
    if (url.username || url.password) return null;
    return url.protocol === "https:" || (local && url.protocol === "http:") ? url.href : null;
  } catch {
    return null;
  }
}

export async function authenticate(endpoint, passphrase, request = fetch) {
  const url = authEndpoint(endpoint);
  if (!url || !passphrase.trim()) return false;
  // Preserve significant whitespace and encode Unicode as UTF-8 before Base64.
  const bytes = new TextEncoder().encode(passphrase);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const response = await request(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: btoa(binary),
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(20000),
  });
  return response.status === 200;
}

// Browser convenience only. The Worker returns a status, not a session token.
export function browserSignIn(authUrl, expenseUrl, basePath) {
  const endpoint = authEndpoint(authUrl);
  const key = "ghanchi:signin:v1:" + basePath;
  const scope = JSON.stringify([endpoint, expenseUrl || ""]);
  return {
    key,
    remembered() {
      try { return !!endpoint && localStorage.getItem(key) === scope; }
      catch { return false; }
    },
    remember() {
      if (!endpoint) return;
      try { localStorage.setItem(key, scope); }
      catch { /* Private or restricted storage leaves this tab signed in only. */ }
    },
    forget() {
      try { localStorage.removeItem(key); }
      catch { /* The current tab can still sign out. */ }
    },
  };
}
