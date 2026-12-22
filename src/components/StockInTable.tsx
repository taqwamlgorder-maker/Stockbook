import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { LIMITS, type CategoryItem, type StockInItem } from '../types/stock';
import {
  computeStockInTotals,
  normalizeCategoryCode,
  parseBatchExpression,
} from '../utils/expression';

interface StockInTableProps {
  items: StockInItem[];
  categories: CategoryItem[];
  onChange: (nextItems: StockInItem[]) => void;
}

export function StockInTable({ items, categories, onChange }: StockInTableProps) {
  const activeCategories = categories.filter((c) => c.active);
  const [code, setCode] = useState(activeCategories[0]?.code ?? 'NS');
  const [qtyExpr, setQtyExpr] = useState('');
  const [source, setSource] = useState('');

  const totals = computeStockInTotals(items);
  const summaryCodes = Object.keys(totals.byCode);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const cleanedCode = normalizeCategoryCode(code);
    const parsed = parseBatchExpression(qtyExpr);
    if (!cleanedCode || parsed.value <= 0 || items.length >= LIMITS.STOCK_IN_MAX) return;

    const nextItem: StockInItem = {
      id: `in-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code: cleanedCode,
      qtyExpr: parsed.cleanExpr,
      qty: parsed.value,
      source: source.trim().slice(0, LIMITS.STOCK_IN_SOURCE_MAX),
    };
    onChange([...items, nextItem]);
    setQtyExpr('');
    setSource('');
  };

  const handleRemove = (id: string) => {
    onChange(items.filter((it) => it.id !== id));
  };

  const handleUpdateSource = (id: string, nextSource: string) => {
    onChange(
      items.map((it) =>
        it.id === id ? { ...it, source: nextSource.slice(0, LIMITS.STOCK_IN_SOURCE_MAX) } : it,
      ),
    );
  };

  return (
    <section className="bg-white border border-[#E9E5F5] rounded-2xl overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#E9E5F5] flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-base font-semibold text-[#1E1B4B]">Stock In</h2>
          {totals.total > 0 && (
            <span className="font-mono tabular-nums text-sm font-bold text-[#047857]">
              +{totals.total}
            </span>
          )}
        </div>
        <span className="text-xs font-mono tabular-nums text-[#5B5675]">
          {items.length}/{LIMITS.STOCK_IN_MAX}
        </span>
      </div>

      {/* Quick Add Row */}
      <form
        onSubmit={handleAdd}
        className="p-3 sm:px-4 bg-[#FAFAFF] border-b border-[#E9E5F5] grid grid-cols-[88px_84px_1fr_44px] sm:grid-cols-[110px_110px_1fr_44px] gap-2"
      >
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.slice(0, LIMITS.CATEGORY_CODE_MAX))}
          list="stockbook-in-codes"
          placeholder="Item"
          aria-label="Stock in item code"
          className="min-h-[44px] px-3 rounded-xl border border-[#E9E5F5] bg-white text-sm font-mono uppercase text-[#1E1B4B] placeholder:text-[#8A92A3] placeholder:normal-case focus:outline-none focus:border-[#7C3AED]"
        />
        <datalist id="stockbook-in-codes">
          {categories.map((c) => (
            <option key={c.code} value={c.code} />
          ))}
        </datalist>

        <input
          type="text"
          inputMode="text"
          value={qtyExpr}
          onChange={(e) =>
            setQtyExpr(e.target.value.slice(0, LIMITS.EXPR_MAX).replace(/[^0-9+,\s]/g, ''))
          }
          placeholder="Qty"
          aria-label="Stock in quantity"
          className="min-h-[44px] px-3 rounded-xl border border-[#E9E5F5] bg-white text-sm font-mono text-right text-[#1E1B4B] placeholder:text-[#8A92A3] focus:outline-none focus:border-[#7C3AED]"
        />

        <input
          type="text"
          value={source}
          onChange={(e) => setSource(e.target.value.slice(0, LIMITS.STOCK_IN_SOURCE_MAX))}
          placeholder="From"
          aria-label="Stock in source"
          className="min-h-[44px] px-3 rounded-xl border border-[#E9E5F5] bg-white text-sm text-[#1E1B4B] placeholder:text-[#8A92A3] focus:outline-none focus:border-[#7C3AED]"
        />

        <button
          type="submit"
          disabled={
            !code.trim() ||
            parseBatchExpression(qtyExpr).value <= 0 ||
            items.length >= LIMITS.STOCK_IN_MAX
          }
          aria-label="Add incoming stock"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#1E1B4B] text-white flex items-center justify-center hover:bg-[#312E81] disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Plus className="w-5 h-5" />
        </button>
      </form>

      {/* Incoming Stock Table */}
      {items.length === 0 ? (
        <div className="py-5 text-center text-xs text-[#8A92A3]">No entries</div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[#E9E5F5] text-[11px] font-semibold text-[#5B5675]">
                  <th className="text-left px-4 py-2.5 whitespace-nowrap">Item</th>
                  <th className="text-left px-3 py-2.5 whitespace-nowrap">From</th>
                  <th className="text-right px-3 py-2.5 whitespace-nowrap">Qty</th>
                  <th className="w-12 px-2 py-2.5" aria-label="Action" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E5F5]">
                {items.map((item) => {
                  const parsed = parseBatchExpression(item.qtyExpr);
                  const hasMulti = parsed.terms.length > 1;
                  return (
                    <tr key={item.id} className="hover:bg-[#FAFBFD] transition-colors">
                      <td className="px-4 py-2 font-mono text-sm font-semibold text-[#1E1B4B] whitespace-nowrap">
                        {item.code}
                      </td>
                      <td className="px-3 py-1.5 min-w-[120px]">
                        <input
                          type="text"
                          value={item.source}
                          onChange={(e) => handleUpdateSource(item.id, e.target.value)}
                          placeholder="—"
                          aria-label={`Source for ${item.code}`}
                          className="w-full min-h-[34px] px-2 rounded-lg border border-transparent hover:border-[#E9E5F5] focus:border-[#7C3AED] focus:outline-none bg-transparent text-sm text-[#5B5675] focus:text-[#1E1B4B]"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="text-sm font-semibold text-[#047857]">+{item.qty}</div>
                        {hasMulti && (
                          <div className="text-[10px] text-[#5B5675]">
                            {parsed.terms.join('+')}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-1 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemove(item.id)}
                          aria-label={`Delete ${item.code} stock in`}
                          className="min-w-[38px] min-h-[38px] rounded-lg inline-flex items-center justify-center text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {summaryCodes.length > 0 && (
            <div className="px-4 py-2.5 bg-[#FAFAFF] border-t border-[#E9E5F5] flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#5B5675]">
                {summaryCodes.map((c) => (
                  <span key={c}>
                    {c} <strong className="text-[#047857]">+{totals.byCode[c]}</strong>
                  </span>
                ))}
              </div>
              <span className="font-bold text-[#1E1B4B]">
                Total +{totals.total}
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
