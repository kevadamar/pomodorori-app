# Pulse Focus Studio

Pulse Focus Studio adalah aplikasi pomodoro modern dengan dua mode distribusi:

- web app / PWA untuk akses cepat di browser
- native desktop app via Tauri untuk pengalaman macOS yang lebih solid, terutama untuk notifikasi saat app berjalan di background

Aplikasi ini tetap memakai UI web yang sama, jadi satu codebase tetap bisa melayani browser, desktop, dan tetap membuka jalur ke iOS/Android pada tahap berikutnya.

## Fitur Utama

- Timer pomodoro dengan 3 mode: `Fokus`, `Rehat Singkat`, dan `Rehat Panjang`
- Progress ring dengan animasi halus
- Preset ritme kerja: `Classic Flow`, `Deep Work`, dan `Sprint`
- Statistik harian: jumlah sesi fokus, total menit fokus, streak, dan cycle penuh
- Target fokus harian yang bisa diatur
- Auto-start untuk break atau sesi fokus berikutnya
- Notifikasi browser saat sesi selesai
- Bunyi penanda selesai sesi
- Riwayat perilaku penggunaan tersimpan ke SQLite lokal saat berjalan di shell Tauri
- State timer tersimpan di browser, sehingga tetap aman saat refresh
- Siap di-install sebagai PWA
- Siap dijalankan sebagai native macOS app dengan Tauri
- Native notification scheduling saat berjalan di shell Tauri

## Tech Stack

- React 19
- TypeScript
- Vite
- Tauri v2
- SQLite lokal via `rusqlite` di backend Tauri
- CSS custom styling
- Service Worker manual untuk offline caching dasar
- Web App Manifest untuk instalasi PWA
- Tauri Notification Plugin untuk notifikasi native desktop

## Kebutuhan Minimum

- Node.js 20+ disarankan
- npm 10+ atau yang kompatibel
- Browser modern seperti Chrome, Edge, Safari, atau Firefox

## Instalasi Project

Clone atau buka project ini, lalu jalankan:

```bash
npm install
```

## Menjalankan Aplikasi

### Mode web / PWA

Untuk development:

```bash
npm run dev
```

Setelah itu buka URL yang ditampilkan Vite, biasanya:

```txt
http://localhost:5173
```

Untuk build production:

```bash
npm run build
```

Untuk preview hasil build:

```bash
npm run preview
```

Untuk pengecekan lint:

```bash
npm run lint
```

### Mode native desktop macOS dengan Tauri

Untuk menjalankan sebagai desktop app:

```bash
npm run tauri:dev
```

Untuk build installer / app bundle desktop:

```bash
npm run tauri:build
```

Untuk build debug desktop:

```bash
npm run tauri:build:debug
```

Catatan:

- mode ini adalah pilihan terbaik jika ingin notifikasi waktu habis lebih terlihat di macOS
- Tauri akan menjalankan frontend Vite yang sama, jadi tidak ada duplikasi UI
- notifikasi native hanya aktif saat app berjalan di shell Tauri, bukan di browser biasa

## Cara Menggunakan Aplikasi

### 1. Pilih mode timer

Di bagian atas panel timer tersedia 3 mode:

- `Fokus`: sesi kerja utama
- `Rehat Singkat`: jeda pendek setelah fokus
- `Rehat Panjang`: jeda lebih lama setelah beberapa sesi fokus

Klik tab mode yang diinginkan untuk mengganti sesi.

### 2. Mulai sesi

Gunakan tombol utama:

- `Mulai Fokus` untuk memulai sesi fokus
- `Mulai Rehat` untuk memulai sesi break
- `Jeda` untuk menghentikan sementara timer

Timer akan berjalan berdasarkan countdown dan progress ring akan ikut bergerak.

### 3. Reset atau lewati sesi

Tombol tambahan yang tersedia:

- `Reset`: mengembalikan timer ke durasi default mode aktif
- `Lewati`: langsung pindah ke sesi berikutnya

### 4. Tulis fokus utama sesi

Pada field `Fokus utama sesi ini`, pengguna bisa menuliskan intention atau target kerja singkat, misalnya:

```txt
Rapikan auth flow login
```

Catatan ini membantu menjaga konteks selama sesi fokus berjalan.

### 5. Gunakan preset cepat

Bagian `Quick presets` menyediakan ritme kerja siap pakai:

- `Classic Flow`: pola pomodoro standar
- `Deep Work`: cocok untuk blok kerja yang lebih panjang
- `Sprint`: cocok untuk pekerjaan singkat dan cepat

Klik salah satu preset untuk langsung memperbarui konfigurasi durasi.

### 6. Atur preferensi timer

Pada bagian `Tuning`, pengguna bisa mengatur:

- Durasi fokus
- Durasi rehat singkat
- Durasi rehat panjang
- Interval rehat panjang
- Target fokus harian
- Auto-start break
- Auto-start focus
- Nada selesai sesi

Semua pengaturan akan tersimpan otomatis di browser.

### 7. Aktifkan notifikasi

Klik tombol `Aktifkan Notifikasi` agar aplikasi dapat mengirim notifikasi ketika sesi selesai.

Catatan:

- Di browser, aplikasi memakai Notification API bawaan web
- Di Tauri, aplikasi memakai native notification plugin
- Jika izin ditolak, notifikasi tidak akan muncul
- Bunyi dan vibrasi hanya bekerja jika didukung browser/perangkat
- Di mode Tauri, sesi aktif juga dijadwalkan sebagai native notification, sehingga lebih andal saat window sedang background

### 8. Lihat statistik harian

Panel statistik menampilkan:

- Total sesi fokus selesai hari ini
- Total menit fokus
- Streak harian
- Jumlah cycle penuh
- Progress menuju target harian

Data ini membantu pengguna melihat konsistensi kerja dari hari ke hari.

## Instalasi Sebagai PWA

Aplikasi ini sudah memiliki:

- `manifest.webmanifest`
- `service worker`
- icon untuk homescreen

### Di desktop Chrome / Edge

1. Jalankan aplikasi
2. Buka aplikasi di browser
3. Klik tombol `Install App` jika muncul
4. Atau gunakan menu browser lalu pilih `Install`

### Di Android

1. Buka aplikasi di browser Chrome
2. Pilih menu browser
3. Tekan `Add to Home screen` atau `Install app`

### Di iPhone / iPad

1. Buka aplikasi di Safari
2. Tekan tombol `Share`
3. Pilih `Add to Home Screen`

Catatan penting:

- Instalasi PWA di iOS menggunakan Safari, bukan Chrome
- Fitur install prompt otomatis lebih konsisten di Chrome/Edge

## Menjalankan Sebagai App macOS

Setelah menjalankan:

```bash
npm run tauri:dev
```

Anda akan mendapatkan window native desktop untuk Pulse Focus Studio.

Jika ingin menghasilkan app/installable bundle:

```bash
npm run tauri:build
```

Output hasil build desktop akan berada di folder `src-tauri/target`.

Kenapa mode ini lebih cocok untuk macOS:

- notifikasi tidak lagi bergantung pada perilaku background tab browser
- app terasa seperti aplikasi desktop biasa
- izin notifikasi terhubung ke shell native
- fondasi tetap bisa dikembangkan ke Android/iOS lewat Tauri v2 mobile targets

## Penyimpanan Data

Data state utama tetap disimpan secara lokal di browser menggunakan `localStorage`, termasuk:

- mode aktif
- sisa waktu timer
- status berjalan atau berhenti
- total sesi fokus selesai
- pengaturan timer
- statistik harian
- intention sesi

Artinya:

- data tetap ada saat refresh
- data tidak otomatis sinkron antar device
- jika browser storage dibersihkan, data ikut hilang

Pada mode Tauri, aplikasi sekarang juga menyimpan event perilaku ke database SQLite lokal terpisah untuk kebutuhan analitik dan rekomendasi di tahap berikutnya.

Event yang saat ini direkam meliputi:

- app dibuka
- sesi dimulai
- sesi dijeda
- sesi di-reset
- sesi selesai
- sesi dilewati
- mode diganti
- pengaturan timer diubah

Setiap event menyimpan konteks penting seperti:

- timestamp event
- mode aktif
- intention aktif
- sisa durasi saat event terjadi
- jumlah sesi fokus yang sudah selesai
- snapshot pengaturan timer
- metadata tambahan seperti next mode atau perubahan setting

Lokasi database SQLite pada Tauri:

- macOS: biasanya di `~/Library/Application Support/com.kevai.pulsefocusstudio/behavior-history.sqlite3`

Ini memberi dua layer persistence yang berbeda:

- `localStorage` untuk restore state timer dan statistik UI
- SQLite lokal untuk event history yang nanti bisa dipakai training model, analitik, atau recommendation engine

## Struktur Folder Penting

```txt
src/
  App.tsx                 UI utama aplikasi
  App.css                 styling dan animasi utama
  main.tsx                bootstrap React + registrasi service worker
  hooks/
    usePomodoro.ts        logic timer, persistence, notifikasi
    useInstallPrompt.ts   handling install prompt PWA
  lib/
    pomodoro.ts           helper domain pomodoro
    audio.ts              bunyi penanda sesi selesai
    notifications.ts      adapter notifikasi web dan Tauri
  types.ts                type definitions

public/
  manifest.webmanifest    konfigurasi PWA
  sw.js                   service worker
  favicon.svg             icon utama

src-tauri/
  tauri.conf.json         konfigurasi shell desktop/mobile Tauri
  src/lib.rs              bootstrap plugin Rust
  capabilities/           permission capability Tauri
```

## Catatan Pengembangan Lanjutan

Project ini sekarang memakai Tauri v2, jadi jalur mobile masih terbuka tanpa perlu membuang fondasi desktop.

Jalur berikutnya yang paling masuk akal:

1. Inisialisasi target `tauri android` dan `tauri ios`
2. Hubungkan local notification mobile dengan perilaku pause/resume app
3. Tambahkan persistence yang lebih kuat jika dibutuhkan lintas update
4. Tambahkan sinkronisasi cloud jika ingin multi-device
5. Tambahkan analytics atau task history jika produk mulai berkembang

Tradeoff yang perlu diketahui:

- Tauri sangat cocok untuk desktop dan tetap punya mobile targets
- Jika nanti kebutuhan mobile makin berat ke arah native UX, Capacitor tetap bisa jadi opsi alternatif
- Untuk MVP saat ini, Tauri memberi keseimbangan yang baik antara desktop packaging dan reuse codebase

## Status Verifikasi

Perintah berikut sudah berhasil dijalankan:

```bash
npm run lint
npm run build
cargo check --manifest-path src-tauri/Cargo.toml
```

## Lisensi

Belum ditentukan. Tambahkan lisensi project sesuai kebutuhan tim atau organisasi.
