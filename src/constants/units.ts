import type { UnitType } from '../types/models';

export type UnitGroup = 'umum' | 'grosir' | 'apotek' | 'timbang';

export interface UnitDefinition {
  value: UnitType;
  label: string;
  shortLabel: string;
  group: UnitGroup;
  groupLabel: string;
  isDecimal: boolean;
  isPackUnit: boolean;
  defaultPackQty: number;
  subUnitLabel: string;
  quickAmounts: number[];
  calcHint: string;
}

export const UNIT_GROUP_LABELS: Record<UnitGroup, string> = {
  umum: 'Umum & Eceran',
  grosir: 'Grosir & Kemasan',
  apotek: 'Apotek & Obat',
  timbang: 'Timbang & Ukur (Desimal)',
};

export const UNIT_DEFINITIONS: UnitDefinition[] = [
  // Umum & Eceran (Satuan bulat 1x tap)
  {
    value: 'pcs',
    label: 'Pcs (Buah / Satuan)',
    shortLabel: 'pcs',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'pcs',
    quickAmounts: [1, 2, 5, 10],
    calcHint: 'Harga dihitung per 1 buah/satuan.',
  },
  {
    value: 'porsi',
    label: 'Porsi',
    shortLabel: 'porsi',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'porsi',
    quickAmounts: [1, 2, 3, 5],
    calcHint: 'Harga dihitung per 1 porsi makanan.',
  },
  {
    value: 'bungkus',
    label: 'Bungkus',
    shortLabel: 'bks',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'bungkus',
    quickAmounts: [1, 2, 5, 10],
    calcHint: 'Harga dihitung per 1 bungkus.',
  },
  {
    value: 'sachet',
    label: 'Sachet',
    shortLabel: 'sachet',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'sachet',
    quickAmounts: [1, 2, 5, 10],
    calcHint: 'Harga dihitung per 1 sachet eceran.',
  },
  {
    value: 'botol',
    label: 'Botol',
    shortLabel: 'btl',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'botol',
    quickAmounts: [1, 2, 6, 12],
    calcHint: 'Harga dihitung per 1 botol.',
  },
  {
    value: 'kaleng',
    label: 'Kaleng',
    shortLabel: 'klg',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'kaleng',
    quickAmounts: [1, 2, 6, 12],
    calcHint: 'Harga dihitung per 1 kaleng.',
  },
  {
    value: 'cup',
    label: 'Cup',
    shortLabel: 'cup',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'cup',
    quickAmounts: [1, 2, 3, 5],
    calcHint: 'Harga dihitung per 1 cup minuman.',
  },
  {
    value: 'gelas',
    label: 'Gelas',
    shortLabel: 'gelas',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'gelas',
    quickAmounts: [1, 2, 3, 5],
    calcHint: 'Harga dihitung per 1 gelas.',
  },
  {
    value: 'potong',
    label: 'Potong',
    shortLabel: 'ptg',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'potong',
    quickAmounts: [1, 2, 3, 5],
    calcHint: 'Harga dihitung per 1 potong.',
  },
  {
    value: 'lembar',
    label: 'Lembar',
    shortLabel: 'lbr',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'lembar',
    quickAmounts: [1, 5, 10, 50],
    calcHint: 'Harga dihitung per 1 lembar.',
  },
  {
    value: 'pasang',
    label: 'Pasang',
    shortLabel: 'psg',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'pasang',
    quickAmounts: [1, 2, 3, 6],
    calcHint: 'Harga dihitung per 1 pasang (sepatu/kaos kaki/sarung tangan).',
  },
  {
    value: 'set',
    label: 'Set',
    shortLabel: 'set',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'set',
    quickAmounts: [1, 2, 3, 5],
    calcHint: 'Harga dihitung per 1 set lengkap.',
  },
  {
    value: 'ikat',
    label: 'Ikat',
    shortLabel: 'ikat',
    group: 'umum',
    groupLabel: UNIT_GROUP_LABELS.umum,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'ikat',
    quickAmounts: [1, 2, 3, 5],
    calcHint: 'Harga dihitung per 1 ikat (sayur/bumbu).',
  },

  // Grosir & Kemasan (Punya isi per satuan untuk hitung harga per pcs/sachet)
  {
    value: 'renceng',
    label: 'Renceng (Umumnya 10/12 sachet)',
    shortLabel: 'renceng',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 10,
    subUnitLabel: 'sachet',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 renceng berisi 10 atau 12 sachet. Harga per sachet = Harga renceng / isi.',
  },
  {
    value: 'pak',
    label: 'Pak / Pack',
    shortLabel: 'pak',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 10,
    subUnitLabel: 'pcs',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 pak berisi beberapa pcs/bungkus (mis. 5, 10, atau 20).',
  },
  {
    value: 'lusin',
    label: 'Lusin (12 pcs)',
    shortLabel: 'lusin',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 12,
    subUnitLabel: 'pcs',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 lusin = 12 pcs. Harga per pcs = Harga lusin / 12.',
  },
  {
    value: 'kodi',
    label: 'Kodi (20 pcs)',
    shortLabel: 'kodi',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 20,
    subUnitLabel: 'pcs',
    quickAmounts: [1, 2, 3, 5],
    calcHint: '1 kodi = 20 pcs (pakaian/tekstil). Harga per pcs = Harga kodi / 20.',
  },
  {
    value: 'gross',
    label: 'Gross (144 pcs / 12 lusin)',
    shortLabel: 'gross',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 144,
    subUnitLabel: 'pcs',
    quickAmounts: [1, 2, 3, 5],
    calcHint: '1 gross = 144 pcs (12 lusin). Harga per pcs = Harga gross / 144.',
  },
  {
    value: 'dus',
    label: 'Dus (Umumnya 24/40 pcs)',
    shortLabel: 'dus',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 24,
    subUnitLabel: 'pcs',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 dus berisi sesuai kemasan pabrik (mis. 24 botol atau 40 bungkus).',
  },
  {
    value: 'karton',
    label: 'Karton',
    shortLabel: 'karton',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 24,
    subUnitLabel: 'pcs',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 karton berisi beberapa pcs/kemasan. Harga per pcs = Harga karton / isi.',
  },
  {
    value: 'box',
    label: 'Box / Kotak',
    shortLabel: 'box',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 10,
    subUnitLabel: 'pcs',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 box/kotak berisi sesuai jumlah isi di dalam kotak.',
  },
  {
    value: 'slop',
    label: 'Slop (Umumnya 10 bungkus)',
    shortLabel: 'slop',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 10,
    subUnitLabel: 'bungkus',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 slop umumnya berisi 10 bungkus/pak.',
  },
  {
    value: 'bal',
    label: 'Bal',
    shortLabel: 'bal',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 10,
    subUnitLabel: 'pak',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 bal berisi beberapa pak/slop kemasan grosir.',
  },
  {
    value: 'karung',
    label: 'Karung (Umumnya 25/50 kg)',
    shortLabel: 'karung',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 25,
    subUnitLabel: 'kg',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 karung beras/gula/tepung umumnya 5, 10, 25, atau 50 kg.',
  },
  {
    value: 'tray',
    label: 'Tray / Papan (Umumnya 30 butir)',
    shortLabel: 'tray',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 30,
    subUnitLabel: 'butir',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 tray telur umumnya berisi 30 butir.',
  },
  {
    value: 'roll',
    label: 'Roll / Gulung',
    shortLabel: 'roll',
    group: 'grosir',
    groupLabel: UNIT_GROUP_LABELS.grosir,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 10,
    subUnitLabel: 'meter',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 roll kain/kabel/plastik berisi panjang meter tertentu.',
  },

  // Apotek & Obat
  {
    value: 'strip',
    label: 'Strip (Umumnya 10 tablet)',
    shortLabel: 'strip',
    group: 'apotek',
    groupLabel: UNIT_GROUP_LABELS.apotek,
    isDecimal: false,
    isPackUnit: true,
    defaultPackQty: 10,
    subUnitLabel: 'tablet',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 strip obat umumnya berisi 4, 6, atau 10 tablet/kapsul.',
  },
  {
    value: 'tablet',
    label: 'Tablet',
    shortLabel: 'tab',
    group: 'apotek',
    groupLabel: UNIT_GROUP_LABELS.apotek,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'tablet',
    quickAmounts: [1, 2, 4, 10],
    calcHint: 'Harga dihitung per 1 tablet eceran.',
  },
  {
    value: 'kapsul',
    label: 'Kapsul',
    shortLabel: 'kapsul',
    group: 'apotek',
    groupLabel: UNIT_GROUP_LABELS.apotek,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'kapsul',
    quickAmounts: [1, 2, 4, 10],
    calcHint: 'Harga dihitung per 1 kapsul eceran.',
  },
  {
    value: 'tube',
    label: 'Tube',
    shortLabel: 'tube',
    group: 'apotek',
    groupLabel: UNIT_GROUP_LABELS.apotek,
    isDecimal: false,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'tube',
    quickAmounts: [1, 2, 3, 5],
    calcHint: 'Harga dihitung per 1 tube salep/krim.',
  },

  // Timbang & Ukur (Desimal / Numpad)
  {
    value: 'kg',
    label: 'Kilogram (kg)',
    shortLabel: 'kg',
    group: 'timbang',
    groupLabel: UNIT_GROUP_LABELS.timbang,
    isDecimal: true,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'kg',
    quickAmounts: [0.25, 0.5, 1, 2],
    calcHint: 'Mendukung desimal (0.25 kg, 0.5 kg, 1.5 kg). Subtotal dibulatkan ke rupiah terdekat.',
  },
  {
    value: 'gram',
    label: 'Gram (gr)',
    shortLabel: 'gr',
    group: 'timbang',
    groupLabel: UNIT_GROUP_LABELS.timbang,
    isDecimal: true,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'gram',
    quickAmounts: [100, 250, 500, 1000],
    calcHint: '1 kg = 1.000 gram. Masukkan harga per gram atau gunakan input berat di kasir.',
  },
  {
    value: 'ons',
    label: 'Ons (100 gram)',
    shortLabel: 'ons',
    group: 'timbang',
    groupLabel: UNIT_GROUP_LABELS.timbang,
    isDecimal: true,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'ons',
    quickAmounts: [1, 2, 5, 10],
    calcHint: '1 ons = 100 gram (10 ons = 1 kg). Mendukung angka desimal.',
  },
  {
    value: 'liter',
    label: 'Liter (L)',
    shortLabel: 'liter',
    group: 'timbang',
    groupLabel: UNIT_GROUP_LABELS.timbang,
    isDecimal: true,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'liter',
    quickAmounts: [0.25, 0.5, 1, 2],
    calcHint: 'Mendukung desimal (0.25 L, 0.5 L, 1.5 L) untuk cairan/minyak curah.',
  },
  {
    value: 'ml',
    label: 'Mililiter (ml)',
    shortLabel: 'ml',
    group: 'timbang',
    groupLabel: UNIT_GROUP_LABELS.timbang,
    isDecimal: true,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'ml',
    quickAmounts: [100, 250, 500, 1000],
    calcHint: '1 liter = 1.000 ml. Mendukung takaran cairan presisi.',
  },
  {
    value: 'meter',
    label: 'Meter (m)',
    shortLabel: 'm',
    group: 'timbang',
    groupLabel: UNIT_GROUP_LABELS.timbang,
    isDecimal: true,
    isPackUnit: false,
    defaultPackQty: 1,
    subUnitLabel: 'meter',
    quickAmounts: [0.5, 1, 2, 5],
    calcHint: 'Mendukung desimal (0.5 m, 1.25 m) untuk kain, kabel, atau selang.',
  },
];

const UNIT_MAP = new Map<UnitType, UnitDefinition>(
  UNIT_DEFINITIONS.map((def) => [def.value, def])
);

export function getUnitDefinition(unitType: string | null | undefined): UnitDefinition {
  if (unitType && UNIT_MAP.has(unitType as UnitType)) {
    return UNIT_MAP.get(unitType as UnitType)!;
  }
  return UNIT_DEFINITIONS[0];
}

export function isDecimalUnit(unitType: string | null | undefined): boolean {
  return getUnitDefinition(unitType).isDecimal;
}

export function isPackUnit(unitType: string | null | undefined): boolean {
  return getUnitDefinition(unitType).isPackUnit;
}

export function formatUnitShort(unitType: string | null | undefined): string {
  return getUnitDefinition(unitType).shortLabel;
}

/**
 * Satuan inti yang selalu tampil, bahkan saat mode satuan lengkap dimatikan.
 * Dipilih dari satuan yang paling sering dipakai warung, kedai, dan toko kelontong
 * supaya form produk tetap ringkas untuk pengguna yang tidak butuh grosir/apotek/timbang.
 */
const CORE_UNIT_VALUES: ReadonlySet<UnitType> = new Set<UnitType>([
  'pcs',
  'porsi',
  'bungkus',
  'sachet',
  'botol',
  'dus',
]);

export function getAvailableUnits(enableAllUnits: boolean): UnitDefinition[] {
  if (enableAllUnits) {
    return UNIT_DEFINITIONS;
  }
  return UNIT_DEFINITIONS.filter((u) => CORE_UNIT_VALUES.has(u.value));
}

export function calculatePackBreakdown(
  costPrice: number,
  sellPrice: number,
  packQty: number
): {
  costPerSubUnit: number;
  sellPerSubUnit: number;
  profitPerSubUnit: number;
} {
  const safePack = Number.isFinite(packQty) && packQty > 0 ? packQty : 1;
  const costPerSubUnit = costPrice > 0 ? Math.round(costPrice / safePack) : 0;
  const sellPerSubUnit = sellPrice > 0 ? Math.round(sellPrice / safePack) : 0;
  return {
    costPerSubUnit,
    sellPerSubUnit,
    profitPerSubUnit: sellPerSubUnit - costPerSubUnit,
  };
}
