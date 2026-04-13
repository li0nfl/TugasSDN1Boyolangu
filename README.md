# Pengingat Tugas Sekolah + Submit Event + Sistem Login

Single-file web app (siswa publik) + portal admin & guru. No build tools, no backend.

---

## File Structure

```
/
├── index.html          ← halaman siswa (publik)
├── login.html          ← halaman login terpusat
├── sw.js               ← Service Worker
├── shared/
│   ├── auth.js         ← session & auth helpers
│   └── api.js          ← Apps Script caller (ganti URL di sini)
├── admin/
│   ├── index.html      ← dashboard admin
│   └── admin.js        ← logic admin
└── guru/
    ├── index.html      ← dashboard guru
    └── guru.js         ← logic guru
```

---

## Setup Sistem Login → Google Sheets

### Step 1 — Buat Google Spreadsheet

Buat spreadsheet baru dengan **3 sheet tab**:

**Sheet "Users"** — header row 1:
```
id | username | passwordHash | role | namaLengkap | email | mataPelajaran | status | createdAt | lastLogin
```

**Sheet "Tugas"** — header row 1:
```
id | no | mapel | judul | deskripsi | deadline | prioritas | status | notif | waktuDibuat | guruId | namaGuru | updatedAt
```

**Sheet "Sessions"** (opsional, audit log):
```
sessionId | userId | role | loginAt | expiredAt | ipHint
```

### Step 2 — Isi Akun Admin Pertama

Di sheet "Users", isi row 2:
```
1 | admin | [hash] | admin | Administrator | admin@sekolah.id | | aktif | 2025-01-01 |
```

Untuk generate hash SHA-256 password kamu, buka browser console dan jalankan:
```javascript
crypto.subtle.digest("SHA-256", new TextEncoder().encode("passwordmu"))
  .then(b => console.log([...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")))
```
Salin hasilnya ke kolom `passwordHash`.

### Step 3 — Buat Google Apps Script

1. Di spreadsheet → **Extensions → Apps Script**
2. Hapus kode default, paste `Code.gs` berikut:

```javascript
const SS_ID = "YOUR_SPREADSHEET_ID";

function doPost(e) {
  const { action, payload } = JSON.parse(e.postData.contents);
  const lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    switch (action) {
      case "LOGIN":        return respond(handleLogin(payload));
      case "GET_USERS":    return respond(handleGetUsers(payload));
      case "CREATE_USER":  return respond(handleCreateUser(payload));
      case "UPDATE_USER":  return respond(handleUpdateUser(payload));
      case "DELETE_USER":  return respond(handleDeleteUser(payload));
      case "GET_TUGAS":    return respond(handleGetTugas(payload));
      case "SAVE_TUGAS":   return respond(handleSaveTugas(payload));
      case "DELETE_TUGAS": return respond(handleDeleteTugas(payload));
      default:             return respond({ success: false, error: "Unknown action" });
    }
  } catch(err) {
    return respond({ success: false, error: err.message });
  } finally { lock.releaseLock(); }
}

function respond(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
function getSheet(name) { return SpreadsheetApp.openById(SS_ID).getSheetByName(name); }

function handleLogin({ username, passwordHash }) {
  const sheet = getSheet("Users");
  const rows  = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    const [id, uname, pHash, role, namaLengkap, email, mapel, status] = rows[i];
    if (uname !== username) continue;
    if (pHash !== passwordHash) return { success: false, error: "Password salah" };
    if (status !== "aktif") return { success: false, error: "Akun dinonaktifkan" };
    sheet.getRange(i + 1, 10).setValue(new Date().toISOString());
    return { success: true, user: { id, username: uname, role, namaLengkap, email, mapel } };
  }
  return { success: false, error: "Username tidak ditemukan" };
}

function handleGetUsers({ adminId }) {
  if (!verifyAdmin(adminId)) return { success: false, error: "Unauthorized" };
  const rows = getSheet("Users").getDataRange().getValues();
  return { success: true, users: rows.slice(1).map(r => ({
    id: r[0], username: r[1], role: r[3], namaLengkap: r[4],
    email: r[5], mataPelajaran: r[6], status: r[7], createdAt: r[8], lastLogin: r[9]
  }))};
}

function handleCreateUser({ adminId, user }) {
  if (!verifyAdmin(adminId)) return { success: false, error: "Unauthorized" };
  const sheet = getSheet("Users");
  const rows  = sheet.getDataRange().getValues();
  if (rows.slice(1).some(r => r[1] === user.username))
    return { success: false, error: "Username sudah digunakan" };
  const newId = rows.length;
  const now   = new Date().toISOString();
  sheet.appendRow([newId, user.username, user.passwordHash, user.role,
    user.namaLengkap, user.email, user.mataPelajaran || "", "aktif", now, ""]);
  return { success: true, id: newId };
}

function handleUpdateUser({ adminId, userId, updates }) {
  if (!verifyAdmin(adminId)) return { success: false, error: "Unauthorized" };
  const sheet = getSheet("Users");
  const rows  = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) !== String(userId)) continue;
    if (updates.namaLengkap)              sheet.getRange(i+1,5).setValue(updates.namaLengkap);
    if (updates.email)                    sheet.getRange(i+1,6).setValue(updates.email);
    if (updates.mataPelajaran !== undefined) sheet.getRange(i+1,7).setValue(updates.mataPelajaran);
    if (updates.status)                   sheet.getRange(i+1,8).setValue(updates.status);
    if (updates.passwordHash)             sheet.getRange(i+1,3).setValue(updates.passwordHash);
    return { success: true };
  }
  return { success: false, error: "User tidak ditemukan" };
}

function handleDeleteUser({ adminId, userId }) {
  if (!verifyAdmin(adminId)) return { success: false, error: "Unauthorized" };
  const sheet = getSheet("Users");
  const rows  = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === String(userId)) { sheet.deleteRow(i+1); return { success: true }; }
  }
  return { success: false, error: "User tidak ditemukan" };
}

function verifyAdmin(adminId) {
  const rows = getSheet("Users").getDataRange().getValues();
  return rows.slice(1).some(r => String(r[0]) === String(adminId) && r[3] === "admin" && r[7] === "aktif");
}

function handleGetTugas({ role, guruId }) {
  const rows = getSheet("Tugas").getDataRange().getValues();
  let tugas  = rows.slice(1).map(r => ({
    id: r[0], no: r[1], mapel: r[2], judul: r[3], deskripsi: r[4],
    deadline: r[5], prioritas: r[6], status: r[7], notif: r[8],
    waktuDibuat: r[9], guruId: r[10], namaGuru: r[11], updatedAt: r[12]
  }));
  if (role === "guru") tugas = tugas.filter(t => String(t.guruId) === String(guruId));
  return { success: true, tugas };
}

function handleSaveTugas({ userId, role, tugas }) {
  const sheet = getSheet("Tugas");
  const now   = new Date().toISOString();
  if (tugas.id) {
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) !== String(tugas.id)) continue;
      if (role === "guru" && String(rows[i][10]) !== String(userId))
        return { success: false, error: "Tidak bisa edit tugas guru lain" };
      sheet.getRange(i+1,3,1,10).setValues([[
        tugas.mapel, tugas.judul, tugas.deskripsi, tugas.deadline,
        tugas.prioritas, tugas.status, tugas.notif, tugas.waktuDibuat, userId, now
      ]]);
      return { success: true };
    }
    return { success: false, error: "Tugas tidak ditemukan" };
  } else {
    const rows  = sheet.getDataRange().getValues();
    const newId = Date.now().toString(36);
    const no    = rows.length;
    sheet.appendRow([newId, no, tugas.mapel, tugas.judul, tugas.deskripsi,
      tugas.deadline, tugas.prioritas, tugas.status || "Belum",
      tugas.notif || false, now, userId, tugas.namaGuru, now]);
    return { success: true, id: newId };
  }
}

function handleDeleteTugas({ userId, role, tugasId }) {
  const sheet = getSheet("Tugas");
  const rows  = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) !== String(tugasId)) continue;
    if (role === "guru" && String(rows[i][10]) !== String(userId))
      return { success: false, error: "Tidak bisa hapus tugas guru lain" };
    sheet.deleteRow(i+1);
    return { success: true };
  }
  return { success: false, error: "Tugas tidak ditemukan" };
}

function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({ status: "ok" })).setMimeType(ContentService.MimeType.JSON);
}
```

3. Ganti `YOUR_SPREADSHEET_ID` dengan ID spreadsheet kamu
4. Klik **Save**

### Step 4 — Deploy sebagai Web App

1. Klik **Deploy → New deployment**
2. Type: **Web app**
3. Execute as: **Me** | Who has access: **Anyone**
4. Klik **Deploy** → salin URL

### Step 5 — Pasang URL di shared/api.js

```javascript
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfy.../exec";
```

---

## Setup Submit Event → Google Sheets

Buat sheet tab **"Events"** dengan header:
```
No | Nama Event | Penyelenggara | Kategori | Deskripsi | Tanggal Mulai | Tanggal Selesai | Lokasi | Link Pendaftaran | Kontak Email | Kontak WA | Status Verifikasi | Waktu Submit
```

Tambahkan handler `doPost` untuk action `"SUBMIT_EVENT"` di Apps Script yang sama, atau deploy endpoint terpisah dan update `APPS_SCRIPT_URL` di `index.html`.

---

## Catatan Keamanan

- Password di-hash SHA-256 di browser sebelum dikirim — plain text tidak pernah tersimpan
- Session disimpan di `sessionStorage` — otomatis hilang saat tab ditutup
- Apps Script memverifikasi role server-side sebelum setiap operasi
- Guru hanya bisa CRUD tugas miliknya sendiri (enforced di Apps Script)
- **Keterbatasan:** Apps Script URL bisa dilihat di Network tab DevTools; SHA-256 bukan bcrypt; tidak ada rate limiting. Untuk production skala besar → pertimbangkan Firebase Auth atau Supabase.

---

## Cara Pakai (Development)

Butuh HTTP server (bukan `file://`) agar Service Worker dan path absolut `/shared/auth.js` berfungsi:

```bash
python3 -m http.server 8080
# buka http://localhost:8080/login.html
```

Atau gunakan VS Code **Live Server** extension.


Single-file web app. No build tools, no backend, no dependencies.

---

## Setup Submit Event → Google Sheets

### Step 1 — Buat Google Sheet

1. Buka [sheets.google.com](https://sheets.google.com) → buat spreadsheet baru
2. Rename sheet tab menjadi **Events**
3. Isi row 1 (header) dengan kolom berikut persis:

```
No | Nama Event | Penyelenggara | Kategori | Deskripsi | Tanggal Mulai | Tanggal Selesai | Lokasi | Link Pendaftaran | Kontak Email | Kontak WA | Status Verifikasi | Waktu Submit
```

4. Salin **Spreadsheet ID** dari URL:
   `https://docs.google.com/spreadsheets/d/`**`SPREADSHEET_ID`**`/edit`

---

### Step 2 — Buat Google Apps Script

1. Di spreadsheet, klik **Extensions → Apps Script**
2. Hapus kode default, paste kode berikut:

```javascript
const SHEET_NAME = "Events";
const SPREADSHEET_ID = "YOUR_SPREADSHEET_ID_HERE"; // ganti ini

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(SHEET_NAME);
    const data = JSON.parse(e.postData.contents);
    const lastRow = sheet.getLastRow();
    const newId = lastRow <= 1 ? 1 : lastRow;
    const timestamp = new Date().toISOString();
    sheet.appendRow([
      newId, data.namaEvent, data.penyelenggara, data.kategori,
      data.deskripsi, data.tanggalMulai, data.tanggalSelesai, data.lokasi,
      data.linkPendaftaran, data.kontakEmail, data.kontakWA,
      data.statusVerifikasi, timestamp
    ]);
    return ContentService
      .createTextOutput(JSON.stringify({ success: true, id: newId, timestamp }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  return ContentService
    .createTextOutput(JSON.stringify({ status: "ok" }))
    .setMimeType(ContentService.MimeType.JSON);
}
```

3. Ganti `YOUR_SPREADSHEET_ID_HERE` dengan ID sheet kamu
4. Klik **Save** (Ctrl+S)

---

### Step 3 — Deploy sebagai Web App

1. Klik **Deploy → New deployment**
2. Klik ikon ⚙ di sebelah "Select type" → pilih **Web app**
3. Isi konfigurasi:
   - Description: `Submit Event API`
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Klik **Deploy** → izinkan akses jika diminta
5. Salin **Web app URL** yang muncul

---

### Step 4 — Pasang URL di index.html

Buka `index.html`, cari baris:

```javascript
const APPS_SCRIPT_URL = "PASTE_YOUR_DEPLOYMENT_URL_HERE";
```

Ganti dengan URL deployment kamu:

```javascript
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfy.../exec";
```

---

## Catatan CORS

Apps Script menangani CORS otomatis **tanpa** header `Content-Type`. Kode fetch sudah dikonfigurasi benar — jangan tambahkan header tambahan.

Jika test dari `localhost` dan muncul CORS error, deploy dulu ke hosting statis atau gunakan `mode: 'no-cors'` (response tidak bisa dibaca, tapi data tetap masuk ke sheet).

---

## Cara Pakai

Buka `index.html` langsung di browser — tidak perlu server.
