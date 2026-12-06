# LaciLoka — Aplikasi Kasir POS Offline untuk UMKM

**"Kasir Rapi, Laba Pasti, 100% Offline."**

LaciLoka adalah aplikasi kasir (Point of Sale) Android yang dirancang khusus untuk pelaku UMKM di Indonesia — mulai dari warung, kedai kopi, toko kelontong, barbershop, hingga bisnis kuliner dan ritel. Seluruh transaksi dan data usaha tersimpan langsung di perangkat, sehingga aplikasi tetap berjalan lancar tanpa koneksi internet dan tanpa biaya langganan bulanan.

## Fitur Utama

- **100% Offline & Tanpa Login:** Semua data produk, stok, pelanggan, dan transaksi tersimpan aman di HP/tablet Anda — tetap bisa dipakai bahkan saat mode pesawat.
- **Layar Kasir Cepat (Auto-Landscape):** Mode Portrait untuk kelola produk & laporan, serta otomatis berubah ke tampilan Landscape split-screen saat membuka menu Kasir agar input pesanan lebih cepat.
- **Produk, Varian, 36 Satuan UMKM & Impor Excel/CSV:** Mendukung produk satuan (`pcs`/`porsi`), grosir/kemasan (`renceng`/`dus`/`pak` + hitung isi otomatis), apotek (`strip`/`tablet`), timbang/ukur (`kg`/`gram`/`liter`), produk dengan varian, serta **impor produk massal dari file `.xlsx` dan `.csv`** lengkap dengan template dan pratinjau validasi.
- **Scan Barcode Beruntun (Landscape Kasir) & Scanner Eksternal:** Mendukung pemindaian barcode offline lewat kamera HP (CameraX + ML Kit) dengan tampilan split-screen landscape di Kasir (kiri kamera scan beruntun, kanan keranjang langsung terisi) maupun barcode scanner Bluetooth/USB.
- **Pembayaran Lengkap:** Mendukung pembayaran Tunai (dengan hitung kembalian otomatis), QRIS, dan Transfer Bank, plus opsi PPN.
- **Cetak Struk Thermal & Kirim WhatsApp:** Cetak struk via printer thermal Bluetooth (58mm/80mm) lengkap dengan logo toko, atau kirim struk langsung ke WhatsApp pelanggan.
- **Laporan Omzet, HPP & Laba Otomatis:** Pantau penjualan harian hingga bulanan, laba bersih otomatis dari selisih harga jual & modal (HPP), ekspor laporan ke CSV, serta backup & restore data lokal kapan saja.
- **Keamanan & Fleksibilitas:** Dilengkapi verifikasi lisensi offline asimetris **Ed25519**, kunci PIN 6 angka + kode pemulihan 8 karakter offline, dan pengaturan fitur modular sesuai kebutuhan usaha (stok, pelanggan, satuan berat, hingga mode meja/simpan bill).

## Kualitas & Pengujian

```bash
npm run typecheck   # Cek TypeScript strict (0 error)
npm run lint        # Cek ESLint + React Hooks
npm test            # Jalankan unit test Vitest (uang, stok, lisensi, impor Excel/CSV)
```
