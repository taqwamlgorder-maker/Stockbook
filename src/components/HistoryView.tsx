import { useMemo, useState } from 'react';
import { CalendarDays, ChevronRight, Search, Share2, Trash2 } from 'lucide-react';
import type { CategoryItem, DailyCountRecord } from '../types/stock';
import { computeStockInTotals, formatShortDate } from '../utils/expression';

interface HistoryViewProps {
  records: Record<string, DailyCountRecord>;
  categories: CategoryItem[];
  onOpenDate: (dateKey: string) => void;
  onShareDate: (record: DailyCountRecord) => void;
  onDeleteDate: (dateKey: string) => void;
  onLoadSample: () => void;
}

export function HistoryView({
  records,
  categories,
  onOpenDate,
  onShareDate,
  onDeleteDate,
  onLoadSample,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const sortedList = useMemo(() => {
    return Object.values(records).sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [records]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sortedList;
    return sortedList.filter(
      (r) =>
        r.dateKey.includes(q) ||
        formatShortDate(r.dateKey).includes(q) ||
        r.dayLabel.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q),
    );
  }, [sortedList, search]);

  const activeCategories = categories.filter((c) => c.active);

  if (sortedList.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-12 text-center">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EFF6FF] text-[#1E40AF] flex items-center justify-center mb-4">
          <CalendarDays className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-semibold text-[#0F172A] mb-1">No saved days yet</h2>
        <p className="text-sm text-[#475569] max-w-sm mx-auto mb-6">
          Save your first daily count from the Today tab, or load the 19/12/26 notebook example to preview the register.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onLoadSample}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F172A] text-white text-sm font-medium hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            Load 19/12/26 Sample
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-[#0F172A]">Register History</h2>
          <p className="text-xs text-[#475569] mt-0.5">
            {sortedList.length} {sortedList.length === 1 ? 'saved day' : 'saved days'} · Latest first
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter date, day, or note"
            aria-label="Filter register history"
            className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-sm text-[#0F172A] placeholder:text-[#8A92A3] focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {filteredList.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center text-sm text-[#475569]">
          No days match &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden divide-y divide-[#E2E8F0]">
          {filteredList.map((rec) => {
            const fullIdx = sortedList.findIndex((item) => item.dateKey === rec.dateKey);
            const prevRec = fullIdx >= 0 && fullIdx + 1 < sortedList.length ? sortedList[fullIdx + 1] : null;
            const delta = prevRec ? rec.grandTotal - prevRec.grandTotal : null;

            return (
              <div
                key={rec.dateKey}
                className="p-4 sm:px-5 hover:bg-[#FAFBFD] transition-colors flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenDate(rec.dateKey)}
                    className="text-left min-w-0 flex-1 group cursor-pointer"
                  >
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-mono text-base font-semibold text-[#0F172A] group-hover:text-[#1E40AF] transition-colors">
                        {formatShortDate(rec.dateKey)}
                      </span>
                      <span className="text-sm text-[#475569]">{rec.dayLabel}</span>
                      {(() => {
                        const inTotal = computeStockInTotals(rec.stockIn).total;
                        return inTotal > 0 ? (
                          <>
                            <span className="text-[#D1D5DB]" aria-hidden="true">·</span>
                            <span className="text-xs font-mono font-semibold text-[#047857]">
                              +{inTotal} In
                            </span>
                          </>
                        ) : null;
                      })()}
                      {rec.odItems.length > 0 && (
                        <>
                          <span className="text-[#D1D5DB]" aria-hidden="true">·</span>
                          <span className="text-xs text-[#475569]">
                            {rec.odItems.length} OD
                          </span>
                        </>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-[#475569]">
                      {(() => {
                        const inByCode = computeStockInTotals(rec.stockIn).byCode;
                        return activeCategories.map((cat) => {
                          const val = (rec.entries[cat.code]?.total ?? 0) + (inByCode[cat.code] ?? 0);
                          return (
                            <span key={cat.code}>
                              <span className="text-[#6B7280]">{cat.code}</span>{' '}
                              <span className="text-[#0F172A] font-semibold">{val}</span>
                            </span>
                          );
                        });
                      })()}
                    </div>
                    {rec.notes && (
                      <p className="mt-1.5 text-xs text-[#475569] truncate">{rec.notes}</p>
                    )}
                  </button>

                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-xl font-bold text-[#0F172A]">
                      {rec.grandTotal}
                    </div>
                    {delta !== null && (
                      <div
                        className={`font-mono tabular-nums text-xs font-medium ${
                          delta === 0
                            ? 'text-[#475569]'
                            : delta > 0
                              ? 'text-[#047857]'
                              : 'text-[#B91C1C]'
                        }`}
                      >
                        {delta === 0 ? 'Same' : delta > 0 ? `+${delta}` : delta}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#F1F3F6]">
                  <button
                    type="button"
                    onClick={() => onOpenDate(rec.dateKey)}
                    className="min-h-[40px] px-3 -ml-2 rounded-lg text-xs font-semibold text-[#0F172A] hover:bg-[#F3F4F6] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Open Register</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onShareDate(rec)}
                      aria-label={`Share ${formatShortDate(rec.dateKey)}`}
                      className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#F3F4F6] transition-colors cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                    </button>

                    {confirmDelete === rec.dateKey ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteDate(rec.dateKey);
                            setConfirmDelete(null);
                          }}
                          className="min-h-[36px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-medium hover:bg-[#991B1B] cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(null)}
                          className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#F3F4F6] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(rec.dateKey)}
                        aria-label={`Delete ${formatShortDate(rec.dateKey)}`}
                        className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
