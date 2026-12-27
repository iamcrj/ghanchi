const state = new URLSearchParams(location.search).get("state");
if (state === "signed-out") {
  document.querySelector("h1").textContent = "You’re signed out";
  document.getElementById("message").textContent = "You’ve left GhanChi. Your Google account may still be signed in on this device.";
}
if (state === "expired") {
  document.getElementById("message").textContent = "Your session needs verification. Continue with your approved Google account.";
}

// Retire the former dashboard cache on this origin only.
try { localStorage.removeItem("ghanchi:expenses:v1"); } catch { /* Storage may be blocked. */ }
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistration("./").then(registration => {
    if (registration?.scope === new URL("./",location.href).href) return registration.update();
  }).catch(()=>{ /* Login works without the old worker. */ });
}
