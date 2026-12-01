/**
 * SPMB v2 Upload — Google Apps Script
 * =============================================================
 * Deploy / Update sebagai Web App:
 *   - Deploy -> Manage deployments -> Edit (ikon pensil) -> Version: New version -> Deploy
 *   - Execute as: Me
 *   - Who has access: Anyone
 *
 * Struktur folder Google Drive:
 *   📁 Siswa Baru/
 *     └── 📁 2027-2028/
 *           └── 📁 [Nama Peserta] - [NISN]/
 *                 └── NamaPeserta_jenis_dokumen.jpg
 * =============================================================
 */

var ROOT_FOLDER_NAME = "Siswa Baru";

// ─── Entry Point ──────────────────────────────────────────────
function doPost(e) {
  try {
    var params = JSON.parse(e.postData.contents);

    // ── Route: hapus 1 file berdasarkan fileId ────────────────
    if (params.action === 'delete') {
      if (!params.fileId) return jsonResponse({ ok: false, error: 'fileId tidak ada' });
      return deleteFile(params.fileId);
    }

    // ── Route: hapus seluruh folder siswa ─────────────────────
    if (params.action === 'deleteFolder') {
      if (!params.namaLengkap) return jsonResponse({ ok: false, error: 'namaLengkap tidak ada' });
      return deleteStudentFolder(
        params.namaLengkap.trim(),
        (params.nisn || '').trim(),
        (params.academicYear || '').trim()
      );
    }

    // ── Route: upload file ────────────────────────────────────
    var base64Data   = params.base64;
    var mimeType     = params.mimeType;
    var namaLengkap  = (params.namaLengkap || '').trim();
    var nisn         = (params.nisn || '').replace(/\D/g, '');
    var academicYear = (params.academicYear || '').trim();
    var dokumenType  = (params.dokumenType || '').trim();
    var ext          = (params.ext || 'jpg').toLowerCase();

    if (!base64Data || !namaLengkap || !dokumenType) {
      return jsonResponse({ ok: false, error: "Parameter tidak lengkap" });
    }

    // ── Bersihkan nama untuk file & folder ────────────────────
    var namaSlug   = cleanName(namaLengkap);
    var docSlug    = dokumenType.replace(/[^a-zA-Z0-9_-]/g, '_');
    var filePrefix = namaSlug + "_" + docSlug + ".";
    var fileName   = filePrefix + ext;

    // ── Folder root "Siswa Baru" ──────────────────────────────
    var rootFolder = getOrCreateFolder(DriveApp.getRootFolder(), ROOT_FOLDER_NAME);

    // ── Subfolder Tahun Ajaran (misal "2027-2028") ────────────
    var parentFolder = rootFolder;
    if (academicYear) {
      var yearFolderName = academicYear.replace(/[\/\\:*?"<>|]/g, '-');
      parentFolder = getOrCreateFolder(rootFolder, yearFolderName);
    }

    // ── Subfolder Siswa unik: "Nama Lengkap - NISN" ───────────
    var folderName = buildStudentFolderName(namaLengkap, nisn);
    var studentFolder = getOrCreateFolder(parentFolder, folderName);

    // ── Hapus file lama dengan jenis dokumen sama (APAPUN ekstensinya) ──
    var allFiles = studentFolder.getFiles();
    while (allFiles.hasNext()) {
      var existingFile = allFiles.next();
      if (existingFile.getName().indexOf(filePrefix) === 0) {
        existingFile.setTrashed(true);
      }
    }

    // ── Simpan file baru ──────────────────────────────────────
    var blob = Utilities.newBlob(
      Utilities.base64Decode(base64Data),
      mimeType,
      fileName
    );
    var file = studentFolder.createFile(blob);

    // Izinkan siapa saja yang punya link bisa melihat
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    return jsonResponse({
      ok:       true,
      fileId:   file.getId(),
      fileUrl:  "https://drive.google.com/file/d/" + file.getId() + "/view",
      fileName: fileName,
    });

  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

// ─── GET (health check) ───────────────────────────────────────
function doGet() {
  return jsonResponse({ ok: true, message: "SPMB v2 GAS Upload ready" });
}

// ─── DELETE file dari Drive ───────────────────────────────────
function deleteFile(fileId) {
  try {
    var file = DriveApp.getFileById(fileId);
    file.setTrashed(true);
    return jsonResponse({ ok: true, fileId: fileId });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

// ─── DELETE folder siswa dari Drive (termasuk fallback struktur lama) ──
function deleteStudentFolder(namaLengkap, nisn, academicYear) {
  try {
    var rootFolders = DriveApp.getRootFolder().getFoldersByName(ROOT_FOLDER_NAME);
    if (!rootFolders.hasNext()) {
      return jsonResponse({ ok: true, message: 'Root folder tidak ditemukan, skip' });
    }
    var rootFolder = rootFolders.next();
    var cleanNisn  = nisn.replace(/\D/g, '');
    var folderName = buildStudentFolderName(namaLengkap, cleanNisn);
    var deleted    = 0;

    // 1. Cari di dalam subfolder tahun ajaran (struktur v2)
    if (academicYear) {
      var yearName = academicYear.replace(/[\/\\:*?"<>|]/g, '-');
      var yearFolders = rootFolder.getFoldersByName(yearName);
      if (yearFolders.hasNext()) {
        var yearFolder = yearFolders.next();
        deleted += trashFoldersByName(yearFolder, folderName);
        if (cleanNisn && folderName !== namaLengkap) {
          // Hanya hapus folder tanpa NISN jika memang tidak pakai NISN sebelumnya
          // (tidak menghapus jika nama saja agar aman dari bentrok nama sama)
        }
      }
    }

    // 2. Fallback: cek langsung di bawah "Siswa Baru/" untuk folder dengan format "Nama - NISN"
    deleted += trashFoldersByName(rootFolder, folderName);

    // 3. Fallback lama jika NISN kosong
    if (!cleanNisn) {
      deleted += trashFoldersByName(rootFolder, namaLengkap);
    }

    return jsonResponse({ ok: true, deleted: deleted });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}

// ─── Helpers ──────────────────────────────────────────────────

function buildStudentFolderName(namaLengkap, nisn) {
  var safeName = namaLengkap.replace(/[\/\\:*?"<>|]/g, '').trim();
  if (nisn) return safeName + " - " + nisn;
  return safeName;
}

function trashFoldersByName(parent, name) {
  var count = 0;
  var folders = parent.getFoldersByName(name);
  while (folders.hasNext()) {
    folders.next().setTrashed(true);
    count++;
  }
  return count;
}

function getOrCreateFolder(parent, name) {
  var folders = parent.getFoldersByName(name);
  if (folders.hasNext()) return folders.next();
  return parent.createFolder(name);
}

/** Bersihkan nama → "Budi Santoso" → "BudiSantoso" */
function cleanName(name) {
  return name
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .map(function(w) { return w ? w.charAt(0).toUpperCase() + w.slice(1) : ''; })
    .join("") || "Peserta";
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ─── OPTIONS (CORS preflight) ─────────────────────────────────
function doOptions() {
  return ContentService
    .createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT);
}
