import { useState, type FormEvent } from 'react';
import { Check, Plus } from 'lucide-react';
import { LIMITS, type CategoryItem, type OdItem } from '../types/stock';
import { normalizeCategoryCode, parseBatchExpression } from '../utils/expression';

interface OrderCountTableProps {
  categories: CategoryItem[];
  odItems: OdItem[];
  focusedCode?: string | null;
  onCellTap: (code: string) => void;
  onAddCode: (code: string) => void;
}

export function OrderCountTable({
  categories,
  odItems,
  focusedCode,
  onCellTap,
  onAddCode,
}: OrderCountTableProps) {
  const [newCode, setNewCode] = useState('');

  const activeCategories = categories.filter((c) => c.active);
  const activeCodes = new Set(activeCategories.map((c) => c.code));

  // Group OD items by uppercase code so we support both main categories and extra codes
  const grouped = new Map<string, { value: number; expr: string; checked: boolean; count: number }>();

  for (const item of odItems) {
    const code = item.code.trim().toUpperCase();
    if (!code) continue;
    const parsed = parseBatchExpression(item.qty);
    const existing = grouped.get(code);
    if (!existing) {
      grouped.set(code, {
        value: parsed.value,
        expr: parsed.cleanExpr || item.qty,
        checked: item.checked,
        count: 1,
      });
    } else {
      const mergedExpr = [existing.expr, parsed.cleanExpr || item.qty].filter(Boolean).join(' + ');
      grouped.set(code, {
        value: existing.value + parsed.value,
        expr: mergedExpr,
        checked: existing.checked && item.checked,
        count: existing.count + 1,
      });
    }
  }

  const extraCodes = Array.from(grouped.keys()).filter((code) => !activeCodes.has(code));
  const rows: { code: string; label: string; isExtra: boolean }[] = [
    ...activeCategories.map((c) => ({ code: c.code, label: c.label, isExtra: false })),
    ...extraCodes.map((code) => ({ code, label: code, isExtra: true })),
  ];

  const orderTotal = Array.from(grouped.values()).reduce((sum, entry) => sum + entry.value, 0);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeCategoryCode(newCode);
    if (!cleaned) return;
    onAddCode(cleaned);
    setNewCode('');
  };

  return (
    <div className="space-y-3">
      {/* Add Item Code bar */}
      <form
        onSubmit={handleAdd}
        className="flex items-center gap-2 bg-white border border-[#E9E5F5] rounded-2xl p-2.5 shadow-[0_1px_2px_rgba(17,24,39,0.04)]"
      >
        <input
          type="text"
          value={newCode}
          onChange={(e) => setNewCode(e.target.value.slice(0, LIMITS.CATEGORY_CODE_MAX))}
          placeholder="Item Code"
          aria-label="New order item code"
          className="flex-1 min-h-[46px] px-3.5 rounded-xl border border-[#E9E5F5] bg-[#FAFAFF] font-mono text-lg font-bold uppercase text-[#1E1B4B] placeholder:text-[#8A92A3] placeholder:normal-case placeholder:font-medium placeholder:text-sm focus:outline-none focus:bg-white focus:border-[#7C3AED]"
        />
        <button
          type="submit"
          disabled={!newCode.trim() || odItems.length >= LIMITS.OD_ITEMS_MAX}
          className="min-h-[46px] px-4 rounded-xl bg-[#7C3AED] text-white text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#6D28D9] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" strokeWidth={2.5} />
          <span>Add Code</span>
        </button>
      </form>

      <div className="bg-white border border-[#E9E5F5] rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-[#F5F3FF] border-b border-[#DDD6FE]">
                <th
                  scope="col"
                  className="text-left px-4 py-3.5 text-sm font-bold uppercase tracking-wider text-[#4C1D95]"
                >
                  Item Code
                </th>
                <th
                  scope="col"
                  className="text-right px-4 py-3.5 text-sm font-bold uppercase tracking-wider text-[#4C1D95]"
                >
                  Order Count
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E9E5F5]">
              {rows.map((row) => {
                const entry = grouped.get(row.code);
                const val = entry?.value ?? 0;
                const expr = entry?.expr ?? '';
                const showBreakdown = expr && expr !== String(val) && val > 0;
                const isChecked = Boolean(entry && entry.count > 0 && entry.checked);

                return (
                  <tr key={row.code} className="hover:bg-[#FAFBFC] transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-[#1E1B4B] leading-none">
                          {row.code}
                        </span>
                        {!row.isExtra && row.label && row.label !== row.code && (
                          <span className="text-sm font-bold text-[#5B5675] truncate">
                            {row.label}
                          </span>
                        )}
                        {isChecked && (
                          <span
                            className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#1E1B4B] text-white shrink-0"
                            aria-label="Checked"
                          >
                            <Check className="w-3 h-3" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => onCellTap(row.code)}
                        data-cell-key={`${row.code}:order`}
                        aria-label={`Edit order count for ${row.code}`}
                        className={`w-full min-h-[56px] px-3 py-1.5 rounded-xl transition-colors flex flex-col items-end justify-center cursor-pointer ${
                          focusedCode === row.code
                            ? 'ring-2 ring-[#7C3AED] bg-[#F5F3FF]'
                            : 'hover:bg-[#F5F3FF] active:bg-[#EDE9FE]'
                        }`}
                      >
                        <span
                          className={`font-mono tabular-nums text-2xl sm:text-3xl font-bold leading-none ${
                            val > 0 ? 'text-[#1E1B4B]' : 'text-[#CBD5E1]'
                          }`}
                        >
                          {val > 0 ? val : '0'}
                        </span>
                        {showBreakdown && (
                          <span className="mt-1 font-mono text-xs font-bold text-[#6D28D9] leading-none">
                            {expr}
                          </span>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-[#1E1B4B] text-white">
                <td className="px-4 py-4 font-display text-base font-bold uppercase tracking-wide">
                  Order Total
                </td>
                <td className="px-6 py-4 text-right font-mono tabular-nums text-3xl font-bold leading-none">
                  {orderTotal}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
}
