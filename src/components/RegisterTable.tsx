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
  onCellTap: (code: string, field: CountFieldKey | 'in') => void;
}

export function RegisterTable({
  categories,
  record,
  prevRecord,
  onCellTap,
}: RegisterTableProps) {
  const activeCategories = categories.filter((c) => c.active);
  const colTotals = computeColumnTotals(record.entries, activeCategories);
  const stockInTotals = computeStockInTotals(record.stockIn);

  const renderCell = (entry: CategoryEntry, code: string, field: CountFieldKey) => {
    const expr = entry[`${field}Expr` as const];
    const parsed = parseBatchExpression(expr);
    const hasMulti = parsed.terms.length > 1;

    if (field === 'tray') {
      const displayVal = parseBatchExpression(entry.displayExpr).value;
      const trayVal = parsed.value;
      const combined = displayVal + trayVal;
      const isEmpty = trayVal === 0 && displayVal === 0 && !expr.trim();

      return (
        <td key={field} className="p-1 sm:p-1.5 align-middle border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => onCellTap(code, field)}
            className={`w-full min-h-[58px] sm:min-h-[62px] px-2.5 py-2 rounded-lg text-right flex flex-col justify-center items-end transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
              isEmpty
                ? 'text-[#9CA3AF] hover:bg-[#F3F4F6]'
                : 'bg-[#EFF6FF]/60 text-[#0F172A] hover:bg-[#DBEAFE]/60'
            }`}
            aria-label={`Edit ${code} tray, tray count ${trayVal}, display plus tray ${combined}`}
          >
            <span className="font-mono tabular-nums text-lg sm:text-xl font-bold leading-tight">
              {isEmpty ? '—' : trayVal}
            </span>
            {!isEmpty && (displayVal > 0 || hasMulti) && (
              <span className="font-mono tabular-nums text-[11px] font-bold leading-tight text-[#1E40AF] truncate max-w-full mt-0.5">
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
      <td key={field} className="p-1 sm:p-1.5 align-middle border-b border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => onCellTap(code, field)}
          className={`w-full min-h-[58px] sm:min-h-[62px] px-2.5 py-2 rounded-lg text-right flex flex-col justify-center items-end transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
            isEmpty
              ? 'text-[#9CA3AF] hover:bg-[#F3F4F6]'
              : 'bg-white text-[#0F172A] hover:bg-[#EFF6FF]'
          }`}
          aria-label={`Edit ${code} ${field}, current value ${parsed.value}`}
        >
          <span className="font-mono tabular-nums text-lg sm:text-xl font-bold leading-tight">
            {isEmpty ? '—' : parsed.value}
          </span>
          {hasMulti && (
            <span className="font-mono tabular-nums text-xs font-bold leading-tight text-[#475569] truncate max-w-full mt-0.5">
              {parsed.terms.join('+')}
            </span>
          )}
        </button>
      </td>
    );
  };

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[700px] border-collapse">
          <thead>
            <tr className="bg-[#F1F5F9] border-b border-[#E2E8F0]">
              <th className="sticky left-0 z-10 bg-[#F1F5F9] text-left px-4 py-3.5 text-sm font-bold text-[#0F172A] tracking-wide whitespace-nowrap">
                Item
              </th>
              {COUNT_COLUMNS.map((col) => (
                <th
                  key={col.key}
                  className="text-right px-3 py-3.5 text-sm font-bold text-[#0F172A] tracking-wide whitespace-nowrap"
                >
                  {col.label}
                </th>
              ))}
              <th className="text-right px-3 py-3.5 text-sm font-bold text-[#047857] tracking-wide whitespace-nowrap">
                In
              </th>
              <th className="text-right px-4 py-3.5 text-sm font-bold text-[#0F172A] bg-[#EFF6FF] tracking-wide whitespace-nowrap">
                Total
              </th>
              {prevRecord && (
                <th className="text-right px-3 py-3.5 text-sm font-bold text-[#0F172A] tracking-wide whitespace-nowrap">
                  Diff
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
              const diff = hasPrev ? rowTotal - (prevEntryTotal + prevInQty) : 0;

              return (
                <tr key={cat.code} className="group hover:bg-[#FAFBFD] transition-colors">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-white group-hover:bg-[#FAFBFD] text-left px-4 py-2.5 border-b border-[#E2E8F0] whitespace-nowrap transition-colors"
                  >
                    <div className="font-mono text-base sm:text-lg font-bold text-[#0F172A]">
                      {cat.code}
                    </div>
                    {cat.label && cat.label !== cat.code && (
                      <div className="text-xs font-bold text-[#475569] truncate max-w-[120px]">
                        {cat.label}
                      </div>
                    )}
                  </th>
                  {COUNT_COLUMNS.map((col) => renderCell(entry, cat.code, col.key))}
                  <td className="p-1 sm:p-1.5 align-middle border-b border-[#E2E8F0]">
                    <button
                      type="button"
                      onClick={() => onCellTap(cat.code, 'in')}
                      className={`w-full min-h-[58px] sm:min-h-[62px] px-2.5 py-2 rounded-lg text-right flex flex-col justify-center items-end transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857] ${
                        inQty > 0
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
                  <td className="text-right px-4 py-2.5 border-b border-[#E2E8F0] bg-[#EFF6FF]/70 font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#0F172A] whitespace-nowrap">
                    {rowTotal}
                  </td>
                  {prevRecord && (
                    <td
                      className={`text-right px-3 py-2.5 border-b border-[#E2E8F0] font-mono tabular-nums text-sm sm:text-base font-bold whitespace-nowrap ${
                        diff === 0
                          ? 'text-[#475569]'
                          : diff > 0
                            ? 'text-[#047857]'
                            : 'text-[#B91C1C]'
                      }`}
                    >
                      {diff === 0 ? '=' : diff > 0 ? `+${diff}` : diff}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-[#F1F5F9] font-mono tabular-nums">
              <th
                scope="row"
                className="sticky left-0 z-10 bg-[#F1F5F9] text-left px-4 py-4 text-sm font-bold text-[#0F172A] whitespace-nowrap"
              >
                Grand Total
              </th>
              {COUNT_COLUMNS.map((col) => {
                if (col.key === 'tray') {
                  return (
                    <td
                      key={col.key}
                      className="text-right px-3 py-4 whitespace-nowrap bg-[#EFF6FF]/60"
                    >
                      <div className="text-lg sm:text-xl font-bold text-[#0F172A] leading-tight">
                        {colTotals.tray}
                      </div>
                      <div className="text-[11px] font-bold text-[#1E40AF] leading-tight mt-0.5">
                        D+T {colTotals.display + colTotals.tray}
                      </div>
                    </td>
                  );
                }
                return (
                  <td
                    key={col.key}
                    className="text-right px-3 py-4 text-lg sm:text-xl font-bold text-[#0F172A] whitespace-nowrap"
                  >
                    {colTotals[col.key]}
                  </td>
                );
              })}
              <td className="text-right px-3 py-4 text-lg sm:text-xl font-bold text-[#047857] whitespace-nowrap">
                {stockInTotals.total > 0 ? `+${stockInTotals.total}` : '0'}
              </td>
              <td className="text-right px-4 py-4 text-2xl sm:text-3xl font-bold text-[#1E40AF] bg-[#EFF6FF] whitespace-nowrap">
                {colTotals.total + stockInTotals.total}
              </td>
              {prevRecord && (() => {
                const grandDiff = (colTotals.total + stockInTotals.total) - prevRecord.grandTotal;
                return (
                  <td
                    className={`text-right px-3 py-4 text-sm sm:text-base font-bold whitespace-nowrap ${
                      grandDiff === 0
                        ? 'text-[#475569]'
                        : grandDiff > 0
                          ? 'text-[#047857]'
                          : 'text-[#B91C1C]'
                    }`}
                  >
                    {grandDiff === 0 ? '=' : grandDiff > 0 ? `+${grandDiff}` : grandDiff}
                  </td>
                );
              })()}
            </tr>
          </tfoot>
        </table>
      </div>

      {prevRecord && (
        <div className="px-4 py-2.5 border-t border-[#E2E8F0] flex justify-end text-sm font-bold text-[#475569]">
          <span className="font-mono tabular-nums">
            Previous ({prevRecord.dateKey.slice(5)}): {prevRecord.grandTotal}
          </span>
        </div>
      )}
    </div>
  );
}
