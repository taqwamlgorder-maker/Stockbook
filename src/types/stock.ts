export type CountFieldKey = 'display' | 'box' | 'tray' | 'transfer' | 'repair';

export const COUNT_COLUMNS: { key: CountFieldKey; label: string; shortLabel: string }[] = [
  { key: 'display', label: 'Display', shortLabel: 'DISP' },
  { key: 'box', label: 'Box', shortLabel: 'BOX' },
  { key: 'tray', label: 'Tray', shortLabel: 'TRAY' },
  { key: 'transfer', label: 'Transfer', shortLabel: 'TRNF' },
  { key: 'repair', label: 'Repair', shortLabel: 'RPR' },
];

export const LIMITS = {
  UID_MAX: 128,
  DISPLAY_NAME_MAX: 100,
  EMAIL_MAX: 160,
  SHOP_NAME_MAX: 80,
  CATEGORY_COUNT_MAX: 30,
  CATEGORY_CODE_MAX: 12,
  CATEGORY_LABEL_MAX: 40,
  DAY_LABEL_MAX: 40,
  EXPR_MAX: 120,
  OD_ITEMS_MAX: 40,
  OD_NOTE_MAX: 80,
  STOCK_IN_MAX: 60,
  STOCK_IN_SOURCE_MAX: 60,
  NOTES_MAX: 500,
  GRAND_TOTAL_MAX: 10000000,
  DATE_KEY_REGEX: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
} as const;

export interface CategoryItem {
  code: string;
  label: string;
  active: boolean;
}

export interface CategoryEntry {
  displayExpr: string;
  boxExpr: string;
  trayExpr: string;
  transferExpr: string;
  repairExpr: string;
  display: number;
  box: number;
  tray: number;
  transfer: number;
  repair: number;
  total: number;
}

export interface OdItem {
  id: string;
  code: string;
  qty: string;
  note: string;
  checked: boolean;
}

export interface StockInItem {
  id: string;
  code: string;
  qtyExpr: string;
  qty: number;
  source: string;
}

export interface DailyCountRecord {
  dateKey: string;
  dayLabel: string;
  entries: Record<string, CategoryEntry>;
  odItems: OdItem[];
  stockIn: StockInItem[];
  grandTotal: number;
  notes: string;
  updatedAtMs: number;
}

export interface CategorySettingsData {
  shopName: string;
  items: CategoryItem[];
}

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  { code: 'NS', label: 'Necklace Set', active: true },
  { code: 'ER', label: 'Earrings', active: true },
  { code: 'BD', label: 'BD', active: true },
  { code: 'BL', label: 'BL', active: true },
  { code: 'MT', label: 'MT', active: true },
  { code: 'NT', label: 'NT', active: true },
];

export const DEFAULT_ORDER_CODES: string[] = [
  'NS',
  'BD',
  'ER',
  'TP',
  'LFR',
  'CH',
  'GT',
  'GR',
  'MS',
  'PS',
  'CP',
  'VB',
  'BL',
  'KC',
  'JK',
  'BB',
  'BA',
  'MT',
  'NT',
  'BCH',
  'MNK',
];

export const EMPTY_ENTRY: CategoryEntry = {
  displayExpr: '',
  boxExpr: '',
  trayExpr: '',
  transferExpr: '',
  repairExpr: '',
  display: 0,
  box: 0,
  tray: 0,
  transfer: 0,
  repair: 0,
  total: 0,
};

/**
 * Sample entry copied directly from the user's attached 19/12/26 Saturday notebook page.
 * Never auto-seeded on mount — only loaded when the user clicks "Load 19/12/26 Sample".
 */
export const NOTEBOOK_SAMPLE_DATE = '2026-12-19';

export const NOTEBOOK_SAMPLE_RECORD: DailyCountRecord = {
  dateKey: NOTEBOOK_SAMPLE_DATE,
  dayLabel: 'Saturday',
  entries: {
    NS: {
      displayExpr: '36, 19, 11, 2',
      boxExpr: '3 + 1',
      trayExpr: '3',
      transferExpr: '',
      repairExpr: '1',
      display: 68,
      box: 4,
      tray: 3,
      transfer: 0,
      repair: 1,
      total: 76,
    },
    ER: {
      displayExpr: '36, 19, 11, 2',
      boxExpr: '3 + 10 + 1',
      trayExpr: '3 + 91',
      transferExpr: '',
      repairExpr: '2',
      display: 68,
      box: 14,
      tray: 94,
      transfer: 0,
      repair: 2,
      total: 178,
    },
    BD: {
      displayExpr: '134',
      boxExpr: '',
      trayExpr: '',
      transferExpr: '',
      repairExpr: '',
      display: 134,
      box: 0,
      tray: 0,
      transfer: 0,
      repair: 0,
      total: 134,
    },
    BL: {
      displayExpr: '17 + 6',
      boxExpr: '10',
      trayExpr: '',
      transferExpr: '1',
      repairExpr: '',
      display: 23,
      box: 10,
      tray: 0,
      transfer: 1,
      repair: 0,
      total: 34,
    },
    MT: {
      displayExpr: '10',
      boxExpr: '',
      trayExpr: '',
      transferExpr: '8',
      repairExpr: '',
      display: 10,
      box: 0,
      tray: 0,
      transfer: 8,
      repair: 0,
      total: 18,
    },
    NT: {
      displayExpr: '10',
      boxExpr: '5',
      trayExpr: '',
      transferExpr: '15',
      repairExpr: '',
      display: 10,
      box: 5,
      tray: 0,
      transfer: 15,
      repair: 0,
      total: 30,
    },
  },
  odItems: [
    { id: 'od-1', code: 'NS', qty: '00', note: '', checked: false },
    { id: 'od-2', code: 'ER', qty: '1', note: '', checked: true },
    { id: 'od-3', code: 'BD', qty: '2', note: '', checked: false },
    { id: 'od-4', code: 'NP', qty: '1', note: '', checked: true },
    { id: 'od-5', code: 'CP', qty: '1', note: '', checked: true },
    { id: 'od-6', code: 'MT', qty: '1', note: '', checked: false },
  ],
  stockIn: [],
  grandTotal: 470,
  notes: 'Loaded from 19/12/26 notebook page',
  updatedAtMs: Date.now(),
};
