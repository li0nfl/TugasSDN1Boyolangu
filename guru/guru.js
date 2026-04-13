// guru/guru.js
let session = null;
let tugasList = [];
let mapelList = [];

// ── Init ───────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  session = requireAuth("guru");
  if (!session) return;

  // Show guru info in header
  mapelList = (session.mapel || "").split(",").map(s => s.trim()).filter(Boolean);
  document.getElementById("guruInfo").textContent =
    `${mapelList.join(" · ")}  ·  👤 ${session.namaLengkap}`;

  watchSession();
  loadTugasGuru();

  // Countdown ticker
  setInterval(tickCountdowns, 1000);

  // Keyboard / click-outside
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
  document.getElementById("taskModal").addEventListener("click", function(e) {
    if (e.target === this) closeModal();
  });
  document.addEventListener("click", e => {
    const panel = document.getElementById("notifPanel");
    const bell  = document.getElementById("bellBtn");
    if (!panel.classList.contains("hidden") && !panel.contains(e.target) && !bell.contains(e.target))
      panel.classList.add("hidden");
  });
});

// ── Load Tugas ─────────────────────────────────────────────────────────────
async function loadTugasGuru() {
  document.getElementById("loadingState").classList.remove("hidden");
  document.getElementById("tableBody").innerHTML = "";
  document.getElementById("emptyState").classList.add("hidden");
  try {
    const res = await callAPI("GET_TUGAS", { role: "guru", guruId: session.id });
    if (res.success) {
      tugasList = res.tugas;
      renderTable();
      renderBell();
    } else {
      showToast("❌ " + res.error, "red");
    }
  } catch (err) {
    showToast("❌ " + err.message, "red");
  } finally {
    document.getElementById("loadingState").classList.add("hidden");
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────
function getDaysLeft(deadline) {
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.round((new Date(deadline + "T00:00:00") - today) / 86400000);
}

function fmtDate(iso) {
  if (!iso) return "—";
  const [y,m,d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function fmtDateTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("id-ID", { day:"2-digit", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit" });
}

function daysLabel(days, status) {
  if (status === "Selesai") return "";
  if (days < 0) return `<span class="text-red-600 font-semibold text-xs">${Math.abs(days)} hari terlambat</span>`;
  if (days === 0) return `<span class="text-orange-500 font-semibold text-xs">Hari ini!</span>`;
  if (days <= 2) return `<span class="text-amber-600 font-semibold text-xs">${days} hari lagi</span>`;
  return "";
}

function priorityOrder(p) { return {Tinggi:0,Sedang:1,Rendah:2}[p] ?? 3; }

function pillStatus(s) {
  const m = {Belum:"bg-red-100 text-red-800",Proses:"bg-yellow-100 text-yellow-800",Selesai:"bg-green-100 text-green-800"};
  return `<span class="px-2 py-0.5 rounded-full text-xs font-semibold ${m[s]||""}">${s}</span>`;
}
function pillPrioritas(p) {
  const m = {Tinggi:"bg-pink-100 text-pink-800",Sedang:"bg-purple-100 text-purple-800",Rendah:"bg-blue-100 text-blue-800"};
  return `<span class="px-2 py-0.5 rounded-full text-xs font-semibold ${m[p]||""}">${p}</span>`;
}

// ── Render Table ───────────────────────────────────────────────────────────
function getFiltered() {
  const q  = document.getElementById("fSearch").value.toLowerCase();
  const fs = document.getElementById("fStatus").value;
  const fp = document.getElementById("fPrioritas").value;
  return tugasList
    .filter(t => {
      if (q && !`${t.judul}${t.mapel}${t.deskripsi||""}`.toLowerCase().includes(q)) return false;
      if (fs && t.status !== fs) return false;
      if (fp && t.prioritas !== fp) return false;
      return true;
    })
    .sort((a,b) => {
      const pd = priorityOrder(a.prioritas) - priorityOrder(b.prioritas);
      return pd !== 0 ? pd : (a.deadline||"").localeCompare(b.deadline||"");
    });
}

function renderTable() {
  const filtered = getFiltered();
  const tbody = document.getElementById("tableBody");
  const empty = document.getElementById("emptyState");
  if (filtered.length === 0) {
    tbody.innerHTML = "";
    empty.classList.remove("hidden"); empty.classList.add("flex");
  } else {
    empty.classList.add("hidden"); empty.classList.remove("flex");
    tbody.innerHTML = filtered.map(t => {
      const days = t.deadline ? getDaysLeft(t.deadline) : 999;
      let rowClass = "";
      if (t.status !== "Selesai" && t.deadline) {
        if (days < 0) rowClass = "overdue";
        else if (days <= 2) rowClass = "due-soon";
      }
      const statusOpts = ["Belum","Proses","Selesai"].map(s =>
        `<option value="${s}" ${t.status===s?"selected":""}>${s}</option>`).join("");
      return `<tr class="${rowClass} border-b border-border hover:bg-gray-50/60 transition">
        <td class="px-3 py-2.5 text-muted text-xs">${t.no}</td>
        <td class="px-3 py-2.5 font-medium text-gray-700 whitespace-nowrap">${t.mapel}</td>
        <td class="px-3 py-2.5 text-gray-800 max-w-[150px] truncate">${t.judul}</td>
        <td class="px-3 py-2.5 text-muted max-w-[130px] truncate text-xs">${t.deskripsi||"—"}</td>
        <td class="px-3 py-2.5 whitespace-nowrap">
          <div class="text-xs text-gray-700">${fmtDate(t.deadline)}</div>
          ${daysLabel(days, t.status)}
        </td>
        <td class="px-3 py-2.5 whitespace-nowrap">
          ${t.status !== "Selesai" && t.deadline && days >= 0
            ? `<span id="cd_${t.id}" class="countdown countdown-ok">--:--:--</span>`
            : `<span class="text-xs text-muted">—</span>`}
        </td>
        <td class="px-3 py-2.5">${pillPrioritas(t.prioritas)}</td>
        <td class="px-3 py-2.5" onclick="event.stopPropagation()">
          <select class="inline-status" onchange="quickStatus('${t.id}',this.value)">${statusOpts}</select>
        </td>
        <td class="px-3 py-2.5 text-center">${t.notif?"🔔":"—"}</td>
        <td class="px-3 py-2.5 text-center whitespace-nowrap">
          <button onclick="openEdit('${t.id}')" class="text-xs text-accent hover:underline mr-2">Edit</button>
          <button onclick="deleteTask('${t.id}')" class="text-xs text-red-500 hover:underline">Hapus</button>
        </td>
      </tr>`;
    }).join("");
  }
  renderSummary();
  tickCountdowns();
}

function renderSummary() {
  document.getElementById("cTotal").textContent  = tugasList.length;
  document.getElementById("cBelum").textContent  = tugasList.filter(t=>t.status==="Belum").length;
  document.getElementById("cProses").textContent = tugasList.filter(t=>t.status==="Proses").length;
  document.getElementById("cSelesai").textContent= tugasList.filter(t=>t.status==="Selesai").length;
}

// ── Countdown ──────────────────────────────────────────────────────────────
function tickCountdowns() {
  const now = Date.now();
  tugasList.forEach(t => {
    if (t.status === "Selesai" || !t.deadline) return;
    const el = document.getElementById(`cd_${t.id}`);
    if (!el) return;
    const deadlineMs = new Date(t.deadline + "T23:59:59").getTime();
    const diff = deadlineMs - now;
    const days = getDaysLeft(t.deadline);
    if (diff <= 0) {
      el.textContent = "Lewat!";
      el.className = "countdown countdown-critical";
    } else {
      const totalSec = Math.floor(diff / 1000);
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      el.textContent = h >= 24
        ? `${Math.floor(h/24)}h ${String(h%24).padStart(2,"0")}j ${String(m).padStart(2,"0")}m`
        : `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
      el.className = "countdown " + (days === 0 ? "countdown-critical" : days <= 3 ? "countdown-warn" : "countdown-ok");
    }
  });
}

// ── Bell / Notif Panel ─────────────────────────────────────────────────────
function renderBell() {
  const count = tugasList.filter(t => t.notif && t.status !== "Selesai" && t.deadline && getDaysLeft(t.deadline) <= 3).length;
  const badge = document.getElementById("bellBadge");
  badge.textContent = count;
  count > 0 ? badge.classList.remove("hidden") : badge.classList.add("hidden");

  const relevant = tugasList.filter(t => t.notif && t.status !== "Selesai")
    .sort((a,b) => (a.deadline||"").localeCompare(b.deadline||""));
  const list = document.getElementById("notifList");
  list.innerHTML = relevant.length === 0
    ? `<div class="px-4 py-6 text-center text-xs text-muted">Tidak ada notifikasi aktif</div>`
    : relevant.map(t => {
        const days = t.deadline ? getDaysLeft(t.deadline) : null;
        const label = days === null ? "" : days < 0
          ? `<span class='text-red-500'>${Math.abs(days)} hari terlambat</span>`
          : days === 0 ? `<span class='text-orange-500'>Hari ini!</span>`
          : `<span class='text-amber-600'>${days} hari lagi</span>`;
        return `<div class="px-4 py-3 hover:bg-gray-50 cursor-pointer transition">
          <div class="font-semibold text-xs text-gray-800">${t.mapel} — ${t.judul}</div>
          <div class="text-xs text-muted mt-0.5">${fmtDate(t.deadline)} · ${label}</div>
        </div>`;
      }).join("");
}

function toggleNotifPanel() {
  document.getElementById("notifPanel").classList.toggle("hidden");
}

// ── Toast ──────────────────────────────────────────────────────────────────
function showToast(msg, color = "green") {
  const colors = { green:"bg-green-600", red:"bg-red-500", blue:"bg-blue-600" };
  const el = document.createElement("div");
  el.className = `toast pointer-events-auto ${colors[color]||colors.green} text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg`;
  el.textContent = msg;
  document.getElementById("toastContainer").appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

// ── CRUD ───────────────────────────────────────────────────────────────────
async function saveTask(e) {
  e.preventDefault();
  const id = document.getElementById("editId").value;
  const mapelVal = mapelList.length > 1
    ? document.getElementById("fMapelSelect").value
    : document.getElementById("fMapelInput").value;

  const data = {
    id:        id || undefined,
    mapel:     mapelVal,
    judul:     document.getElementById("fJudul").value.trim(),
    deskripsi: document.getElementById("fDeskripsi").value.trim(),
    deadline:  document.getElementById("fDeadline").value,
    prioritas: document.getElementById("fPrioritasInput").value,
    status:    document.getElementById("fStatusInput").value,
    notif:     document.getElementById("fNotif").checked,
    namaGuru:  session.namaLengkap
  };

  const btn = document.getElementById("saveBtn");
  btn.disabled = true; btn.textContent = "Menyimpan...";
  try {
    const res = await callAPI("SAVE_TUGAS", { userId: session.id, role: "guru", tugas: data });
    if (res.success) {
      showToast(id ? "✅ Tugas diperbarui" : "✅ Tugas ditambahkan");
      closeModal();
      await loadTugasGuru();
    } else {
      showToast("❌ " + res.error, "red");
    }
  } catch (err) {
    showToast("❌ " + err.message, "red");
  } finally {
    btn.disabled = false; btn.textContent = "Simpan";
  }
}

async function deleteTask(id) {
  if (!confirm("Hapus tugas ini?")) return;
  try {
    const res = await callAPI("DELETE_TUGAS", { userId: session.id, role: "guru", tugasId: id });
    if (res.success) { showToast("✅ Tugas dihapus"); await loadTugasGuru(); }
    else showToast("❌ " + res.error, "red");
  } catch (err) { showToast("❌ " + err.message, "red"); }
}

async function quickStatus(id, val) {
  const t = tugasList.find(x => String(x.id) === String(id));
  if (!t) return;
  try {
    const res = await callAPI("SAVE_TUGAS", { userId: session.id, role: "guru", tugas: { ...t, id, status: val } });
    if (res.success) { await loadTugasGuru(); showToast("✅ Status diperbarui"); }
    else showToast("❌ " + res.error, "red");
  } catch (err) { showToast("❌ " + err.message, "red"); }
}

// ── Modals ─────────────────────────────────────────────────────────────────
function setupMapelField() {
  if (mapelList.length > 1) {
    document.getElementById("mapelSingleWrap").classList.add("hidden");
    document.getElementById("mapelSelectWrap").classList.remove("hidden");
    const sel = document.getElementById("fMapelSelect");
    sel.innerHTML = mapelList.map(m => `<option>${m}</option>`).join("");
  } else {
    document.getElementById("mapelSingleWrap").classList.remove("hidden");
    document.getElementById("mapelSelectWrap").classList.add("hidden");
    document.getElementById("fMapelInput").value = mapelList[0] || "";
  }
}

function openAddModal() {
  document.getElementById("editId").value = "";
  document.getElementById("modalTitle").textContent = "Tambah Tugas";
  document.getElementById("taskForm").reset();
  setupMapelField();
  document.getElementById("fPrioritasInput").value = "Sedang";
  document.getElementById("fStatusInput").value = "Belum";
  document.getElementById("taskModal").classList.remove("hidden");
}

function openEdit(id) {
  const t = tugasList.find(x => String(x.id) === String(id));
  if (!t) return;
  document.getElementById("editId").value = t.id;
  document.getElementById("modalTitle").textContent = "Edit Tugas";
  setupMapelField();
  if (mapelList.length > 1) document.getElementById("fMapelSelect").value = t.mapel;
  else document.getElementById("fMapelInput").value = t.mapel;
  document.getElementById("fDeadline").value = t.deadline || "";
  document.getElementById("fJudul").value = t.judul;
  document.getElementById("fDeskripsi").value = t.deskripsi || "";
  document.getElementById("fPrioritasInput").value = t.prioritas;
  document.getElementById("fStatusInput").value = t.status;
  document.getElementById("fNotif").checked = !!t.notif;
  document.getElementById("taskModal").classList.remove("hidden");
}

function closeModal() { document.getElementById("taskModal").classList.add("hidden"); }
