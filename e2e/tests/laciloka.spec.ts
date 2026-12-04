import { expect, test, type Page } from '@playwright/test';

async function checkNoHorizontalOverflow(page: Page) {
  const hasOverflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth + 1;
  });
  expect(hasOverflow).toBe(false);
}

async function checkRenderedImagesLoaded(page: Page) {
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const imgs = Array.from(document.querySelectorAll('img')).filter((img) => {
            const rect = img.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          });
          return imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0);
        }),
      { timeout: 10_000 }
    )
    .toBe(true);
}

function bottomTab(page: Page, label: string) {
  return page.locator('a[role="tab"]', { hasText: label }).first();
}

async function dismissToastIfVisible(page: Page) {
  const closeBtn = page.getByTestId('app-feedback-toast').getByLabel('Tutup notifikasi');
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click({ timeout: 1500 }).catch(() => {});
  }
}

test.describe('LaciLoka POS Offline - Full E2E Suite', () => {
  test('Full POS flow: Splash -> Dashboard -> Produk -> Pelanggan -> Kasir Landscape -> Laporan & Void -> Pengaturan', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('laciloka_e2e_initialized')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('laciloka_e2e_initialized', '1');
      }
    });

    // (a) Splash -> Dashboard (Portrait 390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });

    await expect(page.getByText('100% Offline Aman')).toBeVisible({ timeout: 20_000 });
    const screenHeader = page.getByTestId('screen-header').first();
    await expect(screenHeader).toBeVisible();
    await expect(screenHeader).toHaveCSS('background-color', 'rgb(13, 115, 119)');
    await expect(page.getByText('Omzet Hari Ini')).toBeVisible();
    await expect(page.getByText('Laba Bersih Hari Ini')).toBeVisible();
    await expect(page.getByText('Transaksi Hari Ini')).toBeVisible();
    await expect(page.getByText('Stok Menipis')).toBeVisible();

    await expect(bottomTab(page, 'Dashboard')).toBeVisible();
    await expect(bottomTab(page, 'Produk')).toBeVisible();
    await expect(page.getByTestId('tab-kasir-btn')).toBeVisible();
    await expect(bottomTab(page, 'Laporan')).toBeVisible();
    await expect(bottomTab(page, 'Pengaturan')).toBeVisible();

    await checkNoHorizontalOverflow(page);

    // Produk (Portrait): add categories + 3 products (standard, variant, kg) and verify reload persistence
    await bottomTab(page, 'Produk').click();
    await expect(page.getByText('+ Tambah Produk').first()).toBeVisible();

    // Add extra categories so the horizontal category bar overflows its container without overflowing the page
    await page.getByRole('button', { name: 'Kelola Kategori' }).click();
    await expect(page.getByText('Kelola Kategori', { exact: true })).toBeVisible({ timeout: 10_000 });
    for (const categoryName of ['Kopi & Teh', 'Cemilan Ringan', 'Kebutuhan Rumah']) {
      await dismissToastIfVisible(page);
      await page.getByText('+ Tambah', { exact: true }).click();
      await page.getByLabel('Nama Kategori').fill(categoryName);
      await page.getByText('Simpan', { exact: true }).click();
      await expect(page.getByText(categoryName, { exact: true })).toBeVisible({ timeout: 10_000 });
    }
    await dismissToastIfVisible(page);
    await page.getByLabel('Kembali').last().click();
    await expect(page.getByText('+ Tambah Produk').first()).toBeVisible({ timeout: 10_000 });
    const addedCategoryChip = page.getByText('Kebutuhan Rumah', { exact: true });
    await addedCategoryChip.scrollIntoViewIfNeeded();
    await expect(addedCategoryChip).toBeVisible();
    await checkNoHorizontalOverflow(page);

    // Standard product (pcs): Kopi Susu, HPP 8000, Sell 15000 (verifies numeric input sanitization), stock 10
    await page.getByText('+ Tambah Produk').first().click();
    await page.getByLabel('Nama Produk *').fill('Kopi Susu');
    await page.getByLabel('Harga Modal (HPP)').fill('8000');
    const sellPriceInput = page.getByLabel('Harga Jual *');
    await sellPriceInput.fill('abc15000xyz');
    await expect(sellPriceInput).toHaveValue('15000');
    await page.getByLabel('Stok Saat Ini').fill('10');
    await page.getByText('Simpan Produk').click();
    await expect(page.getByText('Kopi Susu', { exact: true })).toBeVisible({ timeout: 10_000 });
    await dismissToastIfVisible(page);

    // Duplicate product name (case-insensitive) is blocked with inline variant guidance + validation toast
    await page.getByText('+ Tambah Produk').first().click();
    await page.getByLabel('Nama Produk *').fill('kopi susu');
    await expect(page.getByText(/Kopi Susu.*sudah ada/i)).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText(/Buka Produk/i)).toBeVisible();
    await page.getByLabel('Harga Jual *').fill('15000');
    await page.getByText('Simpan Produk').click();
    const dupToast = page.getByTestId('app-feedback-toast');
    await expect(dupToast).toBeVisible({ timeout: 5_000 });
    await expect(dupToast).toContainText(/Periksa|sudah ada/i);
    await expect(page.getByLabel('Nama Produk *')).toBeVisible();
    await dupToast.getByLabel('Tutup notifikasi').click();
    await page.getByLabel('Kembali').last().click();
    await expect(page.getByText('+ Tambah Produk').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Kopi Susu', { exact: true })).toHaveCount(1);

    // 2. Variant product: Bakso (Biasa 15000 & Jumbo 22000)
    await page.getByText('+ Tambah Produk').click();
    await page.getByLabel('Nama Produk *').fill('Bakso');
    await page.getByLabel('Harga Modal (HPP)').fill('10000');
    await page.getByLabel('Harga Jual *').fill('15000');

    const switches = page.getByRole('switch');
    await switches.nth(1).click();

    await page.getByLabel('Nama Varian *').nth(0).fill('Biasa');
    await page.getByLabel('HPP Varian').nth(0).fill('10000');
    await page.getByLabel('Harga Jual *').nth(1).fill('15000');
    await page.getByLabel('Stok Varian').nth(0).fill('20');

    await page.getByText('+ Tambah Varian').click();
    await page.getByLabel('Nama Varian *').nth(1).fill('Jumbo');
    await page.getByLabel('HPP Varian').nth(1).fill('14000');
    await page.getByLabel('Harga Jual *').nth(2).fill('22000');
    await page.getByLabel('Stok Varian').nth(1).fill('15');

    await page.getByText('Simpan Produk').click();
    await expect(page.getByText('Bakso', { exact: true })).toBeVisible({ timeout: 10_000 });
    // Verify variant product shows real price range & stock (never Rp 0 or false Stok Habis)
    await expect(page.getByText('Rp 15.000 - Rp 22.000')).toBeVisible();
    await expect(page.getByText('Stok Habis')).toHaveCount(0);
    await dismissToastIfVisible(page);

    // 3. Weight product (kg): Beras Pandan, 16000/kg, stock 20
    await page.getByText('+ Tambah Produk').click();
    await page.getByLabel('Nama Produk *').fill('Beras Pandan');
    await page.getByText('Kg', { exact: true }).click();
    await page.getByLabel('Harga Modal (HPP)').fill('12000');
    await page.getByLabel('Harga Jual *').fill('16000');
    await page.getByLabel('Stok Saat Ini').fill('20');
    await page.getByText('Simpan Produk').click();
    await expect(page.getByText('Beras Pandan', { exact: true })).toBeVisible({ timeout: 10_000 });

    // Reload page and verify localStorage SQLite persistence
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText('100% Offline Aman')).toBeVisible({ timeout: 20_000 });
    await bottomTab(page, 'Produk').click();
    await expect(page.getByText('Kopi Susu', { exact: true })).toBeVisible();
    await expect(page.getByText('Bakso', { exact: true })).toBeVisible();
    await expect(page.getByText('Beras Pandan', { exact: true })).toBeVisible();
    await checkNoHorizontalOverflow(page);

    // Pelanggan (Portrait): add Budi Santoso (verifies phone input sanitization)
    await bottomTab(page, 'Pengaturan').click();
    await page.getByText('Data Pelanggan', { exact: true }).click();
    await expect(page.getByText('+ Tambah', { exact: true })).toBeVisible();
    await page.getByText('+ Tambah', { exact: true }).click();
    await page.getByLabel('Nama Pelanggan *').fill('Budi Santoso');
    const customerPhoneInput = page.getByLabel('Nomor WA / HP');
    await customerPhoneInput.fill('abc081234567890xyz');
    await expect(customerPhoneInput).toHaveValue('081234567890');
    await page.getByText('Simpan', { exact: true }).click();
    await expect(page.getByText('Budi Santoso', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('081234567890')).toBeVisible();
    await dismissToastIfVisible(page);
    await page.getByLabel('Kembali').last().click();

    // Kasir Split-Screen (Landscape 844x390)
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByTestId('tab-kasir-btn').click();
    await expect(page.getByText('Keranjang', { exact: true })).toBeVisible({ timeout: 10_000 });
    // Resto mode is OFF by default: Simpan Bill and Nomor Meja must NOT render
    await expect(page.getByRole('button', { name: 'Simpan Bill' })).toHaveCount(0);
    const cashierCategoryChip = page.getByRole('button', { name: 'Kebutuhan Rumah' }).last();
    await cashierCategoryChip.scrollIntoViewIfNeeded();
    await expect(cashierCategoryChip).toBeVisible();
    await checkNoHorizontalOverflow(page);

    await page.getByRole('button', { name: 'Tambah Kopi Susu' }).click();

    await page.getByRole('button', { name: 'Tambah Bakso' }).click();
    await expect(page.getByText('Pilih varian untuk langsung masuk keranjang')).toBeVisible();
    await page.getByRole('button', { name: 'Varian Jumbo' }).click();

    await page.getByRole('button', { name: 'Tambah Beras Pandan' }).click();
    await expect(page.getByText('Pilihan Cepat')).toBeVisible();
    await page.getByText('0.5 kg', { exact: true }).click();
    await expect(page.getByText('Subtotal: Rp 8.000')).toBeVisible();
    await page.getByText('Tambah ke Keranjang').click();

    // Verify Subtotal row & Total = 15.000 + 22.000 + 8.000 = Rp 45.000
    await expect(page.getByText('Subtotal', { exact: true })).toBeVisible();
    await expect(page.getByText('Rp 45.000').last()).toBeVisible();

    await page.getByRole('button', { name: 'Lanjutkan ke Pembayaran' }).click();
    await expect(page.getByText('Total Tagihan')).toBeVisible();

    await page.getByText('100.000', { exact: true }).click();
    await expect(page.getByText('Rp 55.000')).toBeVisible();

    await page.getByRole('button', { name: 'Konfirmasi Bayar' }).click();
    await expect(page.getByText('Transaksi Berhasil!')).toBeVisible({ timeout: 10_000 });
    await checkRenderedImagesLoaded(page);
    await expect(page.getByText('Rp 45.000').last()).toBeVisible();
    await expect(page.getByText('Rp 55.000').last()).toBeVisible();

    await page.getByText('Transaksi Baru').click();
    await page.getByText('Selesai Menjual').click();

    // (e) Laporan, Analytics Tabs, Custom Range Validation & Void (Portrait 390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await bottomTab(page, 'Laporan').click();
    await expect(page.getByText('Laporan Keuangan')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Rp 45.000').first()).toBeVisible();
    await expect(page.getByText('Rp 17.000').first()).toBeVisible();

    // Verify Top Products shows real kg unit for Beras Pandan
    await expect(page.getByText(/0\.5 kg/)).toBeVisible();

    // Switch analytics tabs
    await page.getByRole('tab', { name: 'Jam Sibuk' }).click();
    await page.getByRole('tab', { name: 'Pelanggan Teratas' }).click();
    await page.getByRole('tab', { name: 'Produk Terlaris' }).click();

    // Open Riwayat Nota -> Detail -> Void Transaksi
    await page.getByText('Riwayat Nota').click();
    await expect(page.getByText('Rp 45.000').last()).toBeVisible();
    await page.getByText('Rp 45.000').last().click();

    await expect(page.getByText('Detail Transaksi')).toBeVisible();
    await page.getByText('Void Transaksi').click();
    const confirmDialog = page.getByTestId('app-confirm-dialog');
    await expect(confirmDialog).toBeVisible({ timeout: 5_000 });
    await confirmDialog.getByRole('button', { name: 'Ya, Void Transaksi' }).click();

    await expect(page.getByText('VOID', { exact: true })).toBeVisible({ timeout: 10_000 });
    await dismissToastIfVisible(page);

    // Return to Produk and verify Kopi Susu stock restored to 10
    await page.getByLabel('Kembali').last().click();
    await page.getByLabel('Kembali').last().click();
    await bottomTab(page, 'Produk').click();
    await expect(page.getByText('Stok: 10 pcs')).toBeVisible({ timeout: 10_000 });

    // (f) Pengaturan Modular + Resto Mode Open Bill End-to-End
    await bottomTab(page, 'Pengaturan').click();
    await expect(page.getByText('Fitur Modular')).toBeVisible();
    await page.getByRole('button', { name: 'Simpan Profil Toko' }).click();
    const profileToast = page.getByTestId('app-feedback-toast');
    await expect(profileToast).toBeVisible({ timeout: 5_000 });
    await profileToast.getByLabel('Tutup notifikasi').click();

    const settingSwitches = page.getByRole('switch');
    await settingSwitches.nth(0).click();
    const ppnRateInput = page.getByLabel('Tarif PPN (%)');
    await expect(ppnRateInput).toBeVisible();
    await ppnRateInput.fill('abc11.5xyz');
    await expect(ppnRateInput).toHaveValue('11.5');
    await settingSwitches.nth(5).click();
    await checkNoHorizontalOverflow(page);

    // Enter Kasir with Resto Mode ON -> save OPEN bill -> settle it
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByTestId('tab-kasir-btn').click();
    await expect(page.getByRole('button', { name: 'Simpan Bill' })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Tambah Kopi Susu' }).click();
    await page.getByRole('button', { name: 'Simpan Bill' }).click();
    await expect(page.getByText(/Bill Terbuka \(1\)/)).toBeVisible({ timeout: 10_000 });
    await dismissToastIfVisible(page);

    // Open bill list & settle it
    await page.getByText(/Bill Terbuka \(1\)/).click();
    await expect(page.getByRole('button', { name: /Bayar bill/i })).toBeVisible({ timeout: 5_000 });
    await page.getByRole('button', { name: /Bayar bill/i }).click();
    await expect(page.getByText('Total Tagihan')).toBeVisible();
    await page.getByText('Uang Pas', { exact: true }).click();
    await page.getByRole('button', { name: 'Konfirmasi Bayar' }).click();
    await expect(page.getByText('Transaksi Berhasil!')).toBeVisible({ timeout: 10_000 });
    await page.getByText('Transaksi Baru').click();
    await page.getByText('Selesai Menjual').click();

    // Return to Portrait and verify no console/page errors
    await page.setViewportSize({ width: 390, height: 844 });
    await checkNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });

  test('Secondary UMKM flows: QRIS, Transfer, Diskon, Dashboard Stok Menipis, Laporan Custom, PIN & Lisensi Langsung Aktif', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('laciloka_e2e_initialized')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('laciloka_e2e_initialized', '1');
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByText('100% Offline Aman')).toBeVisible({ timeout: 20_000 });
    await checkNoHorizontalOverflow(page);

    // 1. Products (low-stock + normal-stock), Dashboard Stok Menipis card -> filtered Produk, & Duplicate Phone Guard
    await bottomTab(page, 'Produk').click();
    await expect(page.getByText('+ Tambah Produk').first()).toBeVisible({ timeout: 10_000 });

    // Low-stock weight product: Gula Pasir (kg), HPP 13000, Sell 17000, stock 2, min stock 5
    await page.getByText('+ Tambah Produk').first().click();
    await page.getByLabel('Nama Produk *').fill('Gula Pasir');
    await page.getByText('Kg', { exact: true }).click();
    await page.getByLabel('Harga Modal (HPP)').fill('13000');
    await page.getByLabel('Harga Jual *').fill('17000');
    await page.getByLabel('Stok Saat Ini').fill('2');
    await page.getByLabel('Batas Stok Menipis').fill('5');
    await page.getByText('Simpan Produk').click();
    await expect(page.getByText('Gula Pasir', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Stok Menipis: 2 kg')).toBeVisible();
    await dismissToastIfVisible(page);

    // Healthy-stock product so low-stock filter hides it and Dashboard count stays 1
    await page.getByText('+ Tambah Produk').first().click();
    await page.getByLabel('Nama Produk *').fill('Teh Celup');
    await page.getByLabel('Harga Modal (HPP)').fill('5000');
    await page.getByLabel('Harga Jual *').fill('8000');
    await page.getByLabel('Stok Saat Ini').fill('20');
    await page.getByLabel('Batas Stok Menipis').fill('5');
    await page.getByText('Simpan Produk').click();
    await expect(page.getByText('Teh Celup', { exact: true })).toBeVisible({ timeout: 10_000 });
    await dismissToastIfVisible(page);

    // Dashboard -> tap Stok Menipis card (count 1) -> navigates to Produk filtered to low-stock only
    await bottomTab(page, 'Dashboard').click();
    const lowStockCard = page.getByRole('button', { name: 'Lihat produk stok menipis' });
    await expect(lowStockCard).toBeVisible({ timeout: 10_000 });
    await expect(lowStockCard).toContainText('1');
    await lowStockCard.click();

    await expect(page.getByText('+ Tambah Produk').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Gula Pasir', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Stok Menipis: 2 kg')).toBeVisible();
    await expect(page.getByText('Teh Celup', { exact: true })).toHaveCount(0);
    await checkNoHorizontalOverflow(page);

    // Pelanggan: add Siti Aminah (081311223344), then block duplicate +6281311223344
    await bottomTab(page, 'Pengaturan').click();
    await page.getByText('Data Pelanggan', { exact: true }).click();
    await expect(page.getByText('+ Tambah', { exact: true })).toBeVisible({ timeout: 10_000 });

    await page.getByText('+ Tambah', { exact: true }).click();
    await page.getByLabel('Nama Pelanggan *').fill('Siti Aminah');
    await page.getByLabel('Nomor WA / HP').fill('081311223344');
    await page.getByText('Simpan', { exact: true }).click();
    await expect(page.getByText('Siti Aminah', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('081311223344')).toBeVisible();
    await dismissToastIfVisible(page);

    await page.getByText('+ Tambah', { exact: true }).click();
    await page.getByLabel('Nama Pelanggan *').fill('Siti Duplikat');
    await page.getByLabel('Nomor WA / HP').fill('+6281311223344');
    await page.getByText('Simpan', { exact: true }).click();
    await expect(
      page.getByText('Nomor HP/WA ini sudah terdaftar pada pelanggan lain.').first()
    ).toBeVisible({ timeout: 5_000 });
    await expect(page.getByTestId('app-feedback-toast')).toContainText(/sudah terdaftar/i);
    await dismissToastIfVisible(page);
    await page.getByRole('dialog').getByRole('button', { name: 'Batal' }).click();
    await expect(page.getByText('Siti Duplikat', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Siti Aminah', { exact: true })).toHaveCount(1);
    await page.getByLabel('Kembali').last().click();

    // 2. Kasir Landscape: Diskon 10% + QRIS checkout, then Transfer checkout
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByTestId('tab-kasir-btn').click();
    await expect(page.getByText('Keranjang', { exact: true })).toBeVisible({ timeout: 10_000 });
    await checkNoHorizontalOverflow(page);

    // Add Gula Pasir 1 kg (Rp 17.000) and apply 10% discount (-Rp 1.700 -> Rp 15.300)
    await page.getByRole('button', { name: 'Tambah Gula Pasir' }).click();
    await expect(page.getByText('Pilihan Cepat')).toBeVisible({ timeout: 5_000 });
    await page.getByText('1 kg', { exact: true }).click();
    await expect(page.getByText('Subtotal: Rp 17.000')).toBeVisible();
    await page.getByRole('button', { name: 'Tambah ke Keranjang' }).click();

    await page.getByRole('button', { name: 'Tambah Diskon' }).click();
    await expect(page.getByText('Atur Diskon Transaksi')).toBeVisible({ timeout: 5_000 });
    await page.getByText('Persen (%)', { exact: true }).click();
    await page.getByPlaceholder('Contoh: 10 atau 7.5').fill('10');
    await page.getByText('Terapkan', { exact: true }).click();

    await expect(page.getByText('Ubah Diskon (10%)')).toBeVisible();
    await expect(page.getByText('Subtotal', { exact: true })).toBeVisible();
    await expect(page.getByText('Rp 17.000').last()).toBeVisible();
    await expect(page.getByText('-Rp 1.700', { exact: true })).toBeVisible();
    await expect(page.getByText('Rp 15.300').last()).toBeVisible();

    // Checkout via QRIS
    await page.getByRole('button', { name: 'Lanjutkan ke Pembayaran' }).click();
    await expect(page.getByText('Total Tagihan')).toBeVisible();
    await page.getByRole('button', { name: 'Metode QRIS' }).click();
    await expect(page.getByText('Konfirmasi Pembayaran QRIS')).toBeVisible();
    await page.getByPlaceholder('Contoh: QRIS Statis Toko').fill('QRIS Warung');
    await page.getByRole('button', { name: 'Konfirmasi Bayar Lunas' }).click();
    await expect(page.getByText('Transaksi Berhasil!')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Rp 15.300').last()).toBeVisible();
    await page.getByRole('button', { name: 'Transaksi Baru' }).click();

    // Add Gula Pasir 0.5 kg (Rp 8.500) and checkout via Transfer
    await page.getByRole('button', { name: 'Tambah Gula Pasir' }).click();
    await expect(page.getByText('Pilihan Cepat')).toBeVisible({ timeout: 5_000 });
    await page.getByText('0.5 kg', { exact: true }).click();
    await expect(page.getByText('Subtotal: Rp 8.500')).toBeVisible();
    await page.getByRole('button', { name: 'Tambah ke Keranjang' }).click();
    await expect(page.getByText('Rp 8.500').last()).toBeVisible();

    await page.getByRole('button', { name: 'Lanjutkan ke Pembayaran' }).click();
    await expect(page.getByText('Total Tagihan')).toBeVisible();
    await page.getByRole('button', { name: 'Metode Transfer Bank' }).click();
    await expect(page.getByText('Konfirmasi Pembayaran Transfer Bank')).toBeVisible();
    await page.getByPlaceholder('Contoh: Transfer BCA').fill('Transfer BRI');
    await page.getByRole('button', { name: 'Konfirmasi Bayar Lunas' }).click();
    await expect(page.getByText('Transaksi Berhasil!')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Rp 8.500').last()).toBeVisible();
    await page.getByRole('button', { name: 'Transaksi Baru' }).click();
    await page.getByRole('button', { name: 'Selesai Menjual' }).click();

    // 3. Laporan Period Filters & Custom Date Validation
    await page.setViewportSize({ width: 390, height: 844 });
    await bottomTab(page, 'Laporan').click();
    await expect(page.getByText('Laporan Keuangan')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Rp 23.800').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('2 transaksi').first()).toBeVisible();

    await page.getByText('7 Hari', { exact: true }).click();
    await expect(page.getByText('Rp 23.800').first()).toBeVisible({ timeout: 10_000 });

    await page.getByText('Bulan Ini', { exact: true }).click();
    await expect(page.getByText('Rp 23.800').first()).toBeVisible({ timeout: 10_000 });

    await page.getByText('Custom', { exact: true }).click();
    await expect(page.getByText('Pilih Rentang Tanggal')).toBeVisible({ timeout: 5_000 });

    // Invalid date blocked by inline validation
    await page.getByLabel('Tanggal Mulai (YYYY-MM-DD)').fill('2026-13-40');
    await page.getByText('Terapkan', { exact: true }).click();
    await expect(
      page
        .getByText('Format tanggal mulai tidak valid. Gunakan format YYYY-MM-DD yang benar.')
        .first()
    ).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText('Pilih Rentang Tanggal')).toBeVisible();
    await dismissToastIfVisible(page);

    // Valid range applied cleanly
    await page.getByLabel('Tanggal Mulai (YYYY-MM-DD)').fill('2026-01-01');
    await page.getByLabel('Tanggal Selesai (YYYY-MM-DD)').fill('2026-12-31');
    await page.getByText('Terapkan', { exact: true }).click();
    await expect(page.getByText('Periode: 2026-01-01 s/d 2026-12-31')).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText('Rp 23.800').first()).toBeVisible();
    await expect(page.getByText('Rp 15.300').first()).toBeVisible();
    await expect(page.getByText('Rp 8.500').first()).toBeVisible();
    await dismissToastIfVisible(page);
    await checkNoHorizontalOverflow(page);

    // 4. PIN Keamanan (Enable -> Change -> Disable with Verification)
    await bottomTab(page, 'Pengaturan').click();
    await expect(page.getByText('Fitur Modular')).toBeVisible({ timeout: 10_000 });
    const pinSwitch = page.getByRole('switch').nth(1);

    await pinSwitch.scrollIntoViewIfNeeded();
    await pinSwitch.click();
    await expect(page.getByText('Atur PIN Keamanan')).toBeVisible({ timeout: 5_000 });
    await page.getByLabel('PIN Baru (4-6 Digit Angka)').fill('1234');
    await page.getByLabel('Ulangi PIN Baru').fill('1234');
    await page.getByText('Aktifkan PIN', { exact: true }).click();
    await expect(page.getByText('Ubah PIN', { exact: true })).toBeVisible({ timeout: 10_000 });
    await dismissToastIfVisible(page);

    // Change PIN 1234 -> 5678
    await page.getByText('Ubah PIN', { exact: true }).click();
    await expect(page.getByText('Ubah PIN Keamanan')).toBeVisible({ timeout: 5_000 });
    await page.getByLabel('PIN Saat Ini').fill('1234');
    await page.getByLabel('PIN Baru (4-6 Digit Angka)').fill('5678');
    await page.getByLabel('Ulangi PIN Baru').fill('5678');
    await page.getByText('Simpan PIN Baru', { exact: true }).click();
    await expect(page.getByText('Ubah PIN Keamanan')).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByText('Ubah PIN', { exact: true })).toBeVisible();
    await dismissToastIfVisible(page);

    // Disable PIN: verify current PIN prompt rejects old PIN 1234 and accepts 5678
    await pinSwitch.scrollIntoViewIfNeeded();
    await pinSwitch.click();
    await expect(page.getByText('Verifikasi untuk Nonaktifkan PIN')).toBeVisible({ timeout: 5_000 });
    await page.getByLabel('PIN Saat Ini').fill('1234');
    await page.getByText('Nonaktifkan PIN', { exact: true }).click();
    await expect(
      page.getByText('PIN saat ini salah. Periksa kembali PIN Anda.').first()
    ).toBeVisible({ timeout: 5_000 });
    await dismissToastIfVisible(page);

    await page.getByLabel('PIN Saat Ini').fill('5678');
    await page.getByText('Nonaktifkan PIN', { exact: true }).click();
    await expect(page.getByText('Verifikasi untuk Nonaktifkan PIN')).toHaveCount(0, {
      timeout: 10_000,
    });
    await expect(page.getByText('Ubah PIN', { exact: true })).toHaveCount(0);
    await dismissToastIfVisible(page);

    // 5. Direct Active License Status (Opsi B: langsung aktif permanen tanpa trial/aktivasi)
    await expect(page.getByText('Status Lisensi', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('AKTIF PERMANEN', { exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText('Aktivasi Lisensi Sekarang')).toHaveCount(0);
    await expect(page.getByText(/Device ID: LL-[A-Z0-9]{4}-[A-Z0-9]{4}/)).toBeVisible();
    await dismissToastIfVisible(page);

    // 6. Final overflow & zero error assertions
    await checkNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });
});
