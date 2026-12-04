# LaciLoka — Aplikasi Kasir POS Offline UMKM

**Tagline:** *"Kasir Rapi, Laba Pasti, 100% Offline."*

LaciLoka adalah aplikasi Point of Sale (POS) Android 100% offline-first berbasis React Native TypeScript & SQLite lokal untuk pelaku UMKM di Indonesia.

## Fitur Utama
- **100% Offline:** Seluruh data produk, pelanggan, transaksi, dan pengaturan tersimpan lokal di SQLite (`laciloka.db`).
- **Kasir Auto-Landscape Split-Screen:** Layar manajemen dalam mode Portrait dan layar Kasir otomatis Landscape untuk kecepatan input transaksi.
- **Dukungan Produk Fleksibel:** Produk standar (`pcs`/`porsi`), varian (ukuran/warna/rasa), satuan berat/volume (`kg`/`liter`), serta scan barcode kamera & scanner eksternal (HID).
- **Pembayaran & Struk:** Tunai, QRIS (manual), Transfer Bank (manual), cetak struk thermal Bluetooth 58mm/80mm dengan logo usaha, dan kirim struk ke WhatsApp.
- **Laporan & Backup Lokal:** Dashboard harian, omzet & laba otomatis (HPP), ekspor CSV, serta backup & restore database lokal.

## Pengembangan Lokal
```bash
npm install
npx tsc --noEmit
```
