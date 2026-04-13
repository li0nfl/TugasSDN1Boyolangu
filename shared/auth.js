// shared/auth.js — Session & auth helpers
const AUTH_KEY = "schoolAppSession";

async function hashPassword(plain) {
  const buffer = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(plain)
  );
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

async function login(username, password) {
  const passwordHash = await hashPassword(password);
  const result = await callAPI("LOGIN", { username, passwordHash });
  if (result.success) {
    const session = {
      ...result.user,
      loginAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString()
    };
    sessionStorage.setItem(AUTH_KEY, JSON.stringify(session));
  }
  return result;
}

function getSession() {
  const raw = sessionStorage.getItem(AUTH_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw);
    if (new Date(session.expiresAt) < new Date()) {
      sessionStorage.removeItem(AUTH_KEY);
      return null;
    }
    return session;
  } catch { return null; }
}

function extendSession() {
  const session = getSession();
  if (!session) return;
  session.expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
  sessionStorage.setItem(AUTH_KEY, JSON.stringify(session));
}

function logout() {
  sessionStorage.removeItem(AUTH_KEY);
  window.location.href = "/login.html";
}

function requireAuth(requiredRole = null) {
  const session = getSession();
  if (!session) {
    window.location.href = "/login.html?redirect=" +
      encodeURIComponent(window.location.pathname);
    return null;
  }
  if (requiredRole && session.role !== requiredRole) {
    window.location.href = session.role === "admin"
      ? "/admin/index.html"
      : "/guru/index.html";
    return null;
  }
  return session;
}

// Session expiry watcher — call once per dashboard page
function watchSession() {
  const WARN_MS = 5 * 60 * 1000; // 5 min before expiry
  const CHECK_INTERVAL = 60 * 1000; // check every minute

  function check() {
    const session = getSession();
    if (!session) {
      showSessionExpiredBanner();
      setTimeout(() => { window.location.href = "/login.html"; }, 5000);
      return;
    }
    const msLeft = new Date(session.expiresAt) - new Date();
    if (msLeft <= WARN_MS) showSessionWarningBanner(Math.ceil(msLeft / 60000));
    else hideSessionBanner();
  }

  setInterval(check, CHECK_INTERVAL);
  check();
}

function showSessionWarningBanner(minsLeft) {
  let el = document.getElementById("sessionBanner");
  if (!el) {
    el = document.createElement("div");
    el.id = "sessionBanner";
    el.className = "fixed top-0 left-0 right-0 z-[200] bg-yellow-400 text-yellow-900 text-sm font-medium px-4 py-2 flex items-center justify-between gap-3";
    document.body.prepend(el);
  }
  el.innerHTML = `
    <span>⏳ Sesi Anda akan berakhir dalam <strong>${minsLeft} menit</strong>.</span>
    <div class="flex gap-2">
      <button onclick="extendSession();hideSessionBanner()" class="bg-yellow-700 text-white text-xs px-3 py-1 rounded-lg">Perpanjang Sesi</button>
      <button onclick="logout()" class="bg-white text-yellow-900 text-xs px-3 py-1 rounded-lg border border-yellow-600">Logout</button>
    </div>`;
}

function showSessionExpiredBanner() {
  let el = document.getElementById("sessionBanner");
  if (!el) {
    el = document.createElement("div");
    el.id = "sessionBanner";
    el.className = "fixed top-0 left-0 right-0 z-[200] bg-red-500 text-white text-sm font-medium px-4 py-2 text-center";
    document.body.prepend(el);
  }
  el.textContent = "Sesi Anda telah berakhir. Mengalihkan ke halaman login...";
}

function hideSessionBanner() {
  const el = document.getElementById("sessionBanner");
  if (el) el.remove();
}
