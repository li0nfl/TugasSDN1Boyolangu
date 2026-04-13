// sw.js — Service Worker for background deadline notifications
const CACHE_NAME = 'tugas-sw-v1';
const LS_KEY = 'tugasList';
const NOTIF_KEY = 'notifSent';
const TRIGGER_DAYS = [7, 3, 1, 0];

// ── Install & Activate ─────────────────────────────────────────────────────
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// ── Periodic Background Sync ───────────────────────────────────────────────
self.addEventListener('periodicsync', e => {
  if (e.tag === 'check-deadlines') {
    e.waitUntil(checkAndNotify());
  }
});

// ── Message from page (manual trigger when tab is open) ───────────────────
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'CHECK_DEADLINES') {
    checkAndNotify();
  }
});

// ── Notification click → focus/open the app ───────────────────────────────
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      for (const client of clients) {
        if (client.url && 'focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
    })
  );
});

// ── Core check logic ──────────────────────────────────────────────────────
async function checkAndNotify() {
  // Read data from all controlled clients (they share localStorage)
  const allClients = await self.clients.matchAll({ includeUncontrolled: true });

  // Ask a client for the data via postMessage, or fall back to nothing
  // (SW cannot access localStorage directly — data is passed via message)
  // This path is used by periodicsync; the page-open path uses the message channel
  if (allClients.length === 0) return; // no clients, can't read LS

  return new Promise(resolve => {
    const client = allClients[0];
    const channel = new MessageChannel();
    channel.port1.onmessage = e => {
      if (e.data && e.data.tasks) {
        fireNotifications(e.data.tasks, e.data.notifSent || {});
      }
      resolve();
    };
    client.postMessage({ type: 'REQUEST_TASKS' }, [channel.port2]);
    // timeout fallback
    setTimeout(resolve, 3000);
  });
}

function getDaysLeft(deadline) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(deadline + 'T00:00:00');
  return Math.ceil((d - today) / 86400000);
}

function notifKey(taskId, days) {
  return `${taskId}_d${days}_${new Date().toISOString().slice(0, 10)}`;
}

function fireNotifications(tasks, notifSent) {
  const titles = {
    7: '📅 Pengingat Tugas',
    3: '⚠️ Tugas Mendekat',
    1: '🔔 Deadline Besok',
    0: '🚨 Deadline Hari Ini'
  };
  const urgency = { 7: 'low', 3: 'normal', 1: 'high', 0: 'high' };
  const newSent = { ...notifSent };
  let fired = false;

  tasks.forEach(t => {
    if (!t.notif || t.status === 'Selesai' || !t.deadline) return;
    const days = getDaysLeft(t.deadline);
    if (!TRIGGER_DAYS.includes(days)) return;
    const key = notifKey(t.id, days);
    if (newSent[key]) return; // already sent today

    const label = days === 0 ? 'Hari ini!' : days === 1 ? 'Besok!' : `${days} hari lagi`;
    self.registration.showNotification(`${titles[days]}: ${t.judul}`, {
      body: `${t.mapel} — Deadline: ${t.deadline} (${label})`,
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: key,
      requireInteraction: days <= 1,
      urgency: urgency[days],
      data: { taskId: t.id }
    });
    newSent[key] = true;
    fired = true;
  });

  if (fired) {
    // Notify all clients to persist the updated notifSent map
    self.clients.matchAll({ includeUncontrolled: true }).then(clients => {
      clients.forEach(c => c.postMessage({ type: 'UPDATE_NOTIF_SENT', notifSent: newSent }));
    });
  }
}
