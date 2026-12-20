import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  BookOpenCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cloud,
  CloudUpload,
  Copy,
  LogOut,
  MoreVertical,
  Save,
  Settings,
  Share2,
  WifiOff,
} from 'lucide-react';
import { useFirebaseAuth } from './components/FirebaseProvider';
import { HistoryView } from './components/HistoryView';
import { KeypadSheet } from './components/KeypadSheet';
import { OdChecklist } from './components/OdChecklist';
import { OrderCountTable } from './components/OrderCountTable';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RegisterTable } from './components/RegisterTable';
import { SettingsView } from './components/SettingsView';
import { ShareModal } from './components/ShareModal';
import { auth, googleProvider } from './firebase';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  deleteCloudRecord,
  deleteLocalRecord,
  ensureUserProfile,
  fetchCloudRecords,
  fetchCloudSettings,
  loadLocalRecords,
  loadLocalSettings,
  saveCloudRecord,
  saveCloudSettings,
  saveLocalRecord,
  saveLocalSettings,
} from './services/stockStorage';
import {
  COUNT_COLUMNS,
  EMPTY_ENTRY,
  LIMITS,
  NOTEBOOK_SAMPLE_DATE,
  NOTEBOOK_SAMPLE_RECORD,
  type CategorySettingsData,
  type CountFieldKey,
  type DailyCountRecord,
  type OdItem,
  type StockInItem,
} from './types/stock';
import {
  computeColumnTotals,
  computeEntryWithField,
  computeGrandTotal,
  createEmptyRecord,
  formatShortDate,
  getWeekdayName,
  parseBatchExpression,
  shiftDateKey,
  toDateKey,
} from './utils/expression';

type TabKey = 'today' | 'history' | 'od' | 'settings';

interface ActiveCell {
  code: string;
  field: CountFieldKey | 'in' | 'order';
}

const NAV_ITEMS: { key: TabKey; label: string; icon: typeof BookOpenCheck }[] = [
  { key: 'today', label: 'Today', icon: BookOpenCheck },
  { key: 'history', label: 'History', icon: CalendarDays },
  { key: 'od', label: 'Order', icon: ClipboardList },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const { user, authReady } = useFirebaseAuth();
  const isOnline = useOnlineStatus();

  const [tab, setTab] = useState<TabKey>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => toDateKey(new Date()));
  const [settings, setSettings] = useState<CategorySettingsData>(() => loadLocalSettings());
  const [records, setRecords] = useState<Record<string, DailyCountRecord>>(() => loadLocalRecords());
  const [draft, setDraft] = useState<DailyCountRecord>(() => {
    const today = toDateKey(new Date());
    const localRecs = loadLocalRecords();
    const localSettings = loadLocalSettings();
    return localRecs[today] ?? createEmptyRecord(today, localSettings.items);
  });

  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [shareRecord, setShareRecord] = useState<DailyCountRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cloudKeys, setCloudKeys] = useState<Set<string>>(new Set());
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2600);
  }, []);

  // Load cloud records and settings once user authenticates
  useEffect(() => {
    if (!authReady || !user) {
      setCloudKeys(new Set());
      return;
    }

    let cancelled = false;
    setIsLoadingCloud(true);

    (async () => {
      try {
        await ensureUserProfile(user);
        const [cloudSettings, cloudRecords] = await Promise.all([
          fetchCloudSettings(user.uid),
          fetchCloudRecords(user.uid),
        ]);
        if (cancelled) return;

        if (cloudSettings) {
          setSettings(cloudSettings);
          saveLocalSettings(cloudSettings);
        }

        const localRecs = loadLocalRecords();
        const merged: Record<string, DailyCountRecord> = { ...localRecs, ...cloudRecords };
        setCloudKeys(new Set(Object.keys(cloudRecords)));
        setRecords(merged);

        if (!isDirty && cloudRecords[selectedDate]) {
          setDraft(cloudRecords[selectedDate]);
        }
      } catch {
        if (!cancelled) {
          showToast('Could not sync cloud data — using device copy');
        }
      } finally {
        if (!cancelled) {
          setIsLoadingCloud(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Switch active draft when changing date
  const switchToDate = useCallback(
    (nextDateKey: string) => {
      if (!LIMITS.DATE_KEY_REGEX.test(nextDateKey)) return;
      setSelectedDate(nextDateKey);
      const existing = records[nextDateKey];
      setDraft(
        existing
          ? { ...structuredClone(existing), stockIn: Array.isArray(existing.stockIn) ? structuredClone(existing.stockIn) : [] }
          : createEmptyRecord(nextDateKey, settings.items),
      );
      setIsDirty(false);
    },
    [records, settings.items],
  );

  // Previous saved record strictly before selectedDate
  const prevRecord = useMemo(() => {
    const keys = Object.keys(records)
      .filter((k) => k < selectedDate)
      .sort((a, b) => b.localeCompare(a));
    return keys.length > 0 ? records[keys[0]] : null;
  }, [records, selectedDate]);

  const activeCategories = useMemo(
    () => settings.items.filter((c) => c.active),
    [settings.items],
  );

  const colTotals = useMemo(
    () => computeColumnTotals(draft.entries, activeCategories),
    [draft.entries, activeCategories],
  );

  const orderTotal = useMemo(
    () =>
      draft.odItems.reduce(
        (sum, item) => sum + parseBatchExpression(item.qty).value,
        0,
      ),
    [draft.odItems],
  );

  const localUnsyncedCount = useMemo(() => {
    if (!user) return 0;
    return Object.keys(records).filter((k) => !cloudKeys.has(k)).length;
  }, [user, records, cloudKeys]);

  // Save current draft to device + cloud (if authenticated and online)
  const handleSaveDay = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);
    const toSave: DailyCountRecord = {
      ...draft,
      dateKey: selectedDate,
      dayLabel: getWeekdayName(selectedDate),
      grandTotal: computeGrandTotal(draft.entries, activeCategories, draft.stockIn),
      notes: draft.notes.slice(0, LIMITS.NOTES_MAX),
      updatedAtMs: Date.now(),
    };

    const nextLocal = saveLocalRecord(toSave);
    setRecords((prev) => ({ ...prev, ...nextLocal, [selectedDate]: toSave }));
    setDraft(toSave);
    setIsDirty(false);

    try {
      if (user && isOnline) {
        const savedCloud = await saveCloudRecord(user.uid, toSave, settings.items);
        setRecords((prev) => ({ ...prev, [selectedDate]: savedCloud }));
        setCloudKeys((prev) => {
          const next = new Set(prev);
          next.add(selectedDate);
          return next;
        });
        showToast(`Saved ${formatShortDate(selectedDate)} to cloud`);
      } else {
        showToast(`Saved ${formatShortDate(selectedDate)} on device`);
      }
    } catch {
      showToast('Saved on device — cloud sync failed');
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, draft, selectedDate, activeCategories, user, isOnline, settings.items, showToast]);

  // Commit keypad edit for a cell (main register, Stock In column, or separate Order count)
  const handleCommitCell = (expr: string, moveNext: boolean) => {
    if (!activeCell) return;
    const { code, field } = activeCell;

    if (field === 'order') {
      const parsed = parseBatchExpression(expr);
      const upperCode = code.trim().toUpperCase();
      setDraft((prev) => {
        const matching = prev.odItems.filter(
          (it) => it.code.trim().toUpperCase() === upperCode,
        );
        const others = prev.odItems.filter(
          (it) => it.code.trim().toUpperCase() !== upperCode,
        );
        if (parsed.value <= 0) {
          return { ...prev, odItems: others };
        }
        const updatedItem: OdItem = {
          id: matching[0]?.id ?? `od-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          code: upperCode,
          qty: parsed.cleanExpr || String(parsed.value),
          note: matching[0]?.note ?? '',
          checked: matching.length > 0 ? matching.every((m) => m.checked) : false,
        };
        return {
          ...prev,
          odItems: [...others, updatedItem].slice(0, LIMITS.OD_ITEMS_MAX),
        };
      });
      setIsDirty(true);

      if (!moveNext) {
        setActiveCell(null);
        return;
      }

      const activeCodes = activeCategories.map((c) => c.code);
      const activeCodeSet = new Set(activeCodes);
      const extraOrderCodes: string[] = [];
      for (const item of draft.odItems) {
        const c = item.code.trim().toUpperCase();
        if (c && !activeCodeSet.has(c) && !extraOrderCodes.includes(c)) {
          extraOrderCodes.push(c);
        }
      }
      const orderCodes = [...activeCodes, ...extraOrderCodes];
      const idx = orderCodes.indexOf(upperCode);
      if (idx >= 0 && idx < orderCodes.length - 1) {
        setActiveCell({ code: orderCodes[idx + 1], field: 'order' });
      } else {
        setActiveCell(null);
      }
      return;
    }

    if (field === 'in') {
      const parsed = parseBatchExpression(expr);
      setDraft((prev) => {
        const currentItems = prev.stockIn ?? [];
        const matching = currentItems.filter((it) => it.code === code);
        const others = currentItems.filter((it) => it.code !== code);
        if (parsed.value <= 0) {
          return { ...prev, stockIn: others };
        }
        const preservedSource =
          matching.length > 0 && matching.every((m) => m.source === matching[0].source)
            ? matching[0].source
            : '';
        const updatedItem: StockInItem = {
          id: matching[0]?.id ?? `in-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          code,
          qtyExpr: parsed.cleanExpr,
          qty: parsed.value,
          source: preservedSource,
        };
        const nextStockIn = [...others, updatedItem].slice(0, LIMITS.STOCK_IN_MAX);
        return {
          ...prev,
          stockIn: nextStockIn,
          grandTotal: computeGrandTotal(prev.entries, activeCategories, nextStockIn),
        };
      });
    } else {
      setDraft((prev) => {
        const nextEntry = computeEntryWithField(prev.entries[code], field, expr);
        const nextEntries = { ...prev.entries, [code]: nextEntry };
        return {
          ...prev,
          entries: nextEntries,
          grandTotal: computeGrandTotal(nextEntries, activeCategories, prev.stockIn),
        };
      });
    }
    setIsDirty(true);

    if (!moveNext) {
      setActiveCell(null);
      return;
    }

    const rowOrder: (CountFieldKey | 'in')[] = [
      ...COUNT_COLUMNS.map((c) => c.key),
      'in',
    ];
    const colIdx = rowOrder.indexOf(field);
    const rowIdx = activeCategories.findIndex((c) => c.code === code);
    if (colIdx >= 0 && colIdx < rowOrder.length - 1) {
      setActiveCell({ code, field: rowOrder[colIdx + 1] });
    } else if (rowIdx < activeCategories.length - 1) {
      setActiveCell({ code: activeCategories[rowIdx + 1].code, field: rowOrder[0] });
    } else {
      setActiveCell(null);
    }
  };

  const handleOdChange = (nextItems: OdItem[]) => {
    setDraft((prev) => ({ ...prev, odItems: nextItems }));
    setIsDirty(true);
  };

  const handleAddOrderCode = (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, LIMITS.CATEGORY_CODE_MAX);
    if (!cleaned) return;
    setDraft((prev) => {
      const existsInOd = prev.odItems.some(
        (it) => it.code.trim().toUpperCase() === cleaned,
      );
      const existsInActive = activeCategories.some((c) => c.code === cleaned);
      if (existsInOd || existsInActive || prev.odItems.length >= LIMITS.OD_ITEMS_MAX) {
        return prev;
      }
      const nextItem: OdItem = {
        id: `od-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        code: cleaned,
        qty: '0',
        note: '',
        checked: false,
      };
      return { ...prev, odItems: [...prev.odItems, nextItem] };
    });
    setIsDirty(true);
    setActiveCell({ code: cleaned, field: 'order' });
  };

  const handleCopyPreviousDay = () => {
    if (!prevRecord) {
      showToast('No previous saved day to copy');
      return;
    }
    const copiedEntries = structuredClone(prevRecord.entries);
    setDraft((prev) => ({
      ...prev,
      entries: copiedEntries,
      grandTotal: computeGrandTotal(copiedEntries, activeCategories, prev.stockIn),
    }));
    setIsDirty(true);
    showToast(`Copied counts from ${formatShortDate(prevRecord.dateKey)}`);
  };

  const handleLoadNotebookSample = () => {
    const sample = structuredClone(NOTEBOOK_SAMPLE_RECORD);
    setSelectedDate(NOTEBOOK_SAMPLE_DATE);
    setDraft(sample);
    const nextLocal = saveLocalRecord(sample);
    setRecords((prev) => ({ ...prev, ...nextLocal, [NOTEBOOK_SAMPLE_DATE]: sample }));
    setIsDirty(false);
    setTab('today');
    showToast('Loaded 19/12/26 notebook sample');
  };

  const handleDeleteDate = async (dateKey: string) => {
    const nextLocal = deleteLocalRecord(dateKey);
    setRecords(nextLocal);
    if (user && isOnline && cloudKeys.has(dateKey)) {
      try {
        await deleteCloudRecord(user.uid, dateKey);
        setCloudKeys((prev) => {
          const next = new Set(prev);
          next.delete(dateKey);
          return next;
        });
      } catch {
        showToast('Removed locally — cloud delete failed');
      }
    }
    if (selectedDate === dateKey) {
      setDraft(createEmptyRecord(dateKey, settings.items));
      setIsDirty(false);
    }
    showToast(`Deleted ${formatShortDate(dateKey)}`);
  };

  const handleSaveSettings = async (next: CategorySettingsData) => {
    const cleaned = saveLocalSettings(next);
    setSettings(cleaned);
    if (user && isOnline) {
      try {
        await saveCloudSettings(user.uid, cleaned);
      } catch {
        showToast('Settings saved locally — cloud sync failed');
      }
    }
  };

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google');
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        showToast('Sign-in failed — please try again');
      }
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      showToast('Signed out');
    } catch {
      showToast('Could not sign out');
    }
  };

  const handleSyncLocalToCloud = async () => {
    if (!user || !isOnline) return;
    setIsSaving(true);
    try {
      const keysToUpload = Object.keys(records).filter((k) => !cloudKeys.has(k));
      const uploaded = new Set(cloudKeys);
      for (const key of keysToUpload) {
        await saveCloudRecord(user.uid, records[key], settings.items);
        uploaded.add(key);
      }
      await saveCloudSettings(user.uid, settings);
      setCloudKeys(uploaded);
      showToast(`Uploaded ${keysToUpload.length} ${keysToUpload.length === 1 ? 'day' : 'days'} to cloud`);
    } catch {
      showToast('Upload interrupted — try again');
    } finally {
      setIsSaving(false);
    }
  };

  const activeCategoryMeta = activeCell
    ? settings.items.find((c) => c.code === activeCell.code) ?? { code: activeCell.code, label: activeCell.code, active: true }
    : null;
  const activeFieldMeta = activeCell
    ? activeCell.field === 'order'
      ? { key: 'order' as const, label: 'Order', shortLabel: 'ORD' }
      : activeCell.field === 'in'
        ? { key: 'in' as const, label: 'In', shortLabel: 'IN' }
        : COUNT_COLUMNS.find((c) => c.key === activeCell.field) ?? COUNT_COLUMNS[0]
    : null;

  const isToday = selectedDate === toDateKey(new Date());

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-[#0F172A] flex flex-col">
      {/* Top Bar — Clean 3-zone desktop header / compact 52px mobile header */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[52px] lg:h-[64px] flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setTab('today')}
            className="font-display text-lg lg:text-xl font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            StockBook
          </button>

          {/* Zone 2: Desktop single-line nav links */}
          <nav className="hidden lg:flex items-center gap-7" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-[#0F172A]' : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#1D4ED8]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (tab === 'today' || tab === 'od') {
                  void handleSaveDay();
                } else {
                  setTab('today');
                }
              }}
              disabled={isSaving}
              className="min-h-[38px] lg:min-h-[40px] px-4 rounded-xl bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-60 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>
                {tab === 'today' || tab === 'od'
                  ? isSaving
                    ? 'Saving...'
                    : 'Save Day'
                  : 'Open Today'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:pb-12">
        {/* Offline notice */}
        {!isOnline && (
          <div className="no-print mb-4 px-4 py-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-xs font-medium flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>Offline mode — counts save on this device until you reconnect.</span>
          </div>
        )}

        {/* Transient feedback notice */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="no-print fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0F172A] text-white text-xs sm:text-sm font-medium shadow-lg whitespace-nowrap"
          >
            {toast}
          </div>
        )}

        {/* TODAY REGISTER VIEW */}
        {tab === 'today' && (
          <div className="space-y-5">
            {/* Date switcher & workspace actions toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => switchToDate(shiftDateKey(selectedDate, -1))}
                  aria-label="Previous day"
                  className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center text-[#0F172A] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <label className="relative flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-between gap-3 cursor-pointer hover:border-[#1D4ED8] transition-colors">
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-semibold text-[#0F172A] leading-tight">
                      {formatShortDate(selectedDate)}
                    </div>
                    <div className="text-[11px] text-[#475569] leading-tight">
                      {getWeekdayName(selectedDate)}
                      {isDirty ? ' · Unsaved' : records[selectedDate] ? ' · Saved' : ' · Blank'}
                    </div>
                  </div>
                  <CalendarDays className="w-4 h-4 text-[#475569] shrink-0" />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => switchToDate(e.target.value)}
                    aria-label="Pick register date"
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => switchToDate(shiftDateKey(selectedDate, 1))}
                  aria-label="Next day"
                  className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center text-[#0F172A] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                {!isToday && (
                  <button
                    type="button"
                    onClick={() => switchToDate(toDateKey(new Date()))}
                    className="min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F3F4F6] cursor-pointer whitespace-nowrap"
                  >
                    Today
                  </button>
                )}
              </div>

              <div className="no-print flex flex-wrap items-center gap-2">
                <PWAInstallButton compact />
                {prevRecord && (
                  <button
                    type="button"
                    onClick={handleCopyPreviousDay}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Prev</span>
                  </button>
                )}
                {!records[selectedDate] && colTotals.total === 0 && (
                  <button
                    type="button"
                    onClick={handleLoadNotebookSample}
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#1E40AF] hover:bg-[#DBEAFE] cursor-pointer whitespace-nowrap"
                  >
                    Load 19/12/26 Sample
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab('od')}
                  className="min-h-[40px] px-4 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-bold text-[#1E40AF] hover:bg-[#DBEAFE] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>{orderTotal > 0 ? `Order · ${orderTotal}` : 'Order'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setShareRecord({
                      ...draft,
                      grandTotal: computeGrandTotal(draft.entries, activeCategories, draft.stockIn),
                    })
                  }
                  className="min-h-[40px] px-3.5 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    aria-label="More options"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F1F5F9] inline-flex items-center justify-center cursor-pointer"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#E2E8F0] bg-white shadow-xl p-1.5 z-50"
                    >
                      {!user ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            void handleSignIn();
                          }}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center gap-3 hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                        >
                          <CloudUpload className="w-4 h-4 text-[#1E40AF] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#0F172A] leading-tight">
                              Backup to cloud
                            </div>
                            <div className="text-[11px] text-[#475569] leading-tight mt-0.5">
                              Sign in with Google
                            </div>
                          </div>
                        </button>
                      ) : (
                        <>
                          <div className="px-3 py-2 border-b border-[#E2E8F0] mb-1">
                            <div className="text-xs font-bold text-[#0F172A] truncate">
                              Cloud backup active
                            </div>
                            <div className="text-[11px] text-[#475569] truncate">
                              {user.email}
                            </div>
                          </div>
                          {localUnsyncedCount > 0 && (
                            <button
                              type="button"
                              role="menuitem"
                              disabled={!isOnline || isSaving}
                              onClick={() => {
                                setMenuOpen(false);
                                void handleSyncLocalToCloud();
                              }}
                              className="w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center gap-3 hover:bg-[#F1F5F9] disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              <Cloud className="w-4 h-4 text-[#1E40AF] shrink-0" />
                              <span className="text-sm font-semibold text-[#0F172A]">
                                Sync {localUnsyncedCount} saved {localUnsyncedCount === 1 ? 'day' : 'days'}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              void handleSignOut();
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center gap-3 hover:bg-[#FEF2F2] text-[#B91C1C] transition-colors cursor-pointer"
                          >
                            <LogOut className="w-4 h-4 shrink-0" />
                            <span className="text-sm font-semibold">Sign out</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Print header shown only on paper/PDF export */}
            <div className="hidden print:block pb-2 border-b border-[#0F172A]">
              <h1 className="text-xl font-bold">
                {settings.shopName || 'StockBook'} — {formatShortDate(selectedDate)} ({getWeekdayName(selectedDate)})
              </h1>
            </div>

            {/* Full-width main counting register */}
            <div className="w-full">
              {isLoadingCloud ? (
                <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-3 animate-pulse">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="h-11 rounded-lg bg-[#F1F3F6]" />
                  ))}
                </div>
              ) : (
                <RegisterTable
                  categories={settings.items}
                  record={{
                    ...draft,
                    grandTotal: computeGrandTotal(draft.entries, activeCategories, draft.stockIn),
                  }}
                  prevRecord={prevRecord}
                  onCellTap={(code, field) => setActiveCell({ code, field })}
                />
              )}
            </div>
          </div>
        )}

        {/* HISTORY VIEW */}
        {tab === 'history' && (
          <HistoryView
            records={records}
            categories={settings.items}
            onOpenDate={(dateKey) => {
              switchToDate(dateKey);
              setTab('today');
            }}
            onShareDate={(rec) => setShareRecord(rec)}
            onDeleteDate={(dateKey) => void handleDeleteDate(dateKey)}
            onLoadSample={handleLoadNotebookSample}
          />
        )}

        {/* DEDICATED ORDER COUNT TAB */}
        {tab === 'od' && (
          <div className="max-w-2xl space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#0F172A] leading-tight">
                  Order Count
                </h2>
                <p className="text-xs font-medium text-[#475569] mt-0.5">
                  {formatShortDate(selectedDate)} · {getWeekdayName(selectedDate)}
                  {isDirty ? ' · Unsaved' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('today')}
                className="min-h-[44px] px-4 rounded-xl border border-[#E2E8F0] bg-white text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Count</span>
              </button>
            </div>
            <OrderCountTable
              categories={settings.items}
              odItems={draft.odItems}
              onCellTap={(code) => setActiveCell({ code, field: 'order' })}
              onAddCode={handleAddOrderCode}
            />
            <OdChecklist
              items={draft.odItems}
              categories={settings.items}
              onChange={handleOdChange}
            />
          </div>
        )}

        {/* SETTINGS VIEW */}
        {tab === 'settings' && (
          <SettingsView
            user={user}
            settings={settings}
            localUnsyncedCount={localUnsyncedCount}
            isSyncing={isSaving}
            onSaveSettings={(next) => void handleSaveSettings(next)}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
            onSyncLocalToCloud={() => void handleSyncLocalToCloud()}
            onLoadSample={handleLoadNotebookSample}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb-zone navigation, 64px height) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] pb-safe"
      >
        <div className="grid grid-cols-4 h-[60px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors cursor-pointer ${
                  active ? 'text-[#1E40AF]' : 'text-[#6B7280]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.25 : 1.75} />
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick-sum keypad sheet */}
      <KeypadSheet
        open={Boolean(activeCell)}
        categoryCode={activeCategoryMeta?.code ?? ''}
        categoryLabel={activeCategoryMeta?.label ?? ''}
        field={activeCell?.field ?? 'display'}
        fieldLabel={activeFieldMeta?.label ?? 'Display'}
        initialExpr={
          !activeCell
            ? ''
            : activeCell.field === 'order'
              ? draft.odItems
                  .filter(
                    (it) =>
                      it.code.trim().toUpperCase() === activeCell.code.trim().toUpperCase() &&
                      parseBatchExpression(it.qty).value > 0,
                  )
                  .map((it) => it.qty)
                  .join(' + ')
              : activeCell.field === 'in'
                ? (draft.stockIn ?? [])
                    .filter((it) => it.code === activeCell.code && it.qty > 0)
                    .map((it) => it.qtyExpr || String(it.qty))
                    .join(' + ')
                : (draft.entries[activeCell.code] ?? EMPTY_ENTRY)[`${activeCell.field}Expr` as const]
        }
        onClose={() => setActiveCell(null)}
        onCommit={handleCommitCell}
      />

      {/* Share / Export Modal */}
      <ShareModal
        open={Boolean(shareRecord)}
        record={shareRecord}
        categories={settings.items}
        shopName={settings.shopName}
        prevRecord={
          shareRecord
            ? Object.values(records)
                .filter((r) => r.dateKey < shareRecord.dateKey)
                .sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0] ?? null
            : null
        }
        onClose={() => setShareRecord(null)}
      />
    </div>
  );
}
