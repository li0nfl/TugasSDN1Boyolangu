// admin/admin.js
let session = null;
let guruList = [];
let tugasList = [];

// ── Init ───────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  session = requireAuth("admin");
  if (!session) return;
  document.getElementById("sidebarUser").textContent = session.namaLengkap;
  watchSession();
  loadAll();
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeGuruModal();
  });
  document.getElementById("guruModal").addEventListener("click", function(e) {
    if (e.target === this) closeGuruModal();
  });
});

async function loadAll() {
  await Promise.all([loadGuruList(), loadTugasList()]);
  renderDashboard();
}

// ── Tab switching ──────────────────────────────────────────────────────────
function switchTab(name) {
  ["dashboard","guru","tugas"].forEach(t => {
    document.getElementById(`tab-${t}`).classList.toggle("active", t === name);
    document.getElementById(`nav-${t}`).classList.toggle("active", t === name);
  });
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

// ── Helpers ────────────────────────────────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleDateString("id-ID", { day:"2-digit", month:"short", year:"numeric" }); }
  catch { return iso; }
}

function pillStatus(s) {
  const m = { Belum:"bg-red-100 text-red-800", Proses:"bg-yellow-100 text-yellow-800", Selesai:"bg-green-100 text-green-800" };
  return `<span class="px-2 py-0.5 rounded-full text-xs font-semibold ${m[s]||""}">${s}</span>`;
}
function pillPrioritas(p) {
  const m = { Tinggi:"bg-pink-100 text-pink-800", Sedang:"bg-purple-100 text-purple-800", Rendah:"bg-blue-100 text-blue-800" };
  return `<span class="px-2 py-0.5 rounded-full text-xs font-semibold ${m[p]||""}">${p}</span>`;
}

function getDaysLeft(deadline) {
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.round((new Date(deadline + "T00:00:00") - today) / 86400000);
}

// ── Dashboard ──────────────────────────────────────────────────────────────
function renderDashboard() {
  const aktif = guruList.filter(g => g.status === "aktif").length;
  const non   = guruList.filter(g => g.status === "nonaktif").length;
  const overdue = tugasList.filter(t => t.status !== "Selesai" && t.deadline && getDaysLeft(t.deadline) < 0).length;
  document.getElementById("dGuruAktif").textContent = aktif;
  document.getElementById("dGuruNon").textContent = non;
  document.getElementById("dTotalTugas").textContent = tugasList.length;
  document.getElementById("dOverdue").textContent = overdue;

  // Tugas per mapel
  const mapelCount = {};
  tugasList.forEach(t => { mapelCount[t.mapel] = (mapelCount[t.mapel] || 0) + 1; });
  const rows = Object.entries(mapelCount).sort((a,b) => b[1]-a[1]);
  document.getElementById("dashMapelTable").innerHTML = rows.length === 0
    ? "<span class='text-muted text-xs'>Belum ada tugas</span>"
    : `<table class="w-full text-sm"><thead><tr class="text-xs text-muted border-b border-border">
        <th class="py-1 text-left">Mata Pelajaran</th><th class="py-1 text-right">Jumlah</th></tr></thead>
        <tbody>${rows.map(([m,c]) => `<tr class="border-b border-border/50"><td class="py-1.5">${m}</td><td class="py-1.5 text-right font-semibold">${c}</td></tr>`).join("")}</tbody></table>`;
}

// ── Guru List ──────────────────────────────────────────────────────────────
async function loadGuruList() {
  try {
    const res = await callAPI("GET_USERS", { adminId: session.id });
    if (res.success) {
      guruList = res.users.filter(u => u.role === "guru");
      renderGuruTable();
    } else {
      showToast("❌ " + res.error, "red");
    }
  } catch (err) {
    showToast("❌ " + err.message, "red");
  }
}

function renderGuruTable() {
  const tbody = document.getElementById("guruTableBody");
  const empty = document.getElementById("guruEmpty");
  if (guruList.length === 0) {
    tbody.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }
  empty.classList.add("hidden");
  tbody.innerHTML = guruList.map((g, i) => `
    <tr class="border-b border-border hover:bg-gray-50/60 transition">
      <td class="px-3 py-2.5 text-muted text-xs">${i+1}</td>
      <td class="px-3 py-2.5 font-medium text-gray-800">${g.namaLengkap}</td>
      <td class="px-3 py-2.5 text-gray-600 font-mono text-xs">${g.username}</td>
      <td class="px-3 py-2.5 text-gray-600 text-xs">${g.mataPelajaran || "—"}</td>
      <td class="px-3 py-2.5 text-gray-600 text-xs">${g.email || "—"}</td>
      <td class="px-3 py-2.5">
        <span class="px-2 py-0.5 rounded-full text-xs font-semibold ${g.status==="aktif"?"bg-green-100 text-green-800":"bg-gray-100 text-gray-500"}">${g.status}</span>
      </td>
      <td class="px-3 py-2.5 text-xs text-muted">${fmtDate(g.lastLogin)}</td>
      <td class="px-3 py-2.5 text-center whitespace-nowrap">
        <button onclick="openGuruModal('${g.id}')" class="text-xs text-accent hover:underline mr-2">Edit</button>
        <button onclick="toggleGuruStatus('${g.id}','${g.status}')" class="text-xs ${g.status==="aktif"?"text-yellow-600":"text-green-600"} hover:underline mr-2">${g.status==="aktif"?"Nonaktifkan":"Aktifkan"}</button>
        <button onclick="deleteGuru('${g.id}')" class="text-xs text-red-500 hover:underline">Hapus</button>
      </td>
    </tr>`).join("");
}

// ── Guru Modal ─────────────────────────────────────────────────────────────
function openGuruModal(id = null) {
  document.getElementById("guruForm").reset();
  document.getElementById("gEditId").value = id || "";
  document.getElementById("gUsernameErr").classList.add("hidden");
  document.getElementById("gPwdErr").classList.add("hidden");
  document.getElementById("gFormErr").classList.add("hidden");

  if (id) {
    const g = guruList.find(x => String(x.id) === String(id));
    if (!g) return;
    document.getElementById("guruModalTitle").textContent = "Edit Guru";
    document.getElementById("gPwdLabel").innerHTML = 'Password <span class="text-gray-400 font-normal">(kosongkan jika tidak diubah)</span>';
    document.getElementById("gNama").value = g.namaLengkap;
    document.getElementById("gUsername").value = g.username;
    document.getElementById("gUsername").disabled = true;
    document.getElementById("gMapel").value = g.mataPelajaran || "";
    document.getElementById("gEmail").value = g.email || "";
    document.getElementById("gStatus").value = g.status;
  } else {
    document.getElementById("guruModalTitle").textContent = "Tambah Guru";
    document.getElementById("gPwdLabel").innerHTML = 'Password <span class="text-red-500">*</span>';
    document.getElementById("gUsername").disabled = false;
  }
  document.getElementById("guruModal").classList.remove("hidden");
}

function closeGuruModal() {
  document.getElementById("guruModal").classList.add("hidden");
  document.getElementById("gUsername").disabled = false;
}

async function saveGuru(e) {
  e.preventDefault();
  const id       = document.getElementById("gEditId").value;
  const nama     = document.getElementById("gNama").value.trim();
  const username = document.getElementById("gUsername").value.trim().toLowerCase();
  const pwd      = document.getElementById("gPassword").value;
  const pwdConf  = document.getElementById("gPasswordConfirm").value;
  const mapel    = document.getElementById("gMapel").value.trim();
  const email    = document.getElementById("gEmail").value.trim();
  const status   = document.getElementById("gStatus").value;

  // Validation
  let valid = true;
  document.getElementById("gUsernameErr").classList.add("hidden");
  document.getElementById("gPwdErr").classList.add("hidden");
  document.getElementById("gFormErr").classList.add("hidden");

  if (!nama || !mapel) {
    document.getElementById("gFormErr").textContent = "Nama lengkap dan mata pelajaran wajib diisi";
    document.getElementById("gFormErr").classList.remove("hidden");
    valid = false;
  }
  if (!id && !/^[a-z0-9_]+$/.test(username)) {
    document.getElementById("gUsernameErr").textContent = "Username hanya huruf kecil, angka, underscore";
    document.getElementById("gUsernameErr").classList.remove("hidden");
    valid = false;
  }
  if (pwd) {
    if (pwd.length < 8 || !/[a-zA-Z]/.test(pwd) || !/[0-9]/.test(pwd)) {
      document.getElementById("gPwdErr").textContent = "Password min. 8 karakter, harus ada huruf dan angka";
      document.getElementById("gPwdErr").classList.remove("hidden");
      valid = false;
    } else if (pwd !== pwdConf) {
      document.getElementById("gPwdErr").textContent = "Konfirmasi password tidak cocok";
      document.getElementById("gPwdErr").classList.remove("hidden");
      valid = false;
    }
  } else if (!id) {
    document.getElementById("gPwdErr").textContent = "Password wajib diisi untuk akun baru";
    document.getElementById("gPwdErr").classList.remove("hidden");
    valid = false;
  }
  if (!valid) return;

  const btn = document.getElementById("gSaveBtn");
  btn.disabled = true; btn.textContent = "Menyimpan...";

  try {
    let result;
    if (id) {
      const updates = { namaLengkap: nama, email, mataPelajaran: mapel, status };
      if (pwd) updates.passwordHash = await hashPassword(pwd);
      result = await callAPI("UPDATE_USER", { adminId: session.id, userId: id, updates });
    } else {
      const passwordHash = await hashPassword(pwd);
      result = await callAPI("CREATE_USER", {
        adminId: session.id,
        user: { username, passwordHash, role: "guru", namaLengkap: nama, email, mataPelajaran: mapel }
      });
      if (!result.success && result.error && result.error.includes("Username")) {
        document.getElementById("gUsernameErr").textContent = result.error;
        document.getElementById("gUsernameErr").classList.remove("hidden");
        return;
      }
    }
    if (result.success) {
      showToast(id ? "✅ Data guru diperbarui" : "✅ Akun guru berhasil dibuat");
      closeGuruModal();
      await loadGuruList();
      renderDashboard();
    } else {
      showToast("❌ " + result.error, "red");
    }
  } catch (err) {
    showToast("❌ " + err.message, "red");
  } finally {
    btn.disabled = false; btn.textContent = "Simpan";
  }
}

async function toggleGuruStatus(id, currentStatus) {
  const newStatus = currentStatus === "aktif" ? "nonaktif" : "aktif";
  if (!confirm(`${newStatus === "nonaktif" ? "Nonaktifkan" : "Aktifkan kembali"} guru ini?`)) return;
  try {
    const res = await callAPI("UPDATE_USER", { adminId: session.id, userId: id, updates: { status: newStatus } });
    if (res.success) {
      showToast(`✅ Status diubah ke ${newStatus}`);
      await loadGuruList(); renderDashboard();
    } else { showToast("❌ " + res.error, "red"); }
  } catch (err) { showToast("❌ " + err.message, "red"); }
}

async function deleteGuru(id) {
  if (!confirm("Hapus akun guru ini? Tindakan ini tidak bisa dibatalkan.")) return;
  try {
    const res = await callAPI("DELETE_USER", { adminId: session.id, userId: id });
    if (res.success) {
      showToast("✅ Akun guru dihapus");
      await loadGuruList(); renderDashboard();
    } else { showToast("❌ " + res.error, "red"); }
  } catch (err) { showToast("❌ " + err.message, "red"); }
}

// ── Tugas List ─────────────────────────────────────────────────────────────
async function loadTugasList() {
  try {
    const res = await callAPI("GET_TUGAS", { role: "admin", guruId: session.id });
    if (res.success) {
      tugasList = res.tugas;
      renderTugasTable();
      populateGuruFilter();
    } else { showToast("❌ " + res.error, "red"); }
  } catch (err) { showToast("❌ " + err.message, "red"); }
}

function populateGuruFilter() {
  const sel = document.getElementById("tFilterGuru");
  const cur = sel.value;
  const names = [...new Set(tugasList.map(t => t.namaGuru).filter(Boolean))].sort();
  sel.innerHTML = '<option value="">Semua Guru</option>' +
    names.map(n => `<option ${n===cur?"selected":""}>${n}</option>`).join("");
}

function renderTugasTable() {
  const q  = document.getElementById("tSearch").value.toLowerCase();
  const fg = document.getElementById("tFilterGuru").value;
  const fs = document.getElementById("tFilterStatus").value;
  const filtered = tugasList.filter(t => {
    if (q && !`${t.judul}${t.mapel}${t.namaGuru}`.toLowerCase().includes(q)) return false;
    if (fg && t.namaGuru !== fg) return false;
    if (fs && t.status !== fs) return false;
    return true;
  });
  const tbody = document.getElementById("tugasTableBody");
  const empty = document.getElementById("tugasEmpty");
  if (filtered.length === 0) { tbody.innerHTML = ""; empty.classList.remove("hidden"); return; }
  empty.classList.add("hidden");
  tbody.innerHTML = filtered.map((t, i) => `
    <tr class="border-b border-border hover:bg-gray-50/60 transition">
      <td class="px-3 py-2.5 text-muted text-xs">${i+1}</td>
      <td class="px-3 py-2.5 text-gray-700 whitespace-nowrap">${t.mapel}</td>
      <td class="px-3 py-2.5 text-gray-800 max-w-[180px] truncate">${t.judul}</td>
      <td class="px-3 py-2.5 text-xs text-gray-600 whitespace-nowrap">${t.deadline || "—"}</td>
      <td class="px-3 py-2.5">${pillPrioritas(t.prioritas)}</td>
      <td class="px-3 py-2.5">${pillStatus(t.status)}</td>
      <td class="px-3 py-2.5 text-xs text-gray-600">${t.namaGuru || "—"}</td>
      <td class="px-3 py-2.5 text-center whitespace-nowrap">
        <button onclick="adminDeleteTugas('${t.id}')" class="text-xs text-red-500 hover:underline">Hapus</button>
      </td>
    </tr>`).join("");
}

async function adminDeleteTugas(id) {
  if (!confirm("Hapus tugas ini?")) return;
  try {
    const res = await callAPI("DELETE_TUGAS", { userId: session.id, role: "admin", tugasId: id });
    if (res.success) { showToast("✅ Tugas dihapus"); await loadTugasList(); renderDashboard(); }
    else showToast("❌ " + res.error, "red");
  } catch (err) { showToast("❌ " + err.message, "red"); }
}
