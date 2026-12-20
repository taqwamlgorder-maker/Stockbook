import { useState, type FormEvent } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { LIMITS, type CategoryItem, type OdItem } from '../types/stock';
import { normalizeCategoryCode } from '../utils/expression';

interface OdChecklistProps {
  items: OdItem[];
  categories: CategoryItem[];
  onChange: (nextItems: OdItem[]) => void;
}

export function OdChecklist({ items, categories, onChange }: OdChecklistProps) {
  const [code, setCode] = useState(categories[0]?.code ?? 'NS');
  const [qty, setQty] = useState('1');
  const [note, setNote] = useState('');

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const cleanedCode = normalizeCategoryCode(code);
    if (!cleanedCode || items.length >= LIMITS.OD_ITEMS_MAX) return;
    const nextItem: OdItem = {
      id: `od-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code: cleanedCode,
      qty: qty.trim().slice(0, 16) || '0',
      note: note.trim().slice(0, LIMITS.OD_NOTE_MAX),
      checked: false,
    };
    onChange([...items, nextItem]);
    setQty('1');
    setNote('');
  };

  const toggleChecked = (id: string) => {
    onChange(items.map((it) => (it.id === id ? { ...it, checked: !it.checked } : it)));
  };

  const removeItem = (id: string) => {
    onChange(items.filter((it) => it.id !== id));
  };

  const updateQty = (id: string, nextQty: string) => {
    onChange(
      items.map((it) => (it.id === id ? { ...it, qty: nextQty.slice(0, 16) } : it)),
    );
  };

  const checkedCount = items.filter((it) => it.checked).length;

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Order List</h2>
          {items.length > 0 && (
            <p className="text-xs text-[#475569] mt-0.5">
              {checkedCount} of {items.length} checked
            </p>
          )}
        </div>
        <span className="text-xs font-mono tabular-nums text-[#475569]">
          {items.length}/{LIMITS.OD_ITEMS_MAX}
        </span>
      </div>

      {/* Add OD entry form */}
      <form onSubmit={handleAdd} className="grid grid-cols-[1fr_76px_44px] gap-2 mb-3">
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.slice(0, LIMITS.CATEGORY_CODE_MAX))}
          list="stockbook-od-codes"
          placeholder="Code"
          aria-label="OD item code"
          className="min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] text-sm font-mono uppercase text-[#0F172A] placeholder:text-[#8A92A3] placeholder:normal-case focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
        />
        <datalist id="stockbook-od-codes">
          {categories.map((c) => (
            <option key={c.code} value={c.code} />
          ))}
        </datalist>
        <input
          type="text"
          inputMode="numeric"
          value={qty}
          onChange={(e) => setQty(e.target.value.slice(0, 16))}
          placeholder="Qty"
          aria-label="OD quantity"
          className="min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] text-sm font-mono text-right text-[#0F172A] placeholder:text-[#8A92A3] focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
        />
        <button
          type="submit"
          disabled={!code.trim() || items.length >= LIMITS.OD_ITEMS_MAX}
          aria-label="Add OD item"
          className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0F172A] text-white flex items-center justify-center hover:bg-[#1E293B] disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Plus className="w-5 h-5" />
        </button>
      </form>

      <input
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value.slice(0, LIMITS.OD_NOTE_MAX))}
        placeholder="Note"
        aria-label="OD note"
        className="w-full min-h-[40px] px-3 mb-4 rounded-xl border border-[#E2E8F0] bg-white text-xs text-[#0F172A] placeholder:text-[#8A92A3] focus:outline-none focus:border-[#1D4ED8]"
      />

      {/* List */}
      {items.length === 0 ? (
        <div className="py-5 text-center text-xs text-[#8A92A3] border-t border-[#E2E8F0]">
          No entries
        </div>
      ) : (
        <ul className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-2.5">
              <button
                type="button"
                onClick={() => toggleChecked(item.id)}
                aria-label={`Mark ${item.code} as ${item.checked ? 'unchecked' : 'checked'}`}
                className={`min-w-[36px] min-h-[36px] rounded-lg border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  item.checked
                    ? 'bg-[#0F172A] border-[#0F172A] text-white'
                    : 'bg-white border-[#D1D5DB] text-transparent hover:border-[#1D4ED8]'
                }`}
              >
                <Check className="w-4 h-4" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`font-mono text-lg font-bold tracking-tight ${
                      item.checked ? 'text-[#475569] line-through' : 'text-[#0F172A]'
                    }`}
                  >
                    {item.code}
                  </span>
                  <span className="text-[#9CA3AF] font-bold" aria-hidden="true">=</span>
                  <input
                    type="text"
                    value={item.qty}
                    onChange={(e) => updateQty(item.id, e.target.value)}
                    aria-label={`Quantity for ${item.code}`}
                    className="w-20 px-2 py-0.5 rounded-md border border-transparent hover:border-[#E2E8F0] focus:border-[#1D4ED8] focus:outline-none bg-transparent font-mono tabular-nums text-lg font-bold text-[#0F172A]"
                  />
                </div>
                {item.note && (
                  <p className="text-xs text-[#475569] truncate mt-0.5">{item.note}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                aria-label={`Remove ${item.code}`}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
