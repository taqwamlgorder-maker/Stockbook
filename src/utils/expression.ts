import {
  COUNT_COLUMNS,
  EMPTY_ENTRY,
  LIMITS,
  type CategoryEntry,
  type CategoryItem,
  type CountFieldKey,
  type DailyCountRecord,
  type StockInItem,
} from '../types/stock';

/**
 * Safely parses quick-sum batch expressions such as "36, 19, 11, 2" or "3 + 10 + 1"
 * into numeric sum and individual terms. Never uses eval().
 */
export function parseBatchExpression(raw: string): { value: number; terms: number[]; cleanExpr: string } {
  const sanitized = raw.slice(0, LIMITS.EXPR_MAX).replace(/[^0-9+,\s]/g, '');
  const matches = sanitized.match(/\d+/g);
  if (!matches || matches.length === 0) {
    return { value: 0, terms: [], cleanExpr: '' };
  }
  const terms = matches
    .map((m) => Number.parseInt(m, 10))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 1000000);
  const value = Math.min(
    terms.reduce((acc, n) => acc + n, 0),
    LIMITS.GRAND_TOTAL_MAX,
  );
  return {
    value,
    terms,
    cleanExpr: sanitized.trim(),
  };
}

export function getExprKey(field: CountFieldKey): keyof CategoryEntry {
  return `${field}Expr` as keyof CategoryEntry;
}

export function computeEntryWithField(
  current: CategoryEntry | undefined,
  field: CountFieldKey,
  rawExpr: string,
): CategoryEntry {
  const base: CategoryEntry = current ? { ...current } : { ...EMPTY_ENTRY };
  const trimmed = rawExpr.slice(0, LIMITS.EXPR_MAX).replace(/[^0-9+,\s]/g, '');
  const { value } = parseBatchExpression(trimmed);

  base[`${field}Expr` as const] = trimmed;
  base[field] = value;
  base.total = base.display + base.box + base.tray + base.transfer + base.repair;
  return base;
}

export function computeGrandTotal(
  entries: Record<string, CategoryEntry>,
  categories: CategoryItem[],
  stockIn?: StockInItem[],
): number {
  const codes = new Set<string>([
    ...categories.filter((c) => c.active).map((c) => c.code),
    ...Object.keys(entries),
  ]);
  let total = 0;
  for (const code of codes) {
    const e = entries[code];
    if (e) {
      total += Number(e.total) || 0;
    }
  }
  const stockInTotals = computeStockInTotals(stockIn);
  total += stockInTotals.total;
  return Math.min(Math.max(0, Math.round(total)), LIMITS.GRAND_TOTAL_MAX);
}

export function computeColumnTotals(
  entries: Record<string, CategoryEntry>,
  categories: CategoryItem[],
): Record<CountFieldKey | 'total', number> {
  const totals: Record<CountFieldKey | 'total', number> = {
    display: 0,
    box: 0,
    tray: 0,
    transfer: 0,
    repair: 0,
    total: 0,
  };
  const visible = categories.filter((c) => c.active);
  for (const cat of visible) {
    const e = entries[cat.code];
    if (!e) continue;
    for (const col of COUNT_COLUMNS) {
      totals[col.key] += Number(e[col.key]) || 0;
    }
    totals.total += Number(e.total) || 0;
  }
  return totals;
}

export function computeStockInTotals(items: StockInItem[] | undefined): {
  byCode: Record<string, number>;
  total: number;
} {
  const byCode: Record<string, number> = {};
  let total = 0;
  for (const item of items ?? []) {
    const qty = Number(item.qty) || 0;
    if (qty <= 0) continue;
    byCode[item.code] = (byCode[item.code] ?? 0) + qty;
    total += qty;
  }
  return { byCode, total };
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + deltaDays);
  return toDateKey(d);
}

export function getWeekdayName(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString('en-IN', { weekday: 'long' });
}

export function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-');
  if (!y || !m || !d) return dateKey;
  return `${d}/${m}/${y.slice(-2)}`;
}

export function formatFullDate(dateKey: string): string {
  return parseDateKey(dateKey).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function createEmptyRecord(dateKey: string, categories: CategoryItem[]): DailyCountRecord {
  const entries: Record<string, CategoryEntry> = {};
  for (const cat of categories) {
    entries[cat.code] = { ...EMPTY_ENTRY };
  }
  return {
    dateKey,
    dayLabel: getWeekdayName(dateKey),
    entries,
    odItems: [],
    stockIn: [],
    grandTotal: 0,
    notes: '',
    updatedAtMs: Date.now(),
  };
}

export function buildSummaryText(
  record: DailyCountRecord,
  categories: CategoryItem[],
  shopName: string,
  prevRecord?: DailyCountRecord | null,
): string {
  const title = shopName.trim() ? shopName.trim() : 'Taqwa Stock by AKTK';
  const lines: string[] = [
    `*${title} — Daily Stock Count*`,
    `Date: ${formatShortDate(record.dateKey)} (${record.dayLabel})`,
    '',
  ];

  const stockInTotals = computeStockInTotals(record.stockIn);
  const active = categories.filter((c) => c.active);
  for (const cat of active) {
    const e = record.entries[cat.code] ?? EMPTY_ENTRY;
    const prevTotal = prevRecord?.entries[cat.code]?.total;
    const prevIn = prevRecord ? computeStockInTotals(prevRecord.stockIn).byCode[cat.code] ?? 0 : 0;
    const inQty = stockInTotals.byCode[cat.code] ?? 0;
    const rowTotal = e.total + inQty;
    const prevRowTotal = prevRecord && typeof prevTotal === 'number' ? prevTotal + prevIn : null;
    const diffText =
      prevRowTotal !== null
        ? prevRowTotal - rowTotal === 0
          ? ' (=)'
          : prevRowTotal - rowTotal > 0
            ? ` (Sell ${prevRowTotal - rowTotal})`
            : ` (+${rowTotal - prevRowTotal})`
        : '';
    const parts: string[] = [];
    if (e.display > 0) parts.push(`Disp ${e.display}`);
    if (e.box > 0) parts.push(`Box ${e.box}`);
    if (e.tray > 0) parts.push(`Tray ${e.tray}`);
    if (e.transfer > 0) parts.push(`Trnf ${e.transfer}`);
    if (e.repair > 0) parts.push(`Rpr ${e.repair}`);
    if (inQty > 0) parts.push(`In ${inQty}`);
    lines.push(
      `${cat.code}: *${rowTotal}*${diffText}${parts.length ? `  [${parts.join(', ')}]` : ''}`,
    );
  }

  lines.push('');
  const grandTotal = computeGrandTotal(record.entries, active, record.stockIn);
  lines.push(`*Total: ${grandTotal}*`);

  if (record.stockIn && record.stockIn.length > 0) {
    lines.push('');
    lines.push(`*Stock In (+${stockInTotals.total})*`);
    for (const item of record.stockIn) {
      lines.push(`+${item.qty} ${item.code}${item.source ? ` — ${item.source}` : ''}`);
    }
  }

  if (record.odItems.length > 0) {
    lines.push('');
    lines.push('*OD.*');
    for (const item of record.odItems) {
      lines.push(`${item.checked ? '[x]' : '[ ]'} ${item.code} = ${item.qty || '0'}${item.note ? ` (${item.note})` : ''}`);
    }
  }

  if (record.notes.trim()) {
    lines.push('');
    lines.push(`Note: ${record.notes.trim()}`);
  }

  return lines.join('\n');
}

export function buildCsvContent(record: DailyCountRecord, categories: CategoryItem[]): string {
  const stockInTotals = computeStockInTotals(record.stockIn);
  const header = ['Date', 'Day', 'Code', 'Label', 'Display', 'Display Breakdown', 'Box', 'Box Breakdown', 'Tray', 'Tray Breakdown', 'Transfer', 'Transfer Breakdown', 'Repair', 'Repair Breakdown', 'Stock In', 'Total'];
  const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = categories
    .filter((c) => c.active)
    .map((cat) => {
      const e = record.entries[cat.code] ?? EMPTY_ENTRY;
      return [
        record.dateKey,
        record.dayLabel,
        cat.code,
        cat.label,
        e.display,
        e.displayExpr,
        e.box,
        e.boxExpr,
        e.tray,
        e.trayExpr,
        e.transfer,
        e.transferExpr,
        e.repair,
        e.repairExpr,
        stockInTotals.byCode[cat.code] ?? 0,
        e.total + (stockInTotals.byCode[cat.code] ?? 0),
      ]
        .map(escape)
        .join(',');
    });
  return [header.map(escape).join(','), ...rows].join('\n');
}

export function normalizeCategoryCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9_\-]/g, '')
    .slice(0, LIMITS.CATEGORY_CODE_MAX);
}
