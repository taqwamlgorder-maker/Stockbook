import { useState, type FormEvent } from 'react';
import { Check, Plus } from 'lucide-react';
import { LIMITS, type CategoryItem, type OdItem } from '../types/stock';
import { normalizeCategoryCode, parseBatchExpression } from '../utils/expression';

interface OrderCountTableProps {
  categories: CategoryItem[];
  odItems: OdItem[];
  onCellTap: (code: string) => void;
  onAddCode: (code: string) => void;
}

export function OrderCountTable({
  categories,
  odItems,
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
        className="flex items-center gap-2 bg-white border border-[#E2E8F0] rounded-2xl p-2.5 shadow-[0_1px_2px_rgba(17,24,39,0.04)]"
      >
        <input
          type="text"
          value={newCode}
          onChange={(e) => setNewCode(e.target.value.slice(0, LIMITS.CATEGORY_CODE_MAX))}
          placeholder="Item Code"
          aria-label="New order item code"
          className="flex-1 min-h-[46px] px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] font-mono text-lg font-bold uppercase text-[#0F172A] placeholder:text-[#8A92A3] placeholder:normal-case placeholder:font-medium placeholder:text-sm focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
        />
        <button
          type="submit"
          disabled={!newCode.trim() || odItems.length >= LIMITS.OD_ITEMS_MAX}
          className="min-h-[46px] px-4 rounded-xl bg-[#1D4ED8] text-white text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#1E40AF] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" strokeWidth={2.5} />
          <span>Add Code</span>
        </button>
      </form>

      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-[#EFF6FF] border-b border-[#BFDBFE]">
                <th
                  scope="col"
                  className="text-left px-4 py-3.5 text-sm font-bold uppercase tracking-wider text-[#1E3A8A]"
                >
                  Item Code
                </th>
                <th
                  scope="col"
                  className="text-right px-4 py-3.5 text-sm font-bold uppercase tracking-wider text-[#1E3A8A]"
                >
                  Order Count
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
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
                        <span className="font-mono text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] leading-none">
                          {row.code}
                        </span>
                        {!row.isExtra && row.label && row.label !== row.code && (
                          <span className="text-sm font-bold text-[#475569] truncate">
                            {row.label}
                          </span>
                        )}
                        {isChecked && (
                          <span
                            className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#0F172A] text-white shrink-0"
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
                        aria-label={`Edit order count for ${row.code}`}
                        className="w-full min-h-[56px] px-3 py-1.5 rounded-xl hover:bg-[#EFF6FF] active:bg-[#DBEAFE] transition-colors flex flex-col items-end justify-center cursor-pointer"
                      >
                        <span
                          className={`font-mono tabular-nums text-2xl sm:text-3xl font-bold leading-none ${
                            val > 0 ? 'text-[#0F172A]' : 'text-[#CBD5E1]'
                          }`}
                        >
                          {val > 0 ? val : '0'}
                        </span>
                        {showBreakdown && (
                          <span className="mt-1 font-mono text-xs font-bold text-[#1E40AF] leading-none">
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
              <tr className="bg-[#0F172A] text-white">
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
