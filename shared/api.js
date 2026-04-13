// shared/api.js — Apps Script caller
const APPS_SCRIPT_URL = "PASTE_YOUR_DEPLOYMENT_URL_HERE";

async function callAPI(action, payload = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(APPS_SCRIPT_URL, {
      method: "POST",
      body: JSON.stringify({ action, payload }),
      signal: controller.signal
    });
    return await res.json();
  } catch (err) {
    if (err.name === "AbortError") throw new Error("Server tidak merespons (timeout 15s)");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
