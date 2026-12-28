# Closed beta Saron Barung VST3 0.1.0 untuk Windows x64

## Status distribusi

Distribusi Drive dihentikan. RC04-R1 CLOSED BETA disiapkan secara privat. Paket INTERNAL lama tidak digunakan untuk peserta. Jika isi paket atau README berubah, buat kandidat berbeda, ulangi pemeriksaan keamanan dan perbarui nama, ukuran, SHA-256 serta tes Worker. Simpan data peserta dan tautan privat di luar situs.

### Pendaftaran RC04-R1

- GitHub Pages memakai akar branch `gh-pages` yang hanya berisi keluaran `node scripts/siapkan-web.mjs`. Jangan menerbitkan akar branch sumber.
- Hanya tampilan responden pendaftaran boleh dibuka dengan tautan dan email Google terverifikasi. Pastikan Google Forms menutup pendaftaran pada 11 Januari 2027 pukul 23.59 WIB. Situs juga menonaktifkan tautan pada batas tersebut menurut jam perangkat, termasuk saat tab lama kembali aktif atau tautan diklik. Editor dan Sheets tetap privat.
- Tandai data uji dengan `SIMULASI` di Testers kolom R dan Reports kolom Q. Dashboard mengecualikan pendaftar simulasi. Statistik peserta aktif mensyaratkan seleksi `Dipilih`, penanda `RILIS` dan tenggat. Status laporan memperhitungkan email, versi dan waktu sejak undangan.
- Selama seleksi, biarkan formulir laporan dibatasi dan tidak menerima respons. Jangan membuka unduhan, mengirim undangan atau mengaktifkan pengiriman pengingat sebelum disetujui.

### Persiapan setelah paket rilis disetujui

Pilih lima peserta awal. Prioritaskan instalasi pertama di komputer lain dan DAW selain Fender Studio Pro 8. Bila ada peserta dengan RAM 4 GB atau prosesor i3, catat spesifikasi dan hasilnya secara sukarela. Persyaratan minimum belum terkonfirmasi.

Catat waktu mulai setelah akses diberikan dan undangan berhasil dikirim. Jika salah satunya gagal, perbaiki dahulu. Cantumkan tenggat tujuh hari kemudian pada jam yang sama dalam WIB. Jika akses ternyata bermasalah, perbaiki dan kirim tenggat baru. Akses tidak membuktikan unduhan atau instalasi.

## Pengingat H+3 dan H+6 untuk pengelola

Skrip terikat ke spreadsheet beta melalui **Ekstensi → Apps Script**. Salinan lokal ada di `scripts/saron-beta.gs`. Perubahan lokal tidak otomatis memperbarui proyek Google. Jangan menaruh tautan editor atau data peserta di website.

1. Pastikan hanya pengelola yang dapat mengedit spreadsheet. Di Testers, pilih **Dipilih** di K untuk satu baris per email. Kolom R (Catatan) harus berisi RILIS khusus untuk peserta rilis yang sudah disetujui. Nilai kosong, penanda uji dan kelompok lain tidak menerima pengingat. Gunakan baris baru per periode dan nonaktifkan baris lama. Isi M ketika undangan berhasil dikirim. Biarkan L kosong saat aktivasi pertama. Skrip mengisinya setelah izin berhasil ditulis. Jangan isi waktu sebagai teks. N menghitung waktu yang lebih akhir ditambah tujuh hari. Skrip menghitungnya dari L dan M dengan aturan yang sama.
2. Biarkan `SIMULASI = true`. Pilih fungsi `pengingatSaron` dan **Jalankan**. Tinjau izin Google dengan akun pengelola. Periksa log untuk nomor baris, tahap dan tenggat. Simulasi tidak mengirim email atau mengisi P–Q. Uji lokal dengan `node --test tests/saron-beta.test.mjs`.
3. **Hanya setelah pengiriman disetujui**, pastikan formulir laporan menerima respons dari peserta dan lakukan uji terbatas dengan akun sendiri. Ubah `SIMULASI` menjadi `false` di editor Google lalu simpan. Di **Pemicu → Tambahkan pemicu**, pilih `pengingatSaron`, sumber berdasarkan waktu, timer per jam, setiap jam. Gunakan satu pemicu milik pengelola. Tidak perlu menerapkan aplikasi web.
4. Skrip memeriksa H+3 mulai 72 jam hingga sebelum 144 jam dan H+6 mulai 144 jam hingga sebelum 168 jam. Pengiriman terjadi saat pemeriksaan berikutnya. P dan Q menyimpan waktu pengiriman masing-masing. Jangan mengirim pengingat manual bersamaan. Untuk berhenti, kembalikan mode simulasi dan hapus pemicu. Tandai **Mundur** di K bila peserta mundur.

Pengingat dan akses memerlukan email yang tercantum di `PESERTA_RC04_R1` dalam Script Properties. Waktu undangan dan akses harus berada di antara cap pendaftaran A dan waktu pemeriksaan. Pengingat memerlukan keduanya. Daftar kosong menonaktifkan pengingat dan akses.

Skrip mengabaikan laporan dengan penanda `SIMULASI` di Reports Q untuk pengingat dan akses. Laporan biasa boleh memiliki Q kosong. Laporan dengan cap waktu valid di A sejak undangan M, email Google terverifikasi yang sama di B dan versi 0.1.0 di C menghentikan pengingat berikutnya, termasuk bila belum divalidasi. Versi boleh diawali v dan diakhiri Beta. Pertahankan pengumpulan email terverifikasi di kedua formulir.

Sebelum mencatat pengiriman, skrip memeriksa ulang daftar email, baris peserta, kedua kolom pengingat P dan Q serta laporan. Penanda `PERIKSA` pada H+3 juga menahan H+6. Google Forms dan suntingan manual tetap dapat masuk setelah pemeriksaan terakhir sehingga satu pengingat masih mungkin terkirim.

Jika dua baris **Dipilih** memakai email yang sama, periksa keduanya dan pertahankan satu baris aktif. Jika kuota habis, pemeriksaan berikutnya mencoba lagi selama masih dalam jendela pengiriman. Jika P atau Q menampilkan **PERIKSA**, cek log eksekusi dan riwayat pengiriman. Bila sudah terkirim, isi tanggal dan jam sebenarnya. Kosongkan penanda hanya bila yakin email belum terkirim dan masih perlu dicoba ulang. Jika ragu, biarkan penanda untuk mencegah duplikasi. Waktu kirim tidak membuktikan email diterima atau dibaca.

## Panduan peserta

Masuk dengan OTP yang dikirim ke email undangan. Gunakan akun Google yang sama untuk melapor. Jangan bagikan OTP atau ZIP. Jika akses ditolak atau versi lain sudah terpasang, hubungi pengelola.

1. Periksa nama, versi, ukuran dan SHA-256 terhadap acuan tim. Bila acuan hilang, hasil berbeda atau muncul peringatan keamanan, hentikan dan laporkan.
2. Khusus paket rilis yang telah disetujui, tutup DAW dan ikuti README paket yang telah disetujui. Nama pemasang Windows pada RC04-R1 adalah `Install PAN GAMELAN JAWA.bat`. Catat peringatan dan kesalahan. Gunakan proyek kosong dan volume rendah.
3. Buka DAW, pindai ulang VST3 dan cari **PAN GAMELAN JAWA**. Tambahkan sebagai instrumen di trek baru.
4. Mainkan beberapa nada MIDI pada rentang bilah. Pastikan suara keluar. Dalam mode Keyswitch, nomor MIDI 60 dan 61 mengatur artikulasi Bekem/Normal. Penamaan oktaf dapat berbeda antar-DAW.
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

## Unduhan privat RC04-R1

- ZIP acuan `PAN-Saron-Barung-0.1.0-Win64-RC04-R1-CLOSED-BETA.zip` berukuran 146959147 byte. SHA-256 `d72da1987e42bf1acea65c76b837dbf548424bb9aa28cd9592c08729bd092178`.
- Hubungkan `RELEASES` ke bucket privat `pan-gamelan-rilis-beta`. Objek di akar bucket hanya untuk persiapan. Untuk membuat salinan di `verified/`, gunakan stream objek asli melalui R2 PUT dengan SHA-256 acuan dan syarat objek tujuan belum ada. Periksa ukuran dan checksum SHA-256 dari R2. Worker hanya membaca salinan di `verified/` dan menolak bila ukuran atau checksum tidak cocok atau checksum tidak tersedia.
- Pertahankan `ZIPS` untuk bucket privat lama `pan-gamelan-uji-5a`. Skrip hanya menulis `akses-rc04-r1.json` di sana. Pertahankan `R2_ACCOUNT_ID`, `R2_ID` dan `R2_SECRET` di Script Properties. Token harus dibatasi ke bucket lama. Jangan beri Apps Script izin ke bucket rilis.
- Lindungi seluruh host dengan Cloudflare Access dan OTP. Worker memerlukan `DOWNLOAD_HOST` berupa nama host tanpa protokol atau path dan `AUD` dari aplikasi Access. Jangan aktifkan r2.dev, domain publik bucket atau tautan langsung ke objek.
- Selama persiapan, biarkan `PESERTA_RC04_R1` tidak diisi di kedua layanan. Pertahankan satu pemicu `sinkron5C` tiap lima menit, `SIMULASI = true` dan tanpa pemicu pengingat. Periksa log akses ditutup, objek izin `{}` dan pengalihan ke Access untuk halaman maupun ZIP. Daftar serta izin simulasi lama tidak berlaku.

### Hanya setelah rilis dan undangan disetujui

1. Periksa README, paket, formulir, privasi dan kontak pengelola. Uji unduhan dan pencabutan dengan akun internal yang diizinkan terlebih dahulu. Cocokkan SHA-256 hasil unduhan dengan acuan.
2. Batasi kebijakan Allow di Access ke email yang disetujui. Isi `PESERTA_RC04_R1` dengan daftar yang sama di Worker dan Script Properties, maksimal lima email unik dipisahkan koma. Hindari izin seluruh domain.
3. Di Testers gunakan R = `RILIS`, M = waktu undangan WIB, lalu K = `Dipilih`. Pastikan L terisi otomatis dan N sesuai tenggat. Jangan kosongkan L untuk memperpanjang akses. Dua baris Dipilih untuk email yang sama memblokir akun tersebut.
4. Periksa jumlah akses pada eksekusi terjadwal. Laporan yang cocok, bukan simulasi dan ditandai `Valid` di Reports kolom O menutup izin pada sinkronisasi berikutnya. Bila sinkronisasi terhenti, izin terakhir kedaluwarsa dalam maksimal sepuluh menit. Pengingat mengikuti aturan terpisah di atas.

### Menutup akses

Hapus email dari kebijakan Allow serta kedua daftar peserta, cabut sesi Access, tandai K sesuai status dan jalankan `sinkron5C`. Untuk penghentian total, pastikan objek izin kembali `{}` dan log menyatakan akses ditutup. Jika terjadi gangguan, pertahankan pemblokiran di Access selama pemulihan. Pencabutan menghentikan permintaan baru. Salinan yang sudah diunduh tetap berada di komputer peserta.
