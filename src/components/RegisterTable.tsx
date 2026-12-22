import {
  COUNT_COLUMNS,
  EMPTY_ENTRY,
  type CategoryEntry,
  type CategoryItem,
  type CountFieldKey,
  type DailyCountRecord,
} from '../types/stock';
import { computeColumnTotals, computeStockInTotals, parseBatchExpression } from '../utils/expression';

interface RegisterTableProps {
  categories: CategoryItem[];
  record: DailyCountRecord;
  prevRecord: DailyCountRecord | null;
  focusedCell?: { code: string; field: CountFieldKey | 'in' } | null;
  onCellTap: (code: string, field: CountFieldKey | 'in') => void;
}

export function RegisterTable({
  categories,
  record,
  prevRecord,
  focusedCell,
  onCellTap,
}: RegisterTableProps) {
  const activeCategories = categories.filter((c) => c.active);
  const colTotals = computeColumnTotals(record.entries, activeCategories);
  const stockInTotals = computeStockInTotals(record.stockIn);

  const hasRowCount = (entry: CategoryEntry, inQty: number) =>
    inQty > 0 ||
    entry.total > 0 ||
    entry.displayExpr.trim().length > 0 ||
    entry.boxExpr.trim().length > 0 ||
    entry.trayExpr.trim().length > 0 ||
    entry.transferExpr.trim().length > 0 ||
    entry.repairExpr.trim().length > 0;

  const renderCell = (entry: CategoryEntry, code: string, field: CountFieldKey) => {
    const expr = entry[`${field}Expr` as const];
    const parsed = parseBatchExpression(expr);
    const hasMulti = parsed.terms.length > 1;
    const isFocused = focusedCell?.code === code && focusedCell?.field === field;

    if (field === 'tray') {
      const displayVal = parseBatchExpression(entry.displayExpr).value;
      const trayVal = parsed.value;
      const combined = displayVal + trayVal;
      const isEmpty = trayVal === 0 && displayVal === 0 && !expr.trim();

      return (
        <td key={field} className="p-1 sm:p-1.5 align-middle border-b border-[#E9E5F5]">
          <button
            type="button"
            onClick={() => onCellTap(code, field)}
            data-cell-key={`${code}:${field}`}
            className={`w-full min-h-[58px] sm:min-h-[62px] px-2.5 py-2 rounded-lg text-right flex flex-col justify-center items-end transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
              isFocused
                ? 'ring-2 ring-[#7C3AED] bg-[#F5F3FF] text-[#1E1B4B]'
                : isEmpty
                  ? 'text-[#9CA3AF] hover:bg-[#F3F4F6]'
                  : 'bg-[#F5F3FF]/60 text-[#1E1B4B] hover:bg-[#EDE9FE]/60'
            }`}
            aria-label={`Edit ${code} tray, tray count ${trayVal}, display plus tray ${combined}`}
          >
            <span className="font-mono tabular-nums text-lg sm:text-xl font-bold leading-tight">
              {isEmpty ? '—' : trayVal}
            </span>
            {!isEmpty && (displayVal > 0 || hasMulti) && (
              <span className="font-mono tabular-nums text-[11px] font-bold leading-tight text-[#6D28D9] truncate max-w-full mt-0.5">
                {displayVal > 0 && hasMulti
                  ? `${parsed.terms.join('+')} · D+T ${combined}`
                  : displayVal > 0
                    ? `D+T ${combined}`
                    : parsed.terms.join('+')}
              </span>
            )}
          </button>
        </td>
      );
    }

    const isEmpty = parsed.value === 0 && !expr.trim();

    return (
      <td key={field} className="p-1 sm:p-1.5 align-middle border-b border-[#E9E5F5]">
        <button
          type="button"
          onClick={() => onCellTap(code, field)}
          data-cell-key={`${code}:${field}`}
          className={`w-full min-h-[58px] sm:min-h-[62px] px-2.5 py-2 rounded-lg text-right flex flex-col justify-center items-end transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
            isFocused
              ? 'ring-2 ring-[#7C3AED] bg-[#F5F3FF] text-[#1E1B4B]'
              : isEmpty
                ? 'text-[#9CA3AF] hover:bg-[#F3F4F6]'
                : 'bg-white text-[#1E1B4B] hover:bg-[#F5F3FF]'
          }`}
          aria-label={`Edit ${code} ${field}, current value ${parsed.value}`}
        >
          <span className="font-mono tabular-nums text-lg sm:text-xl font-bold leading-tight">
            {isEmpty ? '—' : parsed.value}
          </span>
          {hasMulti && (
            <span className="font-mono tabular-nums text-xs font-bold leading-tight text-[#5B5675] truncate max-w-full mt-0.5">
              {parsed.terms.join('+')}
            </span>
          )}
        </button>
      </td>
    );
  };

  return (
    <div className="bg-white border border-[#E9E5F5] rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(76,29,149,0.06)]">
      <div className="overflow-x-auto" data-scroll-table="true">
        <table className="w-full min-w-[700px] border-collapse">
          <thead>
            <tr className="bg-[#FAFAFF] border-b border-[#E9E5F5]">
              <th className="sticky left-0 z-10 bg-[#FAFAFF] text-left px-4 py-3.5 text-sm font-bold text-[#1E1B4B] tracking-wide whitespace-nowrap">
                Item
              </th>
              {COUNT_COLUMNS.map((col) => (
                <th
                  key={col.key}
                  className="text-right px-3 py-3.5 text-sm font-bold text-[#1E1B4B] tracking-wide whitespace-nowrap"
                >
                  {col.label}
                </th>
              ))}
              <th className="text-right px-3 py-3.5 text-sm font-bold text-[#047857] tracking-wide whitespace-nowrap">
                In
              </th>
              <th className="text-right px-4 py-3.5 text-sm font-bold text-[#1E1B4B] bg-[#F5F3FF] tracking-wide whitespace-nowrap">
                Total
              </th>
              {prevRecord && (
                <th className="text-right px-3 py-3.5 text-sm font-bold text-[#7C3AED] tracking-wide whitespace-nowrap">
                  Sell
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {activeCategories.map((cat) => {
              const entry = record.entries[cat.code] ?? EMPTY_ENTRY;
              const prevEntryTotal = prevRecord?.entries[cat.code]?.total;
              const prevInQty = prevRecord ? computeStockInTotals(prevRecord.stockIn).byCode[cat.code] ?? 0 : 0;
              const inQty = stockInTotals.byCode[cat.code] ?? 0;
              const rowTotal = entry.total + inQty;
              const hasPrev = prevRecord && typeof prevEntryTotal === 'number';
              const hasToday = hasRowCount(entry, inQty);
              const sold = hasPrev ? (prevEntryTotal + prevInQty) - rowTotal : 0;

              return (
                <tr key={cat.code} className="group hover:bg-[#FAFBFD] transition-colors">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-white group-hover:bg-[#FAFBFD] text-left px-4 py-2.5 border-b border-[#E9E5F5] whitespace-nowrap transition-colors"
                  >
                    <div className="font-mono text-base sm:text-lg font-bold text-[#1E1B4B]">
                      {cat.code}
                    </div>
                    {cat.label && cat.label !== cat.code && (
                      <div className="text-xs font-bold text-[#5B5675] truncate max-w-[120px]">
                        {cat.label}
                      </div>
                    )}
                  </th>
                  {COUNT_COLUMNS.map((col) => renderCell(entry, cat.code, col.key))}
                  <td className="p-1 sm:p-1.5 align-middle border-b border-[#E9E5F5]">
                    <button
                      type="button"
                      onClick={() => onCellTap(cat.code, 'in')}
                      data-cell-key={`${cat.code}:in`}
                      className={`w-full min-h-[58px] sm:min-h-[62px] px-2.5 py-2 rounded-lg text-right flex flex-col justify-center items-end transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857] ${
                        focusedCell?.code === cat.code && focusedCell?.field === 'in'
                          ? 'ring-2 ring-[#7C3AED] bg-[#F5F3FF] text-[#047857]'
                          : inQty > 0
                            ? 'bg-white text-[#047857] hover:bg-[#ECFDF5]'
                            : 'text-[#9CA3AF] hover:bg-[#F3F4F6]'
                      }`}
                      aria-label={`Edit ${cat.code} stock in, current value ${inQty}`}
                    >
                      <span className="font-mono tabular-nums text-base sm:text-lg font-bold leading-tight">
                        {inQty > 0 ? `+${inQty}` : '—'}
                      </span>
                    </button>
                  </td>
                  <td className="text-right px-4 py-2.5 border-b border-[#E9E5F5] bg-[#F5F3FF]/70 font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#1E1B4B] whitespace-nowrap">
                    {rowTotal}
                  </td>
                  {prevRecord && (
                    <td
                      className={`text-right px-3 py-2.5 border-b border-[#E9E5F5] font-mono tabular-nums text-base sm:text-lg font-bold whitespace-nowrap ${
                        !hasToday || !hasPrev
                          ? 'text-[#9CA3AF]'
                          : sold === 0
                            ? 'text-[#5B5675]'
                            : sold > 0
                              ? 'text-[#7C3AED]'
                              : 'text-[#047857]'
                      }`}
                    >
                      {!hasToday || !hasPrev
                        ? '—'
                        : sold === 0
                          ? '0'
                          : sold > 0
                            ? sold
                            : `+${Math.abs(sold)}`}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-[#FAFAFF] font-mono tabular-nums">
              <th
                scope="row"
                className="sticky left-0 z-10 bg-[#FAFAFF] text-left px-4 py-4 text-sm font-bold text-[#1E1B4B] whitespace-nowrap"
              >
                Grand Total
              </th>
              {COUNT_COLUMNS.map((col) => {
                if (col.key === 'tray') {
                  return (
                    <td
                      key={col.key}
                      className="text-right px-3 py-4 whitespace-nowrap bg-[#F5F3FF]/60"
                    >
                      <div className="text-lg sm:text-xl font-bold text-[#1E1B4B] leading-tight">
                        {colTotals.tray}
                      </div>
                      <div className="text-[11px] font-bold text-[#6D28D9] leading-tight mt-0.5">
                        D+T {colTotals.display + colTotals.tray}
                      </div>
                    </td>
                  );
                }
                return (
                  <td
                    key={col.key}
                    className="text-right px-3 py-4 text-lg sm:text-xl font-bold text-[#1E1B4B] whitespace-nowrap"
                  >
                    {colTotals[col.key]}
                  </td>
                );
              })}
              <td className="text-right px-3 py-4 text-lg sm:text-xl font-bold text-[#047857] whitespace-nowrap">
                {stockInTotals.total > 0 ? `+${stockInTotals.total}` : '0'}
              </td>
              <td className="text-right px-4 py-4 text-2xl sm:text-3xl font-bold text-[#6D28D9] bg-[#F5F3FF] whitespace-nowrap">
                {colTotals.total + stockInTotals.total}
              </td>
              {prevRecord && (() => {
                const todayHasAny = activeCategories.some((cat) =>
                  hasRowCount(record.entries[cat.code] ?? EMPTY_ENTRY, stockInTotals.byCode[cat.code] ?? 0),
                );
                const grandSold = prevRecord.grandTotal - (colTotals.total + stockInTotals.total);
                return (
                  <td
                    className={`text-right px-3 py-4 text-lg sm:text-xl font-bold whitespace-nowrap ${
                      !todayHasAny
                        ? 'text-[#9CA3AF]'
                        : grandSold === 0
                          ? 'text-[#5B5675]'
                          : grandSold > 0
                            ? 'text-[#7C3AED]'
                            : 'text-[#047857]'
                    }`}
                  >
                    {!todayHasAny
                      ? '—'
                      : grandSold === 0
                        ? '0'
                        : grandSold > 0
                          ? grandSold
                          : `+${Math.abs(grandSold)}`}
                  </td>
                );
              })()}
            </tr>
          </tfoot>
        </table>
      </div>

      {prevRecord && (
        <div className="px-4 py-2.5 border-t border-[#E9E5F5] flex justify-end text-sm font-bold text-[#5B5675]">
          <span className="font-mono tabular-nums">
            Previous ({prevRecord.dateKey.slice(5)}): {prevRecord.grandTotal}
          </span>
        </div>
      )}
    </div>
  );
}
