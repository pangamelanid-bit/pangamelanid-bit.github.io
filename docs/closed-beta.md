# Closed beta Saron Barung VST3 0.1.0 untuk Windows x64

## Status distribusi

Distribusi Drive dihentikan. Worker lokal hanya melayani dua ZIP simulasi tanpa installer. Jangan undang peserta untuk memasang plugin sampai paket rilis, panduan khusus versi, keamanan serta SHA-256 disetujui. Simpan data peserta dan tautan privat di luar situs.

### Persiapan setelah paket rilis disetujui

Pilih lima peserta awal. Prioritaskan instalasi pertama di komputer lain dan DAW selain Fender Studio Pro 8. Bila ada peserta dengan RAM 4 GB atau prosesor i3, catat spesifikasi dan hasilnya secara sukarela. Persyaratan minimum belum terkonfirmasi.

Catat waktu mulai setelah akses diberikan dan undangan berhasil dikirim. Jika salah satunya gagal, perbaiki dahulu. Cantumkan tenggat tujuh hari kemudian pada jam yang sama dalam WIB. Jika akses ternyata bermasalah, perbaiki dan kirim tenggat baru. Akses tidak membuktikan unduhan atau instalasi.

## Pengingat H+3 dan H+6 untuk pengelola

Skrip terikat ke spreadsheet beta melalui **Ekstensi → Apps Script**. Salinan lokal ada di `scripts/saron-beta.gs`. Perubahan lokal tidak otomatis memperbarui proyek Google. Jangan menaruh tautan editor atau data peserta di website.

1. Pastikan hanya pengelola yang dapat mengedit spreadsheet. Di Testers, pilih **Dipilih** di K untuk satu baris per email. Kolom R (Catatan) harus berisi RILIS khusus untuk peserta rilis yang sudah disetujui. Nilai kosong, penanda uji dan kelompok lain tidak menerima pengingat. Gunakan baris baru per periode dan nonaktifkan baris lama. Isi L dan M dengan tanggal dan jam WIB saat akses dan undangan benar-benar berhasil. Jangan isi waktu sebagai teks. N menghitung waktu yang lebih akhir ditambah tujuh hari. Skrip menghitungnya dari L dan M dengan aturan yang sama.
2. Biarkan `SIMULASI = true`. Pilih fungsi `pengingatSaron` dan **Jalankan**. Tinjau izin Google dengan akun pengelola. Periksa log untuk nomor baris, tahap dan tenggat. Simulasi tidak mengirim email atau mengisi P–Q. Uji lokal dengan `node --test tests/saron-beta.test.mjs`.
3. **Hanya setelah pengiriman disetujui**, pastikan formulir laporan menerima respons dari peserta dan lakukan uji terbatas dengan akun sendiri. Ubah `SIMULASI` menjadi `false` di editor Google lalu simpan. Di **Pemicu → Tambahkan pemicu**, pilih `pengingatSaron`, sumber berdasarkan waktu, timer per jam, setiap jam. Gunakan satu pemicu milik pengelola. Tidak perlu menerapkan aplikasi web.
4. Skrip memeriksa H+3 mulai 72 jam hingga sebelum 144 jam dan H+6 mulai 144 jam hingga sebelum 168 jam. Pengiriman terjadi saat pemeriksaan berikutnya. P dan Q menyimpan waktu pengiriman masing-masing. Jangan mengirim pengingat manual bersamaan. Untuk berhenti, kembalikan mode simulasi dan hapus pemicu. Tandai **Mundur** di K bila peserta mundur.

Hanya respons Reports dengan cap waktu valid di A sejak undangan M, email Google terverifikasi yang sama di B dan versi 0.1.0 di C yang langsung menghentikan pengingat berikutnya, termasuk bila belum divalidasi. Versi boleh diawali v dan diakhiri Beta. Pertahankan pengumpulan email terverifikasi di kedua formulir. Bila laporan masuk tepat saat email diproses, satu pengingat masih mungkin terkirim.

Jika dua baris **Dipilih** memakai email yang sama, periksa keduanya dan pertahankan satu baris aktif. Jika kuota habis, pemeriksaan berikutnya mencoba lagi selama masih dalam jendela pengiriman. Jika P atau Q menampilkan **PERIKSA**, cek log eksekusi dan riwayat pengiriman. Bila sudah terkirim, isi tanggal dan jam sebenarnya. Kosongkan penanda hanya bila yakin email belum terkirim dan masih perlu dicoba ulang. Jika ragu, biarkan penanda untuk mencegah duplikasi. Waktu kirim tidak membuktikan email diterima atau dibaca.

## Panduan peserta

Masuk dengan OTP yang dikirim ke email undangan. Gunakan akun Google yang sama untuk melapor. Jangan bagikan OTP atau ZIP. Jika akses ditolak atau versi lain sudah terpasang, hubungi pengelola. Untuk simulasi, cukup verifikasi unduhan dan laporkan hasilnya. Lewati langkah instalasi dan DAW.

1. Periksa nama, versi, ukuran dan SHA-256 terhadap acuan tim. Bila acuan hilang, hasil berbeda atau muncul peringatan keamanan, hentikan dan laporkan.
2. Khusus paket rilis yang telah disetujui, tutup DAW dan ikuti petunjuk pemasangan paket tersebut. Catat peringatan dan kesalahan. Gunakan proyek kosong dan volume rendah.
3. Buka DAW, pindai ulang VST3 dan cari **PAN GAMELAN JAWA**. Tambahkan sebagai instrumen di trek baru.
4. Mainkan beberapa nada MIDI pada rentang bilah. Pastikan suara keluar. Menurut README, C3 dan C#3 mengatur artikulasi Bekem/Normal. Penamaan oktaf dapat berbeda antar-DAW.
5. Simpan proyek dengan klip MIDI pendek buatan sendiri. Tutup dan buka kembali. Periksa pengaturan serta suara.
6. Ekspor klip menjadi audio dan dengarkan hasilnya. Catat jika hening, terpotong, atau berbeda dari pemutaran langsung.

Jika plugin tidak terdeteksi, cek apakah DAW memindai `%LOCALAPPDATA%\Programs\Common\VST3`. Jika plugin terbuka tanpa suara, cek MIDI, keluaran trek dan keberadaan `%LOCALAPPDATA%\PAN Gamelan\SoundLibrary\PAN_Saron_Barung.pang`. Laporkan langkah yang gagal sebelum mencoba perbaikan. Tidak perlu memaksa melanjutkan.

Untuk melepas plugin, tutup DAW dan gunakan petunjuk penghapusan untuk versi yang sama.

### Kerjakan satu tugas sesuai undangan

| Kelompok | Percobaan | Yang dilaporkan |
|---|---|---|
| A | Tutup dan buka DAW lagi setelah pemindaian | Apakah plugin tetap ditemukan tanpa pemindaian manual? |
| B | Mainkan nada yang sama dengan tiga tingkat velocity MIDI | Apakah keras bunyi berubah dan ada nada yang tidak merespons? Sampel memakai satu lapisan dengan perubahan gain. |
| C | Coba Slendro 9, Pelog 12 dan Pelog 7 bilah | Sebutkan mode dan bilah yang hening, terpotong atau terasa janggal. |
| D | Putar klip berulang selama 10 menit lalu ekspor | Catat gangguan, waktu muncul dan perbedaan hasil ekspor. Hindari perubahan Master mendadak. |

Perubahan Pan atau Stereo Width ekstrem dapat menimbulkan bunyi berderak. Bila terjadi, catat apakah kontrol sedang berubah atau diam.

### Kirim hasil melalui formulir di undangan

Gunakan email pendaftaran. Cantumkan versi plugin, Windows, DAW beserta versinya, dan kelompok. Untuk tiap langkah pilih **Berhasil**, **Bermasalah**, **Terhambat** atau **Belum diuji**. Jika terhambat, jelaskan langkah terakhir, tindakan, hasil yang diharapkan, hasil aktual dan pesan kesalahan bila ada. Tandai langkah lanjutan yang tidak dapat dilakukan sebagai Terhambat.

Berikan satu bukti berupa tangkapan layar yang dipotong, audio permainan sendiri, video pendek atau catatan teknis yang bisa diperiksa. Contoh catatan sukses ialah mode yang dipilih, perubahan yang dicoba, pengaturan yang bertahan setelah proyek dibuka kembali dan hasil ekspor. Jangan sertakan proyek lengkap, materi klien, alamat email lain atau informasi pribadi di bukti.

### Pemberitahuan privasi untuk formulir

PAN Gamelan menggunakan nama panggilan, email Google terverifikasi, informasi perangkat dan DAW, pengalaman VST, jawaban dan bukti untuk menyeleksi penguji, memberikan akses, mengirim pengingat, memeriksa masalah dan menentukan prioritas undangan berikutnya. Data pendaftaran dan laporan disimpan di layanan Google dengan akses pengelola beta. Cloudflare memproses email untuk OTP dan pemeriksaan akses. Daftar izin privat memuat email serta waktu kedaluwarsa. Bukti tidak dipublikasikan.

Pengelola menghapus lampiran paling lambat 30 hari setelah periode pengujian ditutup. Data identitas dan respons disimpan maksimal 90 hari setelah penutupan. Setelah itu hanya rangkuman teknis tanpa identitas yang dipertahankan. Untuk mengundurkan diri, memperbaiki data atau meminta penghapusan, gunakan kontak pengelola di formulir atau balas email undangan.

- [ ] Saya bersedia menguji dan melapor dalam tujuh hari, termasuk bila instalasi gagal, serta tidak membagikan paket beta.
- [ ] Saya menyetujui penggunaan dan masa penyimpanan data di atas.

## Validasi pengelola

Sebelum membuka pendaftaran, tampilkan alamat kontak aktif di kedua formulir. Tetapkan tanggal penutupan dan jadwalkan pembersihan manual di Forms, Sheets, Drive, izin R2, daftar Cloudflare Access dan salinan kerja sesuai batas di atas. Cabut akses saat peserta mundur atau periode ditutup.

1. Cocokkan email terverifikasi dan versi dengan undangan. Tahan respons yang tidak cocok untuk verifikasi. Satu peserta dihitung sekali per versi. Simpan koreksi sebagai pelengkap.
2. Saat respons cocok masuk, hentikan pengingat rutin. Tinjau bukti dan hasil tugas. Minta pelengkapan secara terpisah jika hanya ada centang, jawaban umum atau langkah yang dilewatkan tanpa alasan.
3. Terima laporan lengkap atau kegagalan yang dapat ditelusuri walau berhenti saat instalasi. Catat terpisah tahap terjauh yang tercapai agar kegagalan instalasi tidak dihitung sebagai keberhasilan memainkan plugin. Tolak laporan palsu yang telah dikonfirmasi.
4. Setelah tujuh hari, hitung peserta dengan laporan valid dibagi peserta yang memperoleh akses dan undangan. Target awal 4 dari 5. Bila banyak yang terhambat sebelum menghasilkan suara, selesaikan hambatan itu sebelum memperluas ke 20 orang meskipun target laporan tercapai.

## Simulasi unduhan privat

1. Pertahankan bucket privat khusus ZIP simulasi untuk binding ZIPS. Siapkan bucket privat pan-gamelan-izin-uji untuk binding GRANTS. Nonaktifkan akses publik keduanya. Worker memerlukan Cloudflare Access dengan OTP, DOWNLOAD_HOST (nama host saja, huruf kecil, tanpa protokol atau path), AUD aplikasi serta TESTER. Hanya GRANTS yang memuat akses-5c.json untuk kode baru.
2. Batasi token Object Read & Write ke pan-gamelan-izin-uji saja. Isi R2_ACCOUNT_ID dengan ID akun Cloudflare (32 karakter heksadesimal). Simpan Access Key ID dan Secret Access Key di R2_ID dan R2_SECRET pada Script Properties. Setelah perpindahan yang disetujui, cabut token lama yang dapat menulis ZIP. Pastikan token baru tidak mendapat akses ke bucket ZIP.
3. Periksa checksum SHA-256 bawaan R2 pada kedua objek terhadap scripts/unduh-uji.mjs. Bila tidak tersedia, unggah salinan terverifikasi dengan checksum SHA-256 saat PUT setelah mendapat izin. Ukuran atau checksum yang tidak sesuai memicu HTTP 503. Metadata kustom tidak digunakan.
4. Saat pembaruan disetujui, pasang Worker dan Apps Script bersama. Biarkan SIMULASI = true tanpa pemicu pengingatSaron. Kosongkan PESERTA_5D. Jalankan sinkron5C lalu periksa bahwa GRANTS berisi {} dan unduhan ditolak. Pertahankan satu pemicu sinkron5C tiap lima menit. Cek satu eksekusi terjadwal dan uji unduhan serta pencabutan terbatas sebelum akses peserta dibuka. Bila gagal, pertahankan Allow tertutup.

**Untuk membuka simulasi setelah disetujui**

1. Pilih maksimal lima email terverifikasi. Ganti nilai `TESTER` di Worker dengan daftar itu, dipisahkan koma. Jangan ikutkan akun internal lama kecuali memang dipilih. Pasang kebijakan Allow Cloudflare Access khusus alamat tersebut dengan OTP. Hindari aturan domain atau Everyone.
2. Di Setelan Project Apps Script, tambahkan `PESERTA_5D` berisi daftar yang sama. Pertahankan `R2_ID` dan `R2_SECRET`. Daftar tidak valid, duplikat atau melebihi lima menutup semua izin saat sinkronisasi.
3. Setelah siap memulai, isi Testers per pendaftaran. Gunakan R = `UJI-5C`, M = waktu undangan simulasi WIB, lalu K = `Dipilih`. Biarkan L kosong untuk aktivasi pertama. Jangan mengosongkan L untuk memperbarui izin. Dua baris Dipilih untuk email yang sama memblokir akun itu.
4. Periksa Eksekusi di Apps Script. Cari `sinkron5C` berbasis waktu dengan status Selesai dan jumlah akun aktif sesuai daftar. Periksa L dan N. Tenggat tujuh hari dihitung dari waktu lebih akhir antara L dan M. Worker hanya menyajikan dua ZIP simulasi setelah identitas OTP, daftar Worker dan izin R2 cocok.
5. Ubah K ke `Mundur` untuk mencabut izin per orang. Laporan Valid versi 0.1.0 sejak M juga menutup izin saat sinkronisasi berikutnya. Untuk penutupan segera, lepaskan izin Access, cabut sesi dan jalankan sinkronisasi setelah memperbarui Sheets. Tanpa pembaruan, Worker menolak permintaan baru paling lambat sepuluh menit setelah sinkronisasi terakhir atau saat tenggat jika lebih awal.

**Menghentikan simulasi**

Lepas Allow, cabut sesi, hapus `PESERTA_5D`, jalankan `sinkron5C` dan pastikan log menyatakan akses ditutup. Hapus pemicu, cabut token dari R2, lalu hapus kedua kunci dari Script Properties. Jika sinkronisasi gagal, pertahankan pemblokiran di Access.
