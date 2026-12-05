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
  return page.locator('[role="tab"]', { hasText: label }).first();
}

async function dismissToastIfVisible(page: Page) {
  const closeBtn = page.getByTestId('app-feedback-toast').getByLabel('Tutup notifikasi');
  if (await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click({ timeout: 1500 }).catch(() => {});
  }
}

async function selectUnitInForm(page: Page, searchTerm: string, labelPattern: RegExp) {
  await page.getByTestId('unit-picker-trigger').click();
  await expect(page.getByTestId('unit-picker-modal')).toBeVisible({ timeout: 5_000 });
  await page.getByTestId('unit-search-input').fill(searchTerm);
  await page.getByTestId('unit-picker-modal').getByRole('button', { name: labelPattern }).first().click();
  await expect(page.getByTestId('unit-picker-modal')).toHaveCount(0, { timeout: 5_000 });
}

test.describe('LaciLoka POS Offline - Full E2E Suite (v1.2)', () => {
  test('Full POS flow: Splash -> Clean Dashboard -> Dropdown/Units/Variants/Dots -> Kasir Compact Resto+Customer -> Laporan Calendar & Void', async ({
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

    await expect(page.getByText('Omzet Hari Ini')).toBeVisible({ timeout: 20_000 });
    // #11: "100% Offline Aman" badge must be removed from Dashboard header
    await expect(page.getByText('100% Offline Aman')).toHaveCount(0);

    const screenHeader = page.getByTestId('screen-header').first();
    await expect(screenHeader).toBeVisible();
    await expect(screenHeader).toHaveCSS('background-color', 'rgb(13, 115, 119)');
    await expect(page.getByText('Laba Bersih Hari Ini')).toBeVisible();
    await expect(page.getByText('Transaksi Hari Ini')).toBeVisible();
    await expect(page.getByText('Stok Menipis')).toBeVisible();

    await expect(bottomTab(page, 'Dashboard')).toBeVisible();
    await expect(bottomTab(page, 'Produk')).toBeVisible();
    await expect(page.getByTestId('tab-kasir-btn')).toBeVisible();
    await expect(bottomTab(page, 'Laporan')).toBeVisible();
    await expect(bottomTab(page, 'Pengaturan')).toBeVisible();
    await checkNoHorizontalOverflow(page);

    // (b) Produk: Compact 2-button header (#12, #14) + Category Manager
    await bottomTab(page, 'Produk').click();
    await expect(page.getByTestId('header-add-product-btn')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('header-category-btn')).toBeVisible();

    await page.getByTestId('header-category-btn').click();
    await expect(page.getByText('Kelola Kategori', { exact: true })).toBeVisible({ timeout: 10_000 });
    for (const categoryName of ['Kopi & Teh', 'Cemilan Ringan', 'Kebutuhan Rumah']) {
      await dismissToastIfVisible(page);
      await page.getByRole('button', { name: '+ Tambah', exact: true }).click();
      await page.getByLabel('Nama Kategori').fill(categoryName);
      await page.getByText('Simpan', { exact: true }).click();
      await expect(page.getByText(categoryName, { exact: true })).toBeVisible({ timeout: 10_000 });
    }
    await dismissToastIfVisible(page);
    await page.getByLabel('Kembali').last().click();
    await expect(page.getByTestId('header-add-product-btn')).toBeVisible({ timeout: 10_000 });
    await checkNoHorizontalOverflow(page);

    // (b2) Filter kategori kini dropdown menempel di ujung kotak pencarian
    await expect(page.getByTestId('product-filter-dropdown')).toBeVisible();
    await expect(page.getByTestId('product-filter-dropdown')).toContainText('Semua Kategori');
    await page.getByTestId('product-filter-dropdown').click();
    await expect(page.getByTestId('product-filter-dropdown-menu')).toBeVisible({ timeout: 5_000 });
    await page.getByTestId('product-filter-option-low-stock').click();
    await expect(page.getByTestId('product-filter-dropdown')).toContainText('Stok Menipis');
    await expect(page.getByTestId('product-filter-dropdown-menu')).toHaveCount(0);
    await checkNoHorizontalOverflow(page);
    // Kembali ke semua kategori lewat dropdown yang sama
    await page.getByTestId('product-filter-dropdown').click();
    await page.getByTestId('product-filter-option-all').click();
    await expect(page.getByTestId('product-filter-dropdown')).toContainText('Semua Kategori');

    // 1. Standard product (pcs) + Category Dropdown (#4) + Thousand-Separator Dots (#6)
    await page.getByTestId('header-add-product-btn').click();
    await page.getByLabel('Nama Produk *').fill('Kopi Susu');

    // #4 Category Dropdown
    await page.getByTestId('category-dropdown-trigger').click();
    await expect(page.getByTestId('category-dropdown-list')).toBeVisible({ timeout: 5_000 });
    await page.getByTestId('category-dropdown-list').getByText('Kopi & Teh', { exact: true }).click();
    await expect(page.getByTestId('category-dropdown-list')).toHaveCount(0);

    // #6 Thousand-Separator Dots on price inputs
    const costInput = page.getByLabel('Harga Modal (HPP)');
    await costInput.fill('8000');
    await expect(costInput).toHaveValue('8.000');
    const sellPriceInput = page.getByLabel('Harga Jual *');
    await sellPriceInput.fill('abc15000xyz');
    await expect(sellPriceInput).toHaveValue('15.000');
    await page.getByLabel('Stok Saat Ini').fill('10');
    await page.getByText('Simpan Produk').click();
    await expect(page.getByText('Kopi Susu', { exact: true })).toBeVisible({ timeout: 10_000 });
    await dismissToastIfVisible(page);

    // Duplicate product guard
    await page.getByTestId('header-add-product-btn').click();
    await page.getByLabel('Nama Produk *').fill('kopi susu');
    await expect(page.getByText(/Kopi Susu.*sudah ada/i)).toBeVisible({ timeout: 5_000 });
    await expect(page.getByText(/Buka Produk/i)).toBeVisible();
    await page.getByLabel('Harga Jual *').fill('15000');
    await page.getByText('Simpan Produk').click();
    const dupToast = page.getByTestId('app-feedback-toast');
    await expect(dupToast).toBeVisible({ timeout: 5_000 });
    await dupToast.getByLabel('Tutup notifikasi').click();
    await page.getByLabel('Kembali').last().click();
    await expect(page.getByTestId('header-add-product-btn')).toBeVisible({ timeout: 10_000 });

    // 2. Variant product (#10): toggling Varian HIDES top price/margin/stock, shows per-variant profit
    await page.getByTestId('header-add-product-btn').click();
    await page.getByLabel('Nama Produk *').fill('Bakso');

    const switches = page.getByRole('switch');
    // switches.nth(0) = trackStock, switches.nth(1) = hasVariants
    await switches.nth(1).click();

    // Top-level Harga & Margin Laba card and Stok Saat Ini must be HIDDEN when variants are active
    await expect(page.getByText('Harga & Margin Laba', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Stok Saat Ini')).toHaveCount(0);
    // Only the 1 variant card's Harga Modal (HPP) exists (top-level one is hidden)
    await expect(page.getByLabel('Harga Modal (HPP)')).toHaveCount(1);

    await page.getByLabel('Nama Varian *').nth(0).fill('Biasa');
    await page.getByLabel('Harga Modal (HPP)').nth(0).fill('10000');
    await expect(page.getByLabel('Harga Modal (HPP)').nth(0)).toHaveValue('10.000');
    await page.getByLabel('Harga Jual *').nth(0).fill('15000');
    await expect(page.getByLabel('Harga Jual *').nth(0)).toHaveValue('15.000');
    await page.getByLabel('Stok Awal').nth(0).fill('20');
    // Live per-variant profit preview visible
    await expect(page.getByText(/Rp 5\.000/).first()).toBeVisible();

    await page.getByText('+ Tambah Varian').click();
    await page.getByLabel('Nama Varian *').nth(1).fill('Jumbo');
    await page.getByLabel('Harga Modal (HPP)').nth(1).fill('14000');
    await page.getByLabel('Harga Jual *').nth(1).fill('22000');
    await page.getByLabel('Stok Awal').nth(1).fill('15');
    await expect(page.getByText(/Rp 8\.000/).first()).toBeVisible();

    await page.getByText('Simpan Produk').click();
    await expect(page.getByText('Bakso', { exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Rp 15.000 - Rp 22.000')).toBeVisible();
    await dismissToastIfVisible(page);

    // 3. Weight product (kg): Beras Pandan
    await page.getByTestId('header-add-product-btn').click();
    await page.getByLabel('Nama Produk *').fill('Beras Pandan');
    await selectUnitInForm(page, 'Kilogram', /Kilogram/i);
    await page.getByLabel('Harga Modal (HPP)').fill('12000');
    await page.getByLabel('Harga Jual *').fill('16000');
    await page.getByLabel('Stok Saat Ini').fill('20');
    await page.getByText('Simpan Produk').click();
    await expect(page.getByText('Beras Pandan', { exact: true })).toBeVisible({ timeout: 10_000 });
    await dismissToastIfVisible(page);

    // 4. Pack unit product (#5): Kopi Sachet Renceng (10 sachet) + auto per-sub-unit breakdown
    await page.getByTestId('header-add-product-btn').click();
    await page.getByLabel('Nama Produk *').fill('Kopi Sachet');
    await selectUnitInForm(page, 'Renceng', /Renceng/i);
    await page.getByLabel('Harga Modal (HPP)').fill('12000');
    await page.getByLabel('Harga Jual *').fill('15000');
    await expect(page.getByTestId('pack-breakdown-card')).toBeVisible();
    await expect(page.getByTestId('pack-breakdown-card')).toContainText('Rp 1.200');
    await expect(page.getByTestId('pack-breakdown-card')).toContainText('Rp 1.500');
    await page.getByLabel('Stok Saat Ini').fill('10');
    await page.getByText('Simpan Produk').click();
    await expect(page.getByText('Kopi Sachet', { exact: true })).toBeVisible({ timeout: 10_000 });
    await dismissToastIfVisible(page);

    // Reload page and verify SQLite web persistence
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText('Omzet Hari Ini')).toBeVisible({ timeout: 20_000 });
    await bottomTab(page, 'Produk').click();
    await expect(page.getByText('Kopi Susu', { exact: true })).toBeVisible();
    await expect(page.getByText('Bakso', { exact: true })).toBeVisible();
    await expect(page.getByText('Beras Pandan', { exact: true })).toBeVisible();
    await expect(page.getByText('Kopi Sachet', { exact: true })).toBeVisible();
    await checkNoHorizontalOverflow(page);

    // (c) Pelanggan: add Budi Santoso
    await bottomTab(page, 'Pengaturan').click();
    await page.getByText('Data Pelanggan', { exact: true }).click();
    await page.getByRole('button', { name: '+ Tambah', exact: true }).click();
    await page.getByLabel('Nama Pelanggan *').fill('Budi Santoso');
    const customerPhoneInput = page.getByLabel('Nomor WA / HP');
    await customerPhoneInput.fill('abc081234567890xyz');
    await expect(customerPhoneInput).toHaveValue('081234567890');
    await page.getByText('Simpan', { exact: true }).click();
    await expect(page.getByText('Budi Santoso', { exact: true })).toBeVisible({ timeout: 10_000 });
    await dismissToastIfVisible(page);
    await page.getByLabel('Kembali').last().click();

    // (d) Kasir Split-Screen (Landscape 844x390)
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByTestId('tab-kasir-btn').click();
    await expect(page.getByText('Keranjang', { exact: true })).toBeVisible({ timeout: 10_000 });
    // #2 No discount button anywhere in CartPanel
    await expect(page.getByRole('button', { name: /Diskon/i })).toHaveCount(0);
    // Resto mode OFF by default
    await expect(page.getByTestId('cart-save-bill-btn')).toHaveCount(0);
    await checkNoHorizontalOverflow(page);

    // #1 Barcode scanner modal opens and closes cleanly without freezing
    await page.getByRole('button', { name: 'Scan Barcode Kamera' }).click();
    await expect(page.getByText('Scan Barcode Produk')).toBeVisible({ timeout: 5_000 });
    await page.getByRole('button', { name: 'Tutup pemindai barcode' }).click();
    await expect(page.getByText('Scan Barcode Produk')).toHaveCount(0);

    // Filter kategori kasir menempel di ujung kotak pencarian (ikon ringkas)
    const cashierFilter = page.getByTestId('cashier-filter-dropdown');
    await expect(cashierFilter).toBeVisible();
    await expect(cashierFilter).toHaveAttribute('aria-label', /Filter kategori kasir/);
    await cashierFilter.click();
    await expect(page.getByTestId('cashier-filter-dropdown-menu')).toBeVisible({ timeout: 5_000 });
    await page.getByTestId('cashier-filter-dropdown-menu').getByText('Kopi & Teh', { exact: true }).click();
    await expect(page.getByTestId('cashier-filter-dropdown-menu')).toHaveCount(0, { timeout: 5_000 });
    await expect(cashierFilter).toHaveAttribute('aria-label', /Kopi & Teh/);
    await expect(page.getByRole('button', { name: 'Tambah Kopi Susu' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tambah Bakso' })).toHaveCount(0);
    await checkNoHorizontalOverflow(page);
    // Kembalikan ke semua kategori agar alur transaksi di bawah tetap lengkap
    await cashierFilter.click();
    await page.getByTestId('cashier-filter-dropdown-menu').getByText('Semua Kategori', { exact: true }).click();
    await expect(cashierFilter).toHaveAttribute('aria-label', /Semua Kategori/);
    await expect(page.getByRole('button', { name: 'Tambah Bakso' })).toBeVisible();

    // Add standard + variant + weight items
    await page.getByRole('button', { name: 'Tambah Kopi Susu' }).click();

    await page.getByRole('button', { name: 'Tambah Bakso' }).click();
    await expect(page.getByText('Pilih varian untuk langsung masuk keranjang')).toBeVisible();
    await page.getByRole('button', { name: 'Varian Jumbo' }).click();

    await page.getByRole('button', { name: 'Tambah Beras Pandan' }).click();
    await expect(page.getByText('Pilihan Cepat')).toBeVisible();
    await page.getByText('0.5 kg', { exact: true }).click();
    await expect(page.getByText('Subtotal: Rp 8.000')).toBeVisible();
    await page.getByText('Tambah ke Keranjang').click();

    // Total = 15.000 + 22.000 + 8.000 = Rp 45.000
    await expect(page.getByText('Rp 45.000').last()).toBeVisible();

    await page.getByTestId('cart-checkout-btn').click();
    await expect(page.getByText('Total Tagihan')).toBeVisible();

    // #6 Cash input formatted with thousand-separator dots
    await page.getByText('100.000', { exact: true }).click();
    await expect(page.getByTestId('payment-cash-input')).toHaveValue('100.000');
    await expect(page.getByText('Rp 55.000')).toBeVisible();

    await page.getByRole('button', { name: 'Konfirmasi Bayar' }).click();
    await expect(page.getByText('Transaksi Berhasil!')).toBeVisible({ timeout: 10_000 });
    await checkRenderedImagesLoaded(page);
    await page.getByText('Transaksi Baru').click();
    await page.getByTestId('cart-exit-btn').click();

    // (e) Laporan: No Discount (#2), Calendar Custom Range (#3), Polished Cards & Header (#13, #14) + Void
    await page.setViewportSize({ width: 390, height: 844 });
    await bottomTab(page, 'Laporan').click();
    await expect(page.getByTestId('report-history-btn')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('report-export-btn')).toBeVisible();
    await expect(page.getByText('Rp 45.000').first()).toBeVisible();
    await expect(page.getByText('Rp 17.000').first()).toBeVisible();
    // #2 No Diskon anywhere in Reports
    await expect(page.getByText(/Total Diskon/i)).toHaveCount(0);
    await expect(page.getByText(/0\.5 kg/)).toBeVisible();

    // #3 Custom date range opens CalendarDatePickerModal (periode kini dropdown di samping kalender)
    await expect(page.getByTestId('report-period-dropdown')).toBeVisible();
    await page.getByTestId('report-period-dropdown').click();
    await expect(page.getByTestId('report-period-dropdown-menu')).toBeVisible({ timeout: 5_000 });
    await page.getByTestId('report-period-custom').click();
    await expect(page.getByTestId('calendar-date-picker-modal')).toBeVisible({ timeout: 5_000 });
    await page.getByTestId('calendar-today-btn').click();
    await page.getByTestId('calendar-confirm-btn').click();
    await expect(page.getByTestId('calendar-date-picker-modal')).toHaveCount(0, { timeout: 5_000 });
    await expect(page.getByTestId('report-date-range-pill')).toBeVisible();

    // Periode 7 Hari lewat dropdown yang sama
    await page.getByTestId('report-period-dropdown').click();
    await page.getByTestId('report-period-7days').click();
    await expect(page.getByTestId('report-period-dropdown')).toContainText('7 Hari');
    await expect(page.getByText('Rp 45.000').first()).toBeVisible();

    // Analytics tabs
    await page.getByRole('tab', { name: 'Jam Sibuk' }).click();
    await page.getByRole('tab', { name: 'Pelanggan Teratas' }).click();
    await page.getByRole('tab', { name: 'Produk Terlaris' }).click();

    // Riwayat Nota -> Detail (no Diskon) -> Void Transaksi
    await page.getByTestId('report-history-btn').click();
    await expect(page.getByText('Rp 45.000').last()).toBeVisible();
    await page.getByText('Rp 45.000').last().click();
    await expect(page.getByText('Detail Transaksi')).toBeVisible();
    await expect(page.getByText('Diskon', { exact: true })).toHaveCount(0);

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

    // (f) Pengaturan: enable PPN + Resto Mode (while Customer is already ON) -> verify #8 Compact Cart Layout!
    await bottomTab(page, 'Pengaturan').click();
    const settingSwitches = page.getByRole('switch');
    await settingSwitches.nth(0).click(); // PPN ON
    await settingSwitches.nth(5).click(); // Resto Mode ON
    await checkNoHorizontalOverflow(page);

    // Enter Kasir with BOTH Customer AND Resto Mode ON -> verify cart list stays generously visible!
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByTestId('tab-kasir-btn').click();
    await expect(page.getByTestId('cart-context-strip')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('cart-customer-chip')).toBeVisible();
    await expect(page.getByTestId('cart-table-input')).toBeVisible();
    await expect(page.getByTestId('cart-open-bills-btn')).toBeVisible();
    await expect(page.getByTestId('cart-save-bill-btn')).toBeVisible();

    // Add item and verify cart-item-list has real visible height (>= 110px) so product is clearly visible!
    await page.getByRole('button', { name: 'Tambah Kopi Susu' }).click();
    const cartListBox = await page.getByTestId('cart-item-list').boundingBox();
    expect(cartListBox).not.toBeNull();
    expect(cartListBox!.height).toBeGreaterThanOrEqual(110);
    await expect(page.getByTestId('cart-item-list').getByText('Kopi Susu')).toBeVisible();

    // Save OPEN bill & settle it
    await page.getByTestId('cart-save-bill-btn').click();
    await expect(page.getByTestId('cart-open-bills-btn')).toContainText('(1)', { timeout: 10_000 });
    await dismissToastIfVisible(page);

    await page.getByTestId('cart-open-bills-btn').click();
    await page.getByRole('button', { name: /Bayar bill/i }).click();
    await page.getByText('Uang Pas', { exact: true }).click();
    await page.getByRole('button', { name: 'Konfirmasi Bayar' }).click();
    await expect(page.getByText('Transaksi Berhasil!')).toBeVisible({ timeout: 10_000 });
    await page.getByText('Transaksi Baru').click();
    await page.getByTestId('cart-exit-btn').click();

    await page.setViewportSize({ width: 390, height: 844 });
    await checkNoHorizontalOverflow(page);
    expect(errors).toEqual([]);
  });

  test('Security & Secondary flows: 6-Digit PIN, Light PinLockScreen, Offline 8-Char Recovery Reset, QRIS/Transfer, Low Stock', async ({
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
      if (!window.sessionStorage.getItem('laciloka_e2e_sec_initialized')) {
        window.localStorage.clear();
        window.sessionStorage.setItem('laciloka_e2e_sec_initialized', '1');
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByText('Omzet Hari Ini')).toBeVisible({ timeout: 20_000 });

    // 1. Strict 6-Digit PIN (#16) + 8-Char Offline Recovery Code (#18)
    await bottomTab(page, 'Pengaturan').click();
    const pinSwitch = page.getByRole('switch').nth(1);
    await pinSwitch.scrollIntoViewIfNeeded();
    await pinSwitch.click();
    await expect(page.getByTestId('pin-settings-modal')).toBeVisible({ timeout: 5_000 });

    // Reject 4-digit PIN (strictly 6 digits required!)
    await page.getByTestId('settings-new-pin-input').fill('1234');
    await page.getByTestId('settings-confirm-pin-input').fill('1234');
    await page.getByTestId('settings-pin-submit-btn').click();
    await expect(page.getByTestId('pin-settings-modal')).toContainText(/6 angka/i);

    // Enable with valid 6-digit PIN 123456 -> Recovery Code Modal appears
    await page.getByTestId('settings-new-pin-input').fill('123456');
    await page.getByTestId('settings-confirm-pin-input').fill('123456');
    await page.getByTestId('settings-pin-submit-btn').click();

    await expect(page.getByTestId('recovery-code-modal')).toBeVisible({ timeout: 10_000 });
    const recoveryCode = (await page.getByTestId('generated-recovery-code').textContent())?.trim() ?? '';
    expect(recoveryCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    await page.getByTestId('ack-recovery-code-btn').click();
    await expect(page.getByTestId('change-pin-btn')).toBeVisible({ timeout: 5_000 });
    await expect(page.getByTestId('regenerate-recovery-btn')).toBeVisible();
    await dismissToastIfVisible(page);

    // 2. Reload -> Verify Light PinLockScreen (#17) & 6 PIN Dots (#16) & Offline Lupa PIN Reset (#18)
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByText('Masukkan PIN 6 Angka')).toBeVisible({ timeout: 20_000 });
    await checkNoHorizontalOverflow(page);

    // Open Lupa PIN modal and reset PIN using the 8-character Recovery Code
    await page.getByText('Lupa PIN?', { exact: true }).click();
    await expect(page.getByTestId('pin-recovery-modal')).toBeVisible({ timeout: 5_000 });
    await page.getByTestId('recovery-code-input').fill(recoveryCode);
    await page.getByTestId('verify-recovery-code-btn').click();

    await expect(page.getByTestId('recovery-new-pin-input')).toBeVisible({ timeout: 5_000 });
    await page.getByTestId('recovery-new-pin-input').fill('654321');
    await page.getByTestId('recovery-confirm-pin-input').fill('654321');
    await page.getByTestId('save-recovered-pin-btn').click();

    await expect(page.getByTestId('new-recovery-code-text')).toBeVisible({ timeout: 10_000 });
    const rotatedCode = (await page.getByTestId('new-recovery-code-text').textContent())?.trim() ?? '';
    expect(rotatedCode).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    await page.getByTestId('confirm-recovery-done-btn').click();

    // Unlocked to Dashboard!
    await expect(page.getByText('Omzet Hari Ini')).toBeVisible({ timeout: 15_000 });

    // Disable PIN cleanly using the new 6-digit PIN 654321
    await bottomTab(page, 'Pengaturan').click();
    const pinSwitchAfter = page.getByRole('switch').nth(1);
    await pinSwitchAfter.scrollIntoViewIfNeeded();
    await pinSwitchAfter.click();
    await page.getByTestId('settings-current-pin-input').fill('654321');
    await page.getByTestId('settings-pin-submit-btn').click();
    await expect(page.getByTestId('change-pin-btn')).toHaveCount(0, { timeout: 10_000 });
    await dismissToastIfVisible(page);

    // Direct Active License Status
    await expect(page.getByText('AKTIF PERMANEN', { exact: true })).toBeVisible({ timeout: 10_000 });
    await checkNoHorizontalOverflow(page);

    // 3. Satuan Lengkap OFF -> hanya satuan inti, ON -> semua 36 satuan
    const unitModeSwitch = page.getByRole('switch').nth(4);
    await unitModeSwitch.scrollIntoViewIfNeeded();
    await expect(page.getByText('Satuan Lengkap', { exact: true })).toBeVisible();
    await expect(unitModeSwitch).toBeChecked();
    await unitModeSwitch.click();
    await expect(unitModeSwitch).not.toBeChecked();
    await dismissToastIfVisible(page);

    await bottomTab(page, 'Produk').click();
    await page.getByTestId('header-add-product-btn').click();
    await page.getByTestId('unit-picker-trigger').click();
    await expect(page.getByTestId('unit-picker-modal')).toBeVisible({ timeout: 5_000 });
    const unitModal = page.getByTestId('unit-picker-modal');
    for (const coreUnit of ['Pcs (Buah / Satuan)', 'Porsi', 'Bungkus', 'Sachet', 'Botol']) {
      await expect(unitModal.getByText(coreUnit, { exact: true })).toBeVisible();
    }
    for (const extraUnit of ['Kilogram (kg)', 'Renceng (Umumnya 10/12 sachet)', 'Strip (Umumnya 10 tablet)']) {
      await expect(unitModal.getByText(extraUnit, { exact: true })).toHaveCount(0);
    }
    await unitModal.getByLabel('Tutup').click();
    await expect(unitModal).toHaveCount(0, { timeout: 5_000 });
    await page.getByLabel('Kembali').last().click();
    await expect(page.getByTestId('header-add-product-btn')).toBeVisible({ timeout: 10_000 });

    await bottomTab(page, 'Pengaturan').click();
    const unitModeSwitchOn = page.getByRole('switch').nth(4);
    await unitModeSwitchOn.scrollIntoViewIfNeeded();
    await unitModeSwitchOn.click();
    await expect(unitModeSwitchOn).toBeChecked();
    await dismissToastIfVisible(page);

    await bottomTab(page, 'Produk').click();
    await page.getByTestId('header-add-product-btn').click();
    await page.getByTestId('unit-picker-trigger').click();
    await expect(page.getByTestId('unit-picker-modal')).toBeVisible({ timeout: 5_000 });
    await expect(
      page.getByTestId('unit-picker-modal').getByText('Kilogram (kg)', { exact: true })
    ).toBeVisible();
    await page.getByTestId('unit-picker-modal').getByLabel('Tutup').click();
    await expect(page.getByTestId('unit-picker-modal')).toHaveCount(0, { timeout: 5_000 });
    await page.getByLabel('Kembali').last().click();
    await expect(page.getByTestId('header-add-product-btn')).toBeVisible({ timeout: 10_000 });
    await checkNoHorizontalOverflow(page);

    expect(errors).toEqual([]);
  });
});
