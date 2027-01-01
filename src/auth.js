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
  const lifetime = 7 * 24 * 60 * 60 * 1000;
  function expiresAt() {
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      const now = Date.now();
      if (endpoint && saved?.scope === scope && Number.isSafeInteger(saved.signedAt)
          && saved.signedAt <= now && now < saved.signedAt + lifetime)
        return saved.signedAt + lifetime;
    } catch { /* Missing or inaccessible session. */ }
    return 0;
  }
  return {
    key,
    expiresAt,
    remembered: () => !!expiresAt(),
    remember() {
      if (!endpoint) return 0;
      const signedAt = Date.now();
      try { localStorage.setItem(key, JSON.stringify({scope, signedAt})); }
      catch { /* Private or restricted storage leaves this tab signed in only. */ }
      return signedAt + lifetime;
    },
    forget() {
      try { localStorage.removeItem(key); }
      catch { /* The current tab can still sign out. */ }
    },
  };
}
