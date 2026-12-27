/** @OnlyCurrentDoc */
const SIMULASI = true;
const HARI = 86400000;
const FORM_LAPORAN = 'https://docs.google.com/forms/d/e/1FAIpQLSdd42o74R_nuQ7Y-hoDeHerdkbmasKpOfETKvwV0zAAQ-vpHQ/viewform';

function emailBeta(nilai) {
  return String(nilai).trim().toLowerCase();
}

function tanggalValid(nilai) {
  return nilai != null && typeof nilai.getTime === 'function' && Number.isFinite(nilai.getTime());
}

function versiBeta(versi) {
  return /^v?0\.1\.0( *-? *beta)?$/i.test(String(versi).trim());
}

function batasBeta(akses, undangan) {
  return Math.max(+akses, +undangan) + 7 * HARI;
}

// Pertahankan penanda UJI-5C untuk rumus status dan pengecualian pengingat.
function kelompokBeta(r) {
  return String(r[17] || '').trim().toUpperCase();
}

function izin5C(r, rows, reports, now) {
  const email = emailBeta(r[1]);
  if (rows.some(x => x !== r && x[10] === 'Dipilih' && emailBeta(x[1]) === email)) return {};
  const [access, invite] = r.slice(11, 13);
  if (!tanggalValid(r[0]) || !tanggalValid(invite) || +invite < +r[0] || +invite > now ||
      (access !== '' && (!tanggalValid(access) || +access < +r[0] || +access > now)) ||
      (access === '' && now >= +invite + 7 * HARI)) return {};
  if (reports.some(x => emailBeta(x[1]) === email && versiBeta(x[2]) &&
      x[14] === 'Valid' && (!tanggalValid(x[0]) || +x[0] >= +invite))) return {};
  const until = batasBeta(access || now, invite);
  if (now >= until) return {};
  return {email, until, refreshBy: now + 600000};
}

function sinkron5C() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw Error('Sinkronisasi sedang berjalan.');
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = book.getSheetByName('Testers'), report = book.getSheetByName('Reports');
    const rows = sheet.getRange(1, 1, sheet.getLastRow(), 18).getValues();
    const reports = report.getRange(1, 1, report.getLastRow(), 15).getValues();
    const h = rows.shift(), k = reports.shift();
    if (book.getSpreadsheetTimeZone() !== 'Asia/Jakarta' || h[0] !== 'Cap waktu' ||
        h[1] !== 'Alamat Email' || h[17] !== 'Catatan' || k[0] !== 'Cap waktu' || k[1] !== h[1] ||
        !String(k[2]).startsWith('Versi plugin') || k[14] !== 'Validasi' ||
        h.slice(10, 14).join('|') !== 'Seleksi|Akses WIB|Undangan WIB|Tenggat WIB') {
      tulis5C({});
      throw Error('Periksa struktur Testers dan Reports.');
    }
    const now = Date.now();
    const roster = PropertiesService.getScriptProperties().getProperties().PESERTA_5D || '';
    const emails = roster ? roster.split(',').map(emailBeta) : [];
    if (emails.length > 5 || new Set(emails).size !== emails.length ||
        emails.some(e => !/^[^@\s]+@[^@\s]+$/.test(e))) {
      tulis5C({});
      throw Error('Periksa PESERTA_5D. Maksimal lima email unik.');
    }
    const grants = [];
    const indices = [];
    rows.forEach((r, i) => {
      if (r[10] !== 'Dipilih' || r[17] !== 'UJI-5C' || !emails.includes(emailBeta(r[1]))) return;
      const grant = izin5C(r, rows, reports, now);
      if (grant.email) {
        grants.push(grant);
        indices.push(i);
      }
    });
    if (!grants.length) {
      tulis5C({});
      console.log('Akses simulasi ditutup.');
      return;
    }
    // Kunci skrip tidak mencegah edit manual atau respons Forms baru.
    function barisBerubah(current, original) {
      return !current || [0,1,10,11,12,17].some(j =>
        tanggalValid(original[j]) ? !tanggalValid(current[j]) || +current[j] !== +original[j]
          : current[j] !== original[j]);
    }
    function periksaUlang() {
      const latest = sheet.getRange(1, 1, sheet.getLastRow(), 18).getValues();
      const responses = report.getRange(1, 1, report.getLastRow(), 15).getValues();
      const list = PropertiesService.getScriptProperties().getProperties().PESERTA_5D || '';
      if (list !== roster || JSON.stringify(latest.shift()) !== JSON.stringify(h) ||
          JSON.stringify(responses.shift()) !== JSON.stringify(k)) throw Error('Konfigurasi berubah.');
      for (const i of indices) {
        const r = latest[i];
        if (barisBerubah(r, rows[i]) ||
            !izin5C(r, latest, responses, Date.now()).email) {
          throw Error('Peserta atau laporan berubah saat sinkronisasi.');
        }
      }
    }
    try {
      periksaUlang();
      tulis5C({grants});
      periksaUlang();
      for (const i of indices) {
        const current = sheet.getRange(i+2, 1, 1, 18).getValues()[0];
        if (barisBerubah(current, rows[i])) {
          throw Error('Baris berubah saat sinkronisasi.');
        }
        if (current[11] === '') {
          sheet.getRange(i+2, 12).setValue(new Date(now));
          SpreadsheetApp.flush();
        }
      }
    } catch (error) {
      tulis5C({});
      throw error;
    }
    console.log('Jumlah akses simulasi aktif ' + grants.length);
  } finally {
    lock.releaseLock();
  }
}

function hex5C(bytes) {
  return bytes.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

function sha5C(text) {
  return hex5C(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
}

// S3 Signature V4 untuk satu PUT tetap. Token hanya untuk bucket izin, tanpa akses ke ZIP.
function tulis5C(grant) {
  const {R2_ACCOUNT_ID, R2_ID, R2_SECRET} = PropertiesService.getScriptProperties().getProperties();
  if (!R2_ID || !R2_SECRET) throw Error('Kunci R2 uji belum tersedia.');
  if (!/^[a-f0-9]{32}$/i.test(R2_ACCOUNT_ID)) throw Error('Periksa R2_ACCOUNT_ID.');
  const host = R2_ACCOUNT_ID.toLowerCase() + '.r2.cloudflarestorage.com';
  const path = '/pan-gamelan-izin-uji/akses-5c.json';
  const body = JSON.stringify(grant), hash = sha5C(body);
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const date = stamp.slice(0, 8), scope = date + '/auto/s3/aws4_request';
  const names = 'host;x-amz-content-sha256;x-amz-date';
  const canonical = ['PUT', path, '', 'host:' + host, 'x-amz-content-sha256:' + hash,
    'x-amz-date:' + stamp, '', names, hash].join('\n');
  const sign = ['AWS4-HMAC-SHA256', stamp, scope, sha5C(canonical)].join('\n');
  const bytes = s => Utilities.newBlob(s).getBytes();
  const signature = [date, 'auto', 's3', 'aws4_request', sign].reduce(
    (key, value) => Utilities.computeHmacSha256Signature(bytes(value), key), bytes('AWS4' + R2_SECRET));
  const result = UrlFetchApp.fetch('https://' + host + path, {
    method: 'put', payload: body, contentType: 'application/json', followRedirects: false, muteHttpExceptions: true,
    headers: {'x-amz-content-sha256': hash, 'x-amz-date': stamp,
      Authorization: 'AWS4-HMAC-SHA256 Credential=' + R2_ID + '/' + scope +
        ', SignedHeaders=' + names + ', Signature=' + hex5C(signature)}
  });
  if (result.getResponseCode() !== 200) throw Error('Sinkronisasi R2 gagal, HTTP ' + result.getResponseCode());
}

function jadwalBeta(baris, sekarang, laporan) {
  const email = emailBeta(baris[1]);
  const [akses, undangan] = baris.slice(11, 13);
  if (baris[10] !== 'Dipilih' || !/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(email) ||
      !tanggalValid(akses) || !tanggalValid(undangan) || laporan.has(email)) return;
  const tenggat = batasBeta(akses, undangan);
  const umur = sekarang - (tenggat - 7 * HARI);
  if (!(umur >= 3 * HARI && sekarang < tenggat)) return;
  const hari = umur >= 6 * HARI ? 6 : 3;
  const kolom = hari === 6 ? 17 : 16;
  // Jangan susulkan H+3 pada H+6 atau ulangi pengiriman yang belum pasti.
  if (baris[16] || (baris[15] && (hari === 3 || !tanggalValid(baris[15])))) return;
  return {email, hari, kolom, tenggat: new Date(tenggat)};
}

function pengingatSaron() {
  const kunci = LockService.getScriptLock();
  if (!kunci.tryLock(1000)) return;
  try {
    const buku = SpreadsheetApp.getActiveSpreadsheet();
    const peserta = buku.getSheetByName('Testers');
    const hasil = buku.getSheetByName('Reports');
    const data = peserta.getRange(1, 1, peserta.getLastRow(), 18).getValues();
    const judul = data.shift();
    const header = hasil.getRange(1, 1, 1, 3).getValues()[0];
    if (buku.getSpreadsheetTimeZone() !== 'Asia/Jakarta' || judul[1] !== 'Alamat Email' ||
        judul.slice(10,17).join('|') !== 'Seleksi|Akses WIB|Undangan WIB|Tenggat WIB|Status laporan|Pengingat H+3|Pengingat H+6' ||
        judul[17] !== 'Catatan' || header[0] !== 'Cap waktu' ||
        header[1] !== 'Alamat Email' || !String(header[2]).startsWith('Versi plugin')) {
      throw new Error('Periksa zona waktu atau urutan kolom Testers dan Reports.');
    }
    const aktif = data.filter(r => r[10] === 'Dipilih').map(r => emailBeta(r[1]));
    const gagal = [];
    const waktuSalah = [];
    for (const [i, baris] of data.entries()) {
      if (baris[10] !== 'Dipilih' || kelompokBeta(baris) !== 'RILIS') continue;
      const nomor = i + 2;
      if (aktif.indexOf(emailBeta(baris[1])) !== aktif.lastIndexOf(emailBeta(baris[1]))) {
        gagal.push(nomor);
        continue;
      }
      // Baca respons asli menjelang pengiriman, tanpa menunggu validasi atau kalkulasi Sheets.
      const laporan = new Set();
      const respons = hasil.getRange(1, 1, hasil.getLastRow(), 3).getValues().slice(1);
      for (const [waktu, alamat, versi] of respons) {
        if (!versiBeta(versi) || emailBeta(alamat) !== emailBeta(baris[1])) continue;
        if (!tanggalValid(waktu) || +waktu > Date.now()) {
          waktuSalah.push(nomor);
          laporan.add(emailBeta(alamat));
          break;
        }
        if (+waktu >= +baris[12]) laporan.add(emailBeta(alamat));
      }
      const tugas = jadwalBeta(baris, Date.now(), laporan);
      if (!tugas) continue;
      const {email, hari, kolom, tenggat} = tugas;
      const batas = Utilities.formatDate(tenggat, 'Asia/Jakarta', 'dd-MM-yyyy HH:mm') + ' WIB';
      const subjek = 'PAN Gamelan • Saron Barung 0.1.0 Beta • Pengingat H+' + hari;
      const isi = 'Halo,\n\nMohon kirim hasil uji Saron Barung VST3 0.1.0 Beta sebelum ' + batas +
        ' dengan akun Google yang menerima undangan.\n\n' + FORM_LAPORAN +
        '\n\nJika instalasi atau pengujian terhambat, laporkan langkah terakhir dan pesan kesalahannya. ' +
        'Jika sudah melapor atau ingin mundur, balas email ini.\n\nTerima kasih,\nPAN Gamelan';
      console.log((SIMULASI ? 'Simulasi' : 'Proses') + ' Testers ' + nomor + ' H+' + hari + ' • ' + batas);
      if (SIMULASI) continue;
      if (MailApp.getRemainingDailyQuota() < 1) throw new Error('Kuota email habis. Coba lagi besok.');
      const sel = peserta.getRange(nomor, kolom);
      const terbaru = peserta.getRange(nomor, 1, 1, 18).getValues()[0];
      if (kelompokBeta(terbaru) !== 'RILIS' || emailBeta(terbaru[1]) !== email || +terbaru[11] !== +baris[11] ||
          +terbaru[12] !== +baris[12] || terbaru[10] !== 'Dipilih' || !sel.isBlank()) continue;
      sel.setValue('PERIKSA • proses belum selesai');
      SpreadsheetApp.flush();
      try {
        MailApp.sendEmail(email, subjek, isi);
        sel.setValue(new Date());
        SpreadsheetApp.flush();
      } catch (error) {
        sel.setValue('PERIKSA • kiriman belum terkonfirmasi');
        gagal.push(nomor);
      }
    }
    const pesan = [];
    if (waktuSalah.length) pesan.push('Periksa waktu laporan untuk Testers baris ' + waktuSalah.join(', '));
    if (gagal.length) pesan.push('Periksa duplikasi atau pengiriman di Testers baris ' + gagal.join(', '));
    if (pesan.length) throw Error(pesan.join('. '));
    console.log('Pemeriksaan selesai.');
  } finally {
    kunci.releaseLock();
  }
}
