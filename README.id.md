<!-- markdownlint-disable -->

<p align="center">
  <a href="https://github.com/alsyundawy/pear-desktop-mac">
    <img src="assets/pear-desktop-banner.jpg" alt="Banner Pear Desktop Mac v3.11.10" width="100%">
  </a>
</p>

<p align="center">
  <a href="https://github.com/alsyundawy/pear-desktop-mac">
    <img src="assets/icon.png" width="128" height="128" alt="Logo Aplikasi Pear Desktop Mac">
  </a>
</p>

<h1 align="center">Pear Desktop Mac</h1>

<h3 align="center">Klien Desktop YouTube Music Berkinerja Tinggi &amp; Berfokus Privasi untuk macOS</h3>

<p align="center">
  <a href="https://github.com/alsyundawy/pear-desktop-mac/releases/latest"><img src="https://img.shields.io/badge/Release-v3.11.10-2ea44f?style=for-the-badge&logo=github&logoColor=white" alt="Rilis Terbaru v3.11.10"></a>
  <a href="https://apple.com/macos"><img src="https://img.shields.io/badge/Platform-macOS%2012%2B%20(Monterey%E2%80%93Sequoia)-000000?style=for-the-badge&logo=apple&logoColor=white" alt="Platform macOS"></a>
  <a href="https://www.electronjs.org/"><img src="https://img.shields.io/badge/Engine-Electron%2043.10.1%20%7C%20Node.js%2024-47848F?style=for-the-badge&logo=electron&logoColor=white" alt="Mesin Electron 43.10.1"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.9.3-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.9.3"></a>
  <a href="https://oxc.rs/"><img src="https://img.shields.io/badge/Code%20Style-oxlint%20(0%20warnings)-5ed9c7?style=for-the-badge&logo=oxc&logoColor=black" alt="oxlint Bersih"></a>
  <a href="#unduhan--katalog-artefak"><img src="https://img.shields.io/badge/Architecture-ARM64%20(M1--M4)%20%7C%20Intel%20x64-8957e5?style=for-the-badge&logo=apple&logoColor=white" alt="macOS ARM64 dan Intel x64"></a>
  <a href="license"><img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="Lisensi MIT"></a>
  <a href="https://github.com/alsyundawy/pear-desktop-mac"><img src="https://img.shields.io/badge/Maintained%3F-yes-2ea44f?style=for-the-badge&logo=github&logoColor=white" alt="Terawat"></a>
</p>

<p align="center">
  Aplikasi desktop macOS kaya fitur, berkinerja tinggi, dan diperkuat keamanannya untuk YouTube Music. Dilengkapi pemblokir iklan multi-mesin (27+ daftar filter kanonik &amp; intelijen ancaman HaGeZi), lompatan otomatis segmen SponsorBlock, lirik LRC tersinkronisasi secara real-time, equalizer parametrik 11-band, scrobbling latar belakang, serta integrasi asli macOS (TouchBar, tombol media, notifikasi, dan titlebar kustom).
</p>

> Dikelola, dioptimalkan, dan dikemas oleh<br>
> **[`HARRY DERTIN SUTISNA ALSYUNDAWY (@alsyundawy)`](https://github.com/alsyundawy)**
>
> 🍏 **[`Rilis Terbaru (v3.11.10)`](https://github.com/alsyundawy/pear-desktop-mac/releases/latest)** &nbsp;|&nbsp;
> 🇬🇧 **[`English (README.md)`](README.md)** &nbsp;|&nbsp;
> 📖 **[`DocNote Rilis`](DOCNOTE.md)** &nbsp;|&nbsp;
> 📜 **[`Changelog`](changelog.md)** &nbsp;|&nbsp;
> 🏠 **[`Repositori Upstream (@pear-devs)`](https://github.com/pear-devs/pear-desktop)** &nbsp;|&nbsp;
> 💖 **[`Dukung via PayPal`](https://www.paypal.me/alsyundawy)**

---

> [!IMPORTANT]
>
> ### ⚠️ Penafian Hukum &amp; Merek Dagang
>
> Proyek ini dan para kontributornya tidak berafiliasi dengan, disahkan oleh, didukung oleh, atau terhubung secara resmi dengan Google LLC, YouTube, maupun YouTube Music. "YouTube" dan "YouTube Music" adalah merek dagang terdaftar milik Google LLC. Perangkat lunak ini disediakan berdasarkan Lisensi MIT apa adanya tanpa jaminan apa pun.

---

## 🧭 Navigasi

- [Ringkasan & Nilai Utama](#ringkasan--nilai-utama)
- [Fitur Utama](#fitur-utama)
- [Unduhan & Katalog Artefak](#unduhan--katalog-artefak)
- [Penghapusan Karantina Gatekeeper macOS](#penghapusan-karantina-gatekeeper-macos)
- [Panduan Pengembang & Verifikasi Kualitas](#panduan-pengembang--verifikasi-kualitas)
- [Standar Tinjauan Kode (30 Pilar / 7 Tier)](#standar-tinjauan-kode-30-pilar--7-tier)
- [Ringkasan Perubahan v3.11.10](#ringkasan-perubahan-v31110)
- [Tanya Jawab & Pemecahan Masalah](#tanya-jawab--pemecahan-masalah)
- [Lisensi](#lisensi)

---

## Ringkasan & Nilai Utama

**Pear Desktop Mac** mengubah YouTube Music menjadi aplikasi desktop macOS yang ringan, aman, dan nyaman digunakan sehari-hari:

1. **Pemblokiran Iklan Berlapis**: Menggabungkan `@ghostery/adblocker-electron@2.20.7`, 27+ daftar filter vendor (EasyList, EasyPrivacy, uBlock, HaGeZi), dan mekanisme fallback `AdSpeedup`.
2. **Automasi SponsorBlock**: Melewati intro, outro, segmen sponsor, dan bagian non-musik secara otomatis dengan toggle kategori per-pengguna.
3. **Kontrol Audio Presisi**: Equalizer parametrik 11-band bergaya Ears, kompresor gain otomatis, crossfade, dan scrobbling Last.fm / ListenBrainz.
4. **Integrasi Asli macOS**: Tombol media, TouchBar, notifikasi native, dock badge, dan akselerasi GPU Metal.
5. **Keamanan & Privasi Diperkuat**: Isolasi konteks, autentikasi penuh pada `/mcp` (`jwtGuard` + `clientAuthGuard`), allowlist SSRF pada `synced-lyrics`, escape XML notifikasi Windows, dan **0 kerentanan** pada `pnpm audit --audit-level=low`.

---

## Fitur Utama

| Kemampuan | Implementasi Teknis | Manfaat di macOS |
| :--- | :--- | :--- |
| **Multi-Engine Ad Blocker** | `@ghostery/adblocker-electron@2.20.7` + 27 daftar vendor + `AdSpeedup`. | Bebas iklan pre-roll, mid-roll, popup, dan banner. |
| **SponsorBlock** | API REST SponsorBlock dengan toggle 8 kategori dan caching non-blocking. | Otomatis melewati intro, outro, dan sponsor. |
| **Synced Lyrics** | Multi-provider (YouTube Music, LRCLib, MusixMatch, LRCHub, SimpMusic) dengan allowlist HTTPS SSRF (7 host aktif). | Lirik tersinkronisasi per baris/kata dengan glow ramah compositor. |
| **Equalizer 11-Band** | Equalizer parametrik BiquadFilter 11-band dengan kurva SVG real-time & trim output. | Penyetelan audio presisi tanpa clipping. |
| **Server MCP (Opt-in)** | Endpoint `/mcp` berbasis `@modelcontextprotocol/sdk@1.32.3` (49 tool aktif). | Kontrol aman dari asisten AI dengan autentikasi token & redaksi rahasia. |
| **Filter Konten** | `skip-ai-slop`, `sfw-music`, `prefer-song`, dan `audio-track`. | Menyaring konten eksplisit, audio dubbing otomatis, dan spam AI. |
| **UI & Responsivitas** | CSS adaptif (320px–4K), `content-visibility: auto`, dukungan `prefers-reduced-motion`, dan injeksi CSS produksi (`youtube-music.css` 22.68 kB). | Tampilan rapi pada layar kecil maupun monitor 4K dengan beban render rendah. |

---

## Unduhan & Katalog Artefak

Paket distribusi macOS dibangun otomatis melalui GitHub Actions untuk rilis tag `v3.11.10`:

| Arsitektur Target | Tipe Paket | OS Minimum | Nama File Artefak | Ukuran | Digest SHA-256 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Apple Silicon (ARM64)** | `.dmg` / `.zip` | macOS 12+ | `YouTube.Music-3.11.10-arm64.dmg` | 121.50 MiB | `403890009071bed39f2a049f01e62c86510ff0fee78f3efcc62b06c2f51d2edc` |
| **Intel x64** | `.dmg` / `.zip` | macOS 12+ | `YouTube.Music-3.11.10-x64.dmg` | 127.14 MiB | `fabfb8a9bf15393669841bff5a349ecc9ded5ec996e811521bbf388711d02fd0` |

> **Catatan kompatibilitas Electron:** `v3.11.10` menggunakan **Electron `43.10.1`**, seri rilis terakhir yang masih mendukung **macOS 12 Monterey** (Electron 44+ memerlukan macOS 13 Ventura).

---

## Penghapusan Karantina Gatekeeper macOS

Jika macOS menampilkan peringatan _"YouTube Music.app is damaged and can't be opened"_ saat membuka aplikasi yang diunduh di luar Mac App Store, jalankan di **Terminal.app**:

```bash
sudo xattr -cr "/Applications/YouTube Music.app"
```

---

## Panduan Pengembang & Verifikasi Kualitas

```bash
git clone https://github.com/alsyundawy/pear-desktop-mac.git
cd pear-desktop-mac
pnpm install --frozen-lockfile

# Mode pengembangan
pnpm dev

# Verifikasi kualitas lengkap
pnpm typecheck
pnpm exec tsc -p tsconfig.test.json --noEmit
pnpm exec oxlint src
pnpm lint
pnpm build
pnpm exec playwright test --project=unit
pnpm audit --audit-level=low

# Build DMG produksi
pnpm dist:mac:arm64   # Apple Silicon (ARM64)
pnpm dist:mac         # Intel x64
```

---

## Standar Tinjauan Kode (30 Pilar / 7 Tier)

Rilis `v3.11.10` diaudit berdasarkan **30 pilar rekayasa dalam 7 tier** (rincian lengkap dan temuan tersisa tersedia secara transparan di [DOCNOTE.md](DOCNOTE.md)):

- **Tier 1 — Kebenaran**: `typecheck` 0 error, test `tsc` 0 error, perbaikan deadlock preload & race kondisi plugin.
- **Tier 2 — Sumber Daya & Konkurensi**: Penyatuan `AudioContext`, Mutex IPC pada `api-server`, pembersihan listener/timer/observer/MediaStream/WebGL.
- **Tier 3 — Kebersihan Kode**: Penghapusan file mati (`music-together/queue/{client,sha1hash}.ts`, `synced-lyrics/providers/{LyricsGenius,Megalobiz}.ts`), IPC mati (`image-path-to-data-url`), dan ekstraksi `loadProductionRenderer()`.
- **Tier 4 — Keamanan & Kepercayaan**: **0 kerentanan** pada `pnpm audit --audit-level=low`, gate autentikasi `/mcp`, mitigasi SSRF `synced-lyrics`, escape XML CWE-91, validasi SOCKS5, dan proteksi prototype pollution.
- **Tier 5 — Arsitektur & Struktur**: Kompatibilitas `@jellybrick/mpris-service@2.2.4`, pemisahan main/preload/renderer.
- **Tier 6 — Kompatibilitas**: Electron `43.10.1` (macOS 12+), CSS responsif 320px–4K.
- **Tier 7 — Kualitas & Pengujian**: `oxlint` 0 error/0 peringatan (290 file), ESLint `--max-warnings=0` (0 error/0 peringatan), `100/100` unit & 18-viewport responsif Chromium Playwright lulus.

---

## Ringkasan Perubahan v3.11.10

Lihat daftar perubahan lengkap dan catatan historis di [changelog.md](changelog.md) serta laporan audit teknis di [DOCNOTE.md](DOCNOTE.md).

Sorotan utama `v3.11.10` (01 Januari 2027):

- **Pembaruan Keamanan & Dependensi**: 19 temuan `pnpm audit` diturunkan menjadi **0 kerentanan**; upgrade `electron@43.10.1`, `@ghostery/adblocker-electron*@2.20.7`, `@hono/*` + `hono@4.13.28`, `i18next@26.7.2`, `@modelcontextprotocol/sdk@1.32.3`, `youtubei.js@18.3.0`, `zod@4.6.7`, `solid-js@1.9.21`, `electron-builder*@26.18.0`, `@playwright/test@1.66.1`, `typescript-eslint@8.79.0`, `glob@15.0.20`, `node-gyp@13.2.0`, dan `oxlint@1.100.0`.
- **Pembaruan GitHub Actions**: `actions/checkout@v7` (`MegaLinter.yml`), `actions/dependency-review-action@v5`, `anthropics/claude-code-action@v1.0.298`, `reviewdog/action-setup` `v1.5.0` SHA, serta default input `v3.11.10` pada workflow build & rilis macOS.
- **Keamanan & Pengkabelan API/MCP**: Menambahkan autentikasi wajib pada `/mcp`, menyelesaikan seluruh operasi stub pada `createDefaultOperations` (49 tool), menambahkan `requestIpcResponse` berbasis mutex, serta menutup celah SSRF, XML injection, arbitrary file read IPC, dan SOCKS5 bounds.
- **Perbaikan Inti & Plugin**: Memperbaiki injeksi CSS produksi (`youtube-music.css` 22.68 kB), `AudioContext` tunggal, bridge `setNetFetch` pada `synced-lyrics`, patch `kuromoji@0.1.2`, kompatibilitas MPRIS `2.2.4`, `ambient-mode` GPU `drawImage` (menghapus `getImageData`), cleanup `crossfade`/`skip-ai-slop`/`store.ts`/`rm3.js`, token fallback `--sui-*` equalizer, penghapusan semua 107 peringatan ESLint, serta pengujian responsif 18 viewport (320px–4K).
- **Pipeline CI/Keamanan Tanpa Duplikat**: Menambahkan `.github/workflows/ci.yml` (`typecheck`, `oxlint`, `eslint --max-warnings=0`, `pnpm build`, Playwright unit/responsif, `pnpm audit --audit-level=low`, dan `zizmor` v0.10.0), menghapus pemicu duplikat `tags` di `build-macos.yml`, memindahkan `codeql.yml`/`dependency-review.yml`/`reviewdog.yml`/`issue-triage.yml` ke `ubuntu-latest`, serta menfokuskan `super-linter.yml` ke `CSS`, `HTML`, `BASH`, dan `NIX`.

---

## Tanya Jawab & Pemecahan Masalah

- **Mengapa menu aplikasi tersembunyi?** Tekan tombol <kbd>Alt</kbd> atau backtick (<kbd>&#96;</kbd>) bila plugin `in-app-menu` aktif.
- **Apakah memerlukan YouTube Music Premium?** Tidak. Pemutaran audio/video dan pemblokiran iklan berjalan pada akun gratis standar.
- **Di mana melaporkan bug?** Kirim laporan melalui [GitHub Issues](https://github.com/alsyundawy/pear-desktop-mac/issues) beserta versi macOS, arsitektur (ARM64/Intel), dan langkah reproduksi.

---

## Lisensi

Proyek ini dirilis di bawah **Lisensi MIT**. Lihat file [license](license) untuk rincian lengkap.
