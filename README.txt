================================================================================
🎵 PAN GAMELAN — WEBSITE RESMI
================================================================================
Tagline : Rooted in Tradition, Powered by Tech
Palet   : Deep Navy (#000B4F), Gamelan Gold (#EFBD1E), Warm Cream (#F6F1E6)
Font    : Bricolage Grotesque (Display, Heading & UI) + Lora (Body & Narasi Editorial)
Toko    : https://pan-gamelan.myr.id/
Engine  : 100% Gratis Server (HTML5/CSS3/Vanilla JS + Native Audio API)

--------------------------------------------------------------------------------
📁 STRUKTUR FOLDER
--------------------------------------------------------------------------------
index.html, images/, audio/       Halaman utama dan asetnya
studio.html, studio/, audio/studio/   Studio serta katalog instrumen
studio-server.mjs                 Server lokal untuk Studio
scripts/, tests/, docs/           Alat pengelola, pengujian dan panduan beta

MENJALANKAN DAN MENGUJI DI LAPTOP

Buka index.html untuk pratinjau beranda. Gunakan Node.js 24 untuk Studio.
Jalankan node studio-server.mjs lalu buka http://127.0.0.1:8080/studio.html.
Server hanya melayani Studio. Tautan beranda mengarah ke situs resmi.
Untuk uji dengan perangkat lain di jaringan tepercaya, jalankan
node studio-server.mjs --lan. Ini membuka semua antarmuka IPv4.
Batasi firewall ke jaringan lokal, jangan teruskan port ke internet.
Server membatasi 8 room dengan maksimal 12 tamu per room.
Jalankan node --test tests/*.test.mjs dari folder proyek untuk semua tes.
Tes integrasi Google dan Cloudflare memakai simulasi lokal.

--------------------------------------------------------------------------------
🔗 PENGATURAN LINK CHECKOUT & WHATSAPP
--------------------------------------------------------------------------------
Semua tombol pembelian sudah otomatis terhubung ke toko Anda:
`https://pan-gamelan.myr.id/`

Jika kelak ingin mengarahkan tombol produk tertentu langsung ke link spesifik 
per produk (misal: https://pan-gamelan.myr.id/pl/nama-produk), Anda cukup 
mengedit atribut `href` dan `data-link` pada kartu produk di `index.html`.

Mengganti Nomor WhatsApp Konsultasi Jasa:
Cari teks: `phone=6281225966778`
Ganti nomor `6281225966778` dengan nomor WhatsApp bisnis Anda di setiap
tautan dan kode JavaScript yang ditemukan dalam `index.html`.

--------------------------------------------------------------------------------
PERSIAPAN BERKAS SITUS

1. Jalankan node scripts/siapkan-web.mjs. Perintah hanya membuat folder
   dist/web-<waktu> baru. Periksa hasilnya sebelum menerbitkan.
2. Gunakan HANYA isi folder hasil itu sebagai artefak GitHub Pages atau
   direktori keluaran hosting statis. Hindari publikasi dari root branch.
   Jangan unggah direktori proyek, arsip, undangan atau kredensial.
3. Saat publikasi disetujui, pastikan sumber Pages mengarah ke artefak
   terpilih dan berkas internal lama tidak lagi tersedia. Repositori publik
   tetap dapat dibaca terpisah dari situs. Simpan data privat di luar Git.
4. Server lokal tidak disertakan. Multiplayer di hosting statis memakai
   PeerJS dan memerlukan internet. Pengaturan beta ada di docs/closed-beta.md.

GitHub Actions menjalankan seluruh tes dan memeriksa pembuatan folder publik
tanpa mengunggah hasilnya.
================================================================================
