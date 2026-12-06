# Product Requirements Document (PRD)

## Remi Nusantara: 3 Dasar & 4 Dasar (Mobile-First Online Mabar)

* **Versi Dokumen:** 1.1 (Revisi Aturan As Ganda `A-2-3` & `J-Q-K-A`)

* **Target Platform Utama:** Smartphone (Android & iOS via Mobile Web/PWA, siap dikemas ke APK lewat Capacitor)

* **Orientasi Layar Utama:** Landscape (Horizontal Fullscreen, Zero-Scroll)

* **Mode Permainan:** Online Mabar (Private Room via Kode Room & Link WhatsApp), Quick Match Publik, dan Latihan Offline vs Bot AI

* **Model Permainan:** 100% Hiburan Gratis (*Free-to-Play*, Koin Virtual/Liga, Non-Judi)

## 1. Visi Produk & Evaluasi Prototipe Sebelumnya

### 1.1 Tujuan Utama

Membangun game kartu **Remi 3 Dasar & 4 Dasar (Jalur KQJ–AS tanpa 10)** yang **enak, cepat, dan nyaman dimainkan di layar HP**, serta dapat dimainkan **mabar online jarak jauh** lintas perangkat (HP berbeda, jaringan WiFi/4G/5G berbeda) menggunakan **Kode Room** dan tautan undangan instan.

### 1.2 Masalah pada Prototipe Awal yang Wajib Diperbaiki

1. **Terasa seperti Web Laptop, Bukan Game HP:** Tata letak vertikal memakan tempat, tombol terlalu kecil untuk jempol, dan layar masih terasa seperti halaman web daripada meja game layar penuh.

2. **Alur Ambil Kartu Buangan Masih 2 Langkah:** Saat mengambil kartu dari Tumpukan Buangan, kartu langsung dilempar ke ujung kanan grup terakhir, sehingga pemain harus menggesernya lagi secara manual.

3. **Visual Kartu Terlihat Datar/Jelek:** Kartu hanya berupa kotak CSS dengan teks huruf/simbol biasa, kurang berkelas, tidak ada ilustrasi gambar J/Q/K/As, dan kurang nyaman dilihat berlama-lama.

4. **Belum Online Multiplayer:** Masih lokal 1 perangkat melawan Bot AI.

## 2. Benchmark Game Ramai (Resep Sukses yang Diadopsi)

Game kartu mobile yang sangat ramai seperti **Remi ZingPlay**, **Junglee Rummy**, **Higgs Remi/Domino**, dan **Ludo King** berhasil mengumpulkan dan mempertahankan pemain bukan hanya karena aturannya, tetapi karena **kenyamanan di jari** dan **kemudahan mengajak teman**. Berikut fitur kunci mereka yang **wajib diadopsi** ke dalam game ini:

| Elemen Sukses | Bagaimana Game Ramai Melakukannya | Implementasi Wajib di Game Ini | 
| ----- | ----- | ----- | 
| **Layar Landscape Penuh (Zero-Scroll)** | *Junglee Rummy & Remi ZingPlay* mengunci layar mendatar agar 13–14 kartu terbentang lebar dalam 1 baris tanpa pernah scroll halaman. | Kunci/arahkan ke **Landscape Fullscreen (`100dvw x 100dvh`)** dengan dukungan `safe-area-inset` untuk poni/kamera HP. | 
| **Interaksi 1 Gerakan (Direct Drag)** | Pemain bisa langsung **menarik kartu buangan/dek ke sela grup tujuan**, atau **geser ke atas (*flick*)** untuk buang kartu. | **Direct Drag-to-Group Draw** (tarik kartu buangan langsung masuk ke celah grup yang dipilih) + *Drag/Swipe* buang kartu. | 
| **Kartu Jumbo & Opsional 4 Warna** | Angka pojok kartu dibuat besar (*Jumbo Index*) agar tetap terbaca jelas saat 14 kartu ditumpuk miring di layar HP 6 inci. | Gunakan aset kartu SVG berilustrasi klasik/premium + **Jumbo Index** + toggle **Dek 4 Warna** (♠ Hitam, ♥ Merah, ♦ Biru, ♣ Hijau). | 
| **Mabar Tanpa Ribet (Zero-Friction)** | *Ludo King & ZingPlay* langsung mengizinkan main sebagai *Guest* (tanpa daftar email/password) + undang teman lewat WhatsApp 1 klik. | Login otomatis *Guest* (isi Nama + Avatar) + tombol **"Undang via WhatsApp"** berisi link langsung ke room (`?room=KODE`). | 
| **Tidak Pernah Nunggu Kosong** | Game baru sering sepi jika matchmaking lama. Game ramai memakai *Smart Bot Backfill* dan fitur tambah Bot di room privat. | Jika Quick Match > 8 detik belum penuh, isi kursi kosong dengan Bot AI cerdas; Host Private Room juga bisa klik "+ Tambah Bot". | 
| **Game Feel ("Juice") & Sosial** | Suara gesekan kartu asli, animasi kartu terbang dari lawan, getaran halus (*haptic*), timer giliran, serta emote/chat cepat. | Animasi *spring physics* 60fps, efek suara kartu realistis, *haptic vibration*, timer 25 detik, Quick Chat khas tongkrongan & stiker animasi. | 

## 3. Aturan Inti & Mesin Validasi (Single Source of Truth)

Logika ini **wajib dijalankan di sisi Server (Authoritative)** untuk mode online dan di **Shared Module** (`shared/validator.ts`) agar client & server menggunakan aturan yang 100% identik.

### 3.1 Setup Dek & Pembagian Kartu

* **2 Pemain:** 1 Dek standar (**52 kartu**, atau **54 kartu** jika opsi *2 Joker Badut* diaktifkan oleh Host).

* **3–4 Pemain:** 2 Dek standar (**104 kartu**, atau **108 kartu** jika opsi *Joker* aktif).

* **Pembagian Awal (13 & 14 Kartu):**

  * Pemain yang mendapat giliran pertama dibagikan **14 kartu** dan langsung berada di fase **Buang** (membuang 1 kartu untuk membuka permainan tanpa mengambil dari dek).

  * Pemain lainnya masing-masing mendapat **13 kartu**.

  * Di ronde berikutnya, giliran penerima 14 kartu berputar searah jarum jam.

### 3.2 Pemisahan Jalur Kartu & As Ganda (KETAT)

Semua deretan berurutan (*sequence*) wajib berada pada **satu jalur yang sama**, di mana kartu **As (`A`)** dapat dipakai di ujung bawah sebagai angka **1** maupun di ujung atas setelah **K**:

* **Jalur Angka (Low Track):** `A(1) - 2 - 3 - 4 - 5 - 6 - 7 - 8 - 9 - 10`
  * Contoh sah: `A♥ 2♥ 3♥`, `A♥ 2♥ 3♥ 4♥`, `6♠ 7♠ 8♠ 9♠`, `7♦ 8♦ 9♦ 10♦`.

* **Jalur Gambar (High Track):** `J(11) - Q(12) - K(13) - A(14)`
  * Contoh sah: `J♠ Q♠ K♠`, `Q♦ K♦ A♦`, `J♠ Q♠ K♠ A♠`.

* **Urutan Dilarang Keras (Wajib Ditolak):**
  * Lintas batas `10` ke `J`: `10-J-Q`, `10-J-Q-K`, `9-10-J`, dan seluruh kombinasi yang menyeberangi batas antara `10` dan `J`.
  * Urutan melingkar (*wrap-around*): `K-A-2`, `Q-K-A-2`, `K-A-2-3`.

### 3.3 Syarat Menang (Formasi 13 Kartu + 1 Kartu Penutup)

Total 14 kartu di tangan saat fase buang: **13 kartu** wajib tersusun menjadi **`1 Grup 4 Dasar + 3 Grup 3 Dasar`**, lalu **kartu ke-14** diletakkan ke **Slot Tutup / Menang**.

1. **1 Grup 4 Dasar — WAJIB MURNI:**

   * Tepat 4 kartu, simbol sama, berurutan dalam 1 jalur, **tanpa Joker**.

   * Contoh sah: `A♥ 2♥ 3♥ 4♥`, `2♣ 3♣ 4♣ 5♣`, `6♠ 7♠ 8♠ 9♠`, `7♥ 8♥ 9♥ 10♥`, `J♠ Q♠ K♠ A♠`.

2. **Minimal 1 Grup 3 Dasar — WAJIB MURNI:**

   * Tepat 3 kartu, simbol sama, berurutan dalam 1 jalur, **tanpa Joker**.

   * Contoh sah: `A♥ 2♥ 3♥`, `5♣ 6♣ 7♣`, `6♦ 7♦ 8♦`, `J♣ Q♣ K♣`, `Q♥ K♥ A♥`.

   * *Aturan Kunci:* Jika 4 Dasar sudah murni tetapi **tidak ada satu pun** 3 Dasar yang murni, pemain **TIDAK BISA MENANG**.

3. **2 Grup 3 Dasar Sisanya — Boleh Murni atau Tidak Murni:**

   * Sesuai pengaturan Room yang dipilih Host:

     * **Set / Tris (Default ON):** 3 kartu angka sama dengan simbol berbeda (misal `J♥ J♣ J♦`, `K♠ K♥ K♦`, `4♠ 4♣ 4♦`, `7♠ 7♥ 7♦`). Pada mode 2 dek, simbol dalam 1 Set tetap tidak boleh kembar.

     * **Urutan Beda Simbol (Default ON):** 3 kartu berurutan dalam 1 jalur walau simbol berbeda (misal `4♠ 5♥ 6♦` atau `J♠ Q♥ K♦`).

     * **Kartu Joker Badut (Default OFF):** Jika aktif, dapat menambal celah di grup 3 Dasar Tidak Murni (tetap dilarang di 4 Dasar Murni dan dilarang melintasi batas `10` ke `J`).

### 3.4 Alur Giliran & Aturan Tambahan

* **Fase Ambil (*Draw*):** Ambil 1 kartu dari **Dek Sisa (tertutup)** ATAU kartu paling atas **Tumpukan Buangan (terbuka)**.

* **Anti-Stall:** Kartu yang baru saja diambil dari Tumpukan Buangan **tidak boleh langsung dibuang balik** pada giliran yang sama.

* **Dek Sisa Habis:** Semua kartu di Tumpukan Buangan (kecuali 1 kartu paling atas) otomatis dikocok ulang menjadi Dek Sisa baru disertai animasi kocok & notifikasi meja.

* **Skor Kartu Mati (*Deadwood*):**

  * Pemenang: **0 poin mati** (+1 Kemenangan Ronde & hadiah koin pot).

  * Pemain kalah: Jika sudah punya minimal 1 grup Murni, hanya kartu di luar grup valid yang dihitung. Jika belum punya grup Murni sama sekali, seluruh 13 kartu dihitung (batas maksimal **80 poin**).

  * Bobot nilai: `2–10` = sesuai angka, `J/Q/K/A` = **10 poin**, `Joker` = **0 poin**.

## 4. Desain UX Mobile-First & Interaksi Kartu (Kunci "Enak Dimainkan")

### 4.1 Tata Letak Layar Landscape HP (100% Tanpa Scroll)

```
+-----------------------------------------------------------------------+
| [Avatar Lawan Atas / Lawan 2]   [Info Room & Kode]  [Chat] [⚙] [?]    |
|                                                                       |
| [Lawan Kiri]      [DEK SISA]   [BUANGAN]   [🏆 TUTUP]    [Lawan Kanan]|
| (Jika 3-4 Org)      (Tarik/Tap) (Tarik/Tap)  (Drop Zone)  (Jika 4 Org)|
|                                                                       |
|  [✓ 4 Murni] [✓ 3 Murni] [✓ Total 3]   [Sort] [Buang] [🏆 Tutup]      |
|  +-----------+  +---------+  +---------+  +---------+   [+ Grup Baru] |
|  | ♠J ♠Q ♠K ♠A| | ♥A ♥2 ♥3| | ♥J ♣J ♦J| | ♣5 ♣6 ♣7 |                  |
|  +-----------+  +---------+  +---------+  +---------+                 |
+-----------------------------------------------------------------------+
```

* **Overlay Rotasi HP:** Jika dibuka dalam posisi *Portrait* (berdiri), tampilkan layar overlay animasi ringan *"Putar HP ke posisi mendatar (Landscape) untuk pengalaman terbaik"* (dengan tombol opsional *"Masuk Layar Penuh"* yang memicu Fullscreen API + `screen.orientation.lock('landscape')`).

* **Area Jempol Bawah (Thumb Zone):** 45–50% tinggi layar bagian bawah didedikasikan untuk **Tangan Pemain** agar kartu besar, mudah diseret jempol, dan label status grup (`✓ 4 MURNI`, `✓ 3 MURNI`, `★ SET`, `✕`) langsung terlihat tanpa menghalangi angka kartu.

### 4.2 Fitur Kunci: Tarik Kartu Buangan Langsung Masuk ke Grup Pilihan (*Direct Drag-to-Group Draw*)

**Spesifikasi Interaksi (Wajib Diimplementasikan dengan Pointer Events):**

1. Saat giliran pemain berada di fase **Ambil (*Draw*)**, kartu teratas di **Tumpukan Buangan** (dan **Dek Sisa**) mendukung **dua mode interaksi**:

   * **Mode 1 — Tarik Langsung ke Grup (*Drag-to-Insert*, Utama):**

     * Pemain menyentuh & menahan kartu teratas di Tumpukan Buangan lalu langsung **menyeretnya ke bawah** menuju deretan kartu di tangan.

     * Kartu melayang mengikuti jari dengan bayangan halus (*floating card*).

     * Saat jari melewati grup-grup di tangan, grup target menyala emas dan kartu-kartu di dalamnya **otomatis bergeser menyibak (*spring gap animation*)** menampilkan garis/ruang kosong persis di titik jatuh!

     * Saat jari dilepas di celah grup pilihan (atau di zona `+ Grup Baru`), sistem langsung mengeksekusi aksi `DRAW_DISCARD` ke server sekaligus menempatkan kartu tersebut **tepat di grup dan posisi indeks yang dipilih pemain** dalam 1 gerakan mulus!

     * *(Untuk Dek Sisa tertutup: pemain juga boleh menyeret punggung kartu dari Dek ke posisi grup yang diinginkan; begitu dilepas, kartu langsung membalik terbuka di posisi tersebut!)*

   * **Mode 2 — Tap Cepat (*Quick Tap*, Fallback):**

     * Jika pemain hanya mengetuk (< 6px gerak) Tumpukan Buangan atau Dek Sisa, kartu langsung terbang ke tangan (masuk ke grup yang paling cocok secara otomatis atau ujung kanan, dengan kilau penanda kartu baru).

2. **Interaksi Pembuangan Kartu yang Sama Enaknya:**

   * **Drag to Discard:** Seret kartu dari tangan langsung ke Tumpukan Buangan (atau ke Slot 🏆 Tutup jika sudah valid menang).

   * **Flick/Swipe Up:** Menggeser cepat (*swipe* ke atas melewati batas area tangan saat fase buang) otomatis melempar kartu ke Tumpukan Buangan.

   * **Tap + Tombol Buang:** Tetap tersedia sebagai alternatif aman.

3. **Strict Single Selection (Anti Bug Pegang 2 Kartu):**

   * Hanya boleh ada **maksimal 1 kartu terpilih** (`selectedCardId: string | null`).

   * Mengetuk Kartu B saat Kartu A sedang dipegang **wajib langsung menurunkan Kartu A** dan memindahkan status pegang ke Kartu B.

   * Memulai *drag* pada kartu mana pun otomatis melepas `selectedCardId` sebelumnya.

4. **Pengaturan Kartu Manual Bebas (Kapan Saja):**

   * Pemain bebas menggeser posisi kartu antar-indeks dalam grup yang sama, antar-grup, atau ke `+ Grup Baru` **bahkan saat sedang menunggu giliran lawan** (*pre-arrange*), sehingga waktu tunggu terasa produktif dan permainan jauh lebih cepat.

### 4.3 Game Feel ("Juice"), Audio & Haptics

* **Animasi Kartu Terbang (60fps):** Gunakan `framer-motion` (*layoutId* / *spring*) agar setiap perpindahan kartu (bagi kartu awal, lawan ambil buangan, lawan buang kartu, geser dalam grup) bergerak mulus dan tidak langsung "teleport".

* **Efek Suara Realistis (MP3/OGG Ringan + Web Audio Fallback):**

  * *Card deal riffle* (kocok & bagi awal), *card slide* (geser posisi), *card snap* (taruh/buang ke meja), *chime* (ketika grup berubah jadi Murni), *warning tick* (5 detik terakhir timer giliran), dan *fanfare* kemenangan.

* **Haptic Feedback (HP Android/iOS):**

  * Getar mikro `10ms` saat kartu masuk slot, `20ms` saat buang kartu, dan pola `[20, 40, 30]` saat grup valid terbentuk atau menang.

## 5. Spesifikasi Visual & Aset Gambar Kartu Berkualitas Tinggi

### 5.1 Rekomendasi Sumber Aset Kartu Open-Source / Gratis Komersial (Terverifikasi)

1. **Rekomendasi Utama (Klasik Mewah — Ilustrasi Raja/Ratu Detail):**

   * **Repo:** `https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards`

   * **Lisensi:** **CC0 / Public Domain** (100% gratis untuk penggunaan komersial maupun non-komersial, tanpa atribusi wajib).

   * **Isi:** Lengkap 52 kartu standar (dengan ilustrasi *ornate court-style* untuk **J, Q, K** dan **As Sekop** dekoratif), 2 Joker (merah & hitam), serta 2 punggung kartu (merah & biru) dalam format **SVG & PNG**.

2. **Rekomendasi Pendamping Khusus Layar HP (Jumbo Index + 4 Warna):**

   * **Repo:** `https://github.com/saulspatz/SVGCards`

   * **Lisensi:** **Public Domain** (bebas pakai & modifikasi).

   * **Keunggulan Mobile:** Menyediakan deck **Jumbo Index** serta varian **2-Warna** dan **4-Warna** (`Vertical2`, `Vertical4`, `Accessible`).

3. **Alternatif Vektor Bersih & Ringan (Nama File Standar):**

   * **Repo:** `https://github.com/notpeter/Vector-Playing-Cards` (penamaan langsung siap pakai: `AS.svg`, `10H.svg`, `KD.svg`, rasio 1:1.452) atau paket NPM `svg-cards` (`https://github.com/htdebeer/SVG-cards`, lisensi LGPL-2.1).

### 5.2 Standar Rendering Kartu di Layar HP

* **Preload Aset di Loading Screen:** Semua 54 gambar kartu (ukuran SVG/WebP teroptimasi < 800KB total) wajib di-preload saat masuk lobi agar **0ms kedipan (flicker)** saat kartu dibuka di meja.

* **Kustomisasi Dek & Meja (Hadiah Progresi):**

  * **Gaya Kartu:** *Klasik Mewah (2 Warna)* vs *Pro Mobile (Jumbo 4 Warna: ♠ Hitam/Ungu, ♥ Merah, ♦ Biru, ♣ Hijau)*.

  * **Punggung Kartu:** Merah Emas Kasino, Batik Nusantara Biru, Hitam Royal.

  * **Tema Meja:** Hijau Zamrud Kasino, Kayu Warkop Hangat, Biru Malam VIP.

## 6. Fitur Multiplayer Online & Mabar Jarak Jauh

### 6.1 Mode Permainan di Lobi Utama

1. **Mabar Teman (Private Room — Kode Room):**

   * **Buat Room:** Host memilih jumlah pemain (`2`, `3`, atau `4`), aturan opsional (`Set/Tris`, `Urutan Beda Simbol`, `2 Joker`), dan durasi timer (`20s / 30s / Santai 45s`). Sistem menghasilkan **Kode Room 5 karakter mudah dibaca** (tanpa huruf membingungkan `0/O/1/I`, contoh: `RM7K4`).

   * **Undang 1 Klik ke WhatsApp:** Tombol besar hijau **"Bagikan ke WhatsApp"** mengirim pesan siap kirim:

     > *"Yuk mabar Remi 3 & 4 Dasar! Masuk ke ruanganku pakai kode **RM7K4** atau langsung klik link ini: https://reminusantara.app/?room=RM7K4"*

   * **Deep-Link Auto-Join:** Teman yang mengklik tautan langsung diarahkan ke layar lobi room `RM7K4` tanpa perlu mengetik kode manual.

   * **Tambah Bot di Private Room:** Jika Host baru bertiga dan ingin main 4 kursi (atau berdua ingin coba 3 orang), Host bisa menekan tombol `+ Isi Bot` di kursi kosong.

2. **Main Cepat (Quick Match Publik):**

   * Pilih mode `2 Pemain` atau `4 Pemain`.

   * Sistem mencarikan lawan online. Jika dalam **8 detik** kursi belum penuh, sistem otomatis mengisi kursi tersisa dengan Bot AI berprofil natural agar pemain langsung masuk permainan tanpa bosan menunggu.

3. **Latihan Offline (Vs Bot):**

   * Berjalan penuh di perangkat HP tanpa kuota internet, cocok untuk latihan atau saat sinyal hilang.

### 6.2 Ketahanan Koneksi HP (Kritis untuk Jaringan Seluler Indonesia)

* **Auto-Reconnect (Jendela 60 Detik):** Simpan `sessionToken` dan `roomCode` di `localStorage`. Jika sinyal 4G terputus/refresh, otomatis masuk kembali ke meja dengan kartu utuh.

* **Turn Timer + Auto-Assist (Anti AFK):** Hitung mundur 25 detik per giliran. Jika waktu habis, server otomatis ambil & buang kartu mati tertinggi; jika AFK 2 giliran berturut-turut, diambil alih **Mode Auto-Bot** sementara.

### 6.3 Interaksi Sosial & Retensi Pemain

* **Quick Chat Tongkrongan (1 Tap):** *"Cepet bang!"*, *"Wah kesamber!"*, *"Tungguin kartu nih!"*, *"Gaskeun!"*, *"Mantap!"*, *"Hoki banget!"*.

* **Emote Animasi di Avatar** & **Rematch 1 Klik** di akhir ronde.

* **Progresi & Papan Peringkat (Non-Judi):** Koin gratis harian, jenjang liga, dan statistik pribadi.

## 7. Arsitektur Teknis & Rekomendasi Tech Stack (Siap Bangun di Antigravity)

### 7.1 Tech Stack Rekomendasi

| Lapisan | Teknologi Rekomendasi | Alasan Pemilihan | 
| ----- | ----- | ----- | 
| **Frontend (Mobile Web & PWA)** | **Vite + React 19 + TypeScript + Tailwind CSS** | Cepat, modular, type-safe, mudah dibangun menjadi PWA dan dibungkus ke APK Android lewat **Capacitor**. | 
| **Animasi & Gesture** | **Framer Motion** + **Native Pointer Events** | Animasi kartu terbang 60fps & kontrol penuh *Direct Drag-to-Group Draw* tanpa lag di HP kelas menengah. | 
| **Backend Real-Time (Authoritative)** | **PartyKit** *(Rekomendasi #1)* **ATAU Node.js + Socket.io** | Setiap kode room menjadi 1 instance *stateful WebSocket* terisolasi, latensi rendah, dan anti-cheat penuh. | 
| **Database & Profil (Opsional Fase 3)** | **Supabase** (PostgreSQL + Anonymous Auth) | Menyimpan profil pemain, koin virtual, statistik win-rate, dan leaderboard. | 
| **Audio** | **Howler.js** (file `.mp3`/`.webm` ringan) | Penanganan audio lintas browser HP (Safari iOS & Chrome Android). | 

### 7.2 Keamanan Anti-Cheat (Authoritative Server State)

Server **TIDAK PERNAH** mengirimkan kartu milik pemain lain ke HP pemain.

```ts
interface ClientViewState {
  roomCode: string;
  status: 'lobby' | 'playing' | 'round_end';
  roundNumber: number;
  settings: {
    maxPlayers: 2 | 3 | 4;
    useJokers: boolean;
    allowSets: boolean;
    allowMixedSuitSeq: boolean;
    turnDurationSec: number;
  };
  turnPlayerId: string;
  phase: 'draw' | 'discard';
  turnEndsAt: number;
  deckCount: number;
  discardPile: Card[];
  myHand: Card[];
  players: Array<{
    id: string;
    name: string;
    avatarId: string;
    seatIndex: number;
    isHost: boolean;
    isBot: boolean;
    isConnected: boolean;
    cardCount: number;
    wins: number;
    totalDeadwood: number;
  }>;
  revealedHands?: Record<string, { groups: Card[][]; deadwood: number }>;
}
```

### 7.3 Protokol Event WebSocket (Client ↔ Server)

* **Client → Server:** `JOIN_ROOM`, `UPDATE_SETTINGS`, `ADD_BOT`, `REMOVE_BOT`, `START_GAME`, `DRAW_FROM_DECK`, `DRAW_FROM_DISCARD`, `DISCARD_CARD`, `DECLARE_WIN`, `SEND_EMOTE`, `SEND_QUICK_CHAT`, `REQUEST_REMATCH`.
* **Server → Client:** `STATE_SYNC`, `ACTION_ANIMATION`, `EMOTE_BROADCAST`, `ERROR_TOAST`.

### 7.4 Struktur Folder Proyek (Monorepo Ringkas untuk Antigravity)

```
remi-nusantara/
├── shared/
│   ├── types.ts              # Definisi Card, RoomSettings, ClientViewState, Events
│   ├── validator.ts          # Mesin validasi ketat (A-2..10 vs J-Q-K-A, 4+3+3+3)
│   └── botAI.ts              # Solver & AI Bot (dipakai di server maupun mode offline)
├── server/
│   ├── roomServer.ts         # PartyKit / Socket.io room manager, timer, reconnect, anti-cheat
│   └── matchmaking.ts        # Queue Quick Match + Smart Bot Backfill
├── client/
│   ├── public/
│   │   ├── manifest.json     # Konfigurasi PWA Landscape Fullscreen
│   │   ├── assets/cards/     # SVG/WebP kartu premium (CC0 Classic + Jumbo 4-Color)
│   │   └── sounds/           # SFX kartu (.mp3/.ogg)
│   └── src/
│       ├── components/
│       │   ├── GameTable.tsx         # Meja Landscape 100dvh Zero-Scroll
│       │   ├── HandArea.tsx          # Pointer Events Drag & Direct Drag-to-Group Draw
│       │   ├── PlayingCard.tsx       # Renderer gambar kartu SVG + Jumbo overlay
│       │   ├── LobbyScreen.tsx       # Home, Buat/Gabung Kode Room, Share WA
│       │   └── OrientationGuard.tsx  # Pengarah rotasi HP ke Landscape
│       ├── hooks/
│       │   ├── useMultiplayer.ts     # WebSocket + Auto-Reconnect + SessionToken
│       │   └── useCardDrag.ts        # State machine Tap vs Drag vs Flick-Up
│       └── store/
│           └── gameStore.ts          # Zustand store (termasuk layout grup lokal pemain)
└── capacitor.config.ts       # Siap build APK Android bila diperlukan
```

## 8. Roadmap Eksekusi Bertahap (Milestone untuk Antigravity)

* **Fase 1:** Upgrade Pengalaman HP, Visual Kartu SVG, & Mesin Validasi Lengkap (Offline Sempurna Dulu).
* **Fase 2:** Mabar Online Jarak Jauh (Kode Room, Authoritative Server, & Share WhatsApp).
* **Fase 3:** Stabilitas Koneksi (Timer, Auto-Reconnect, Auto-Bot), Quick Match & Fitur Sosial.
* **Fase 4:** PWA Installable, Build APK via Capacitor & Rilis.

## 9. Kriteria Penerimaan (Acceptance Criteria / Checklist QA)

* \[ \] **Visual Kartu:** Semua 52 kartu + 2 Joker tampil tajam menggunakan gambar vektor/ilustrasi berkualitas tinggi.
* \[ \] **Zero-Scroll Landscape:** Seluruh meja muat dalam 1 layar landscape tanpa scrollbar dan tanpa teks/tombol saling bertabrakan.
* \[ \] **Direct Drag-to-Group Draw:** Kartu buangan bisa ditarik langsung ke celah grup mana pun di tangan.
* \[ \] **Strict Single Selection:** Tidak mungkin memegang 2 kartu sekaligus.
* \[ \] **Validasi Ketat As Ganda & KQJ–AS:** `A-2-3`, `A-2-3-4`, `Q-K-A`, `J-Q-K-A` **SAH sebagai Murni**; `J-J-J`, `K-K-K`, `4-4-4` **SAH sebagai Set (Tidak Murni)**; sedangkan `10-J-Q-K`, `10-J-Q`, dan `K-A-2` **DITOLAK**; menang tetap wajib punya 4 Dasar Murni + minimal 1 grup 3 Dasar Murni.
* \[ \] **Mabar Lintas Jaringan & Tahan Putus Sinyal:** Lancar mabar WiFi vs 4G dengan Auto-Reconnect 60 detik.