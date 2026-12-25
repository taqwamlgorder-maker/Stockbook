import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  BookOpenCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cloud,
  CloudUpload,
  LogOut,
  MoreVertical,
  Settings,
  Share2,
  WifiOff,
} from 'lucide-react';
import { useFirebaseAuth } from './components/FirebaseProvider';
import { HistoryView } from './components/HistoryView';
import { KeypadSheet, type NavDirection } from './components/KeypadSheet';
import { OdChecklist } from './components/OdChecklist';
import { OrderCountTable } from './components/OrderCountTable';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RegisterTable } from './components/RegisterTable';
import { SettingsView } from './components/SettingsView';
import { ShareModal } from './components/ShareModal';
import {
  auth,
  getReadableAuthError,
  getReadableCloudError,
  googleProvider,
  isEmbeddedWebView,
} from './firebase';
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
  saveLocalRecordsBatch,
  saveLocalSettings,
} from './services/stockStorage';
import {
  COUNT_COLUMNS,
  DEFAULT_ORDER_CODES,
  EMPTY_ENTRY,
  LIMITS,
  type CategorySettingsData,
  type CountFieldKey,
  type DailyCountRecord,
  type OdItem,
  type StockInItem,
} from './types/stock';
import {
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
  { key: 'od', label: 'Order', icon: ClipboardList },
  { key: 'history', label: 'History', icon: CalendarDays },
  { key: 'settings', label: 'Settings', icon: Settings },
];

const NAV_INDICATOR_POS = [
  'translate-x-0',
  'translate-x-full',
  'translate-x-[200%]',
  'translate-x-[300%]',
] as const;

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

  const [isSaving, setIsSaving] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [activeCell, setActiveCell] = useState<ActiveCell | null>(null);
  const [focusedCell, setFocusedCell] = useState<ActiveCell | null>(null);
  const [typedSeed, setTypedSeed] = useState<string | null>(null);
  const [shareRecord, setShareRecord] = useState<DailyCountRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [cloudKeys, setCloudKeys] = useState<Set<string>>(new Set());
  const [cloudUpdatedAtMap, setCloudUpdatedAtMap] = useState<Record<string, number>>({});
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number; time: number; blocked: boolean } | null>(null);
  const draftRef = useRef<DailyCountRecord>(draft);
  const pendingCloudRef = useRef<Map<string, DailyCountRecord>>(new Map());
  const flushTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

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

  const showToast = useCallback((message: string, durationMs = 3000) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, durationMs);
  }, []);

  // Complete any redirect-based Google sign-in fallback when returning to the app
  useEffect(() => {
    let active = true;
    getRedirectResult(auth)
      .then((result) => {
        if (active && result?.user) {
          setCloudError(null);
          showToast('Signed in with Google');
        }
      })
      .catch((error) => {
        if (!active) return;
        const msg = getReadableAuthError(error);
        if (msg) {
          setCloudError(msg);
          showToast(msg, 5500);
        }
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  // Load cloud records, persist merged copy locally, and auto-backup any unsynced local records
  useEffect(() => {
    if (!authReady || !user) {
      setCloudKeys(new Set());
      setCloudUpdatedAtMap({});
      setPendingSyncCount(0);
      setLastSyncedAt(null);
      return;
    }

    let cancelled = false;
    setIsLoadingCloud(true);
    setCloudError(null);

    (async () => {
      try {
        await ensureUserProfile(user);
        const [cloudSettings, cloudRecords] = await Promise.all([
          fetchCloudSettings(user.uid),
          fetchCloudRecords(user.uid),
        ]);
        if (cancelled) return;

        let effectiveSettings = settings;
        if (cloudSettings) {
          effectiveSettings = cloudSettings;
          setSettings(cloudSettings);
          saveLocalSettings(cloudSettings);
        } else {
          await saveCloudSettings(user.uid, effectiveSettings);
        }

        const localRecs = loadLocalRecords();
        const merged: Record<string, DailyCountRecord> = { ...localRecs };
        const nextCloudKeys = new Set<string>(Object.keys(cloudRecords));
        const nextCloudUpdated: Record<string, number> = {};
        const toUpload: DailyCountRecord[] = [];

        for (const [k, cloudRec] of Object.entries(cloudRecords)) {
          const cloudMs = cloudRec.updatedAtMs ?? 0;
          nextCloudUpdated[k] = cloudMs;
          const localRec = localRecs[k];
          if (!localRec || cloudMs >= (localRec.updatedAtMs ?? 0)) {
            merged[k] = cloudRec;
          } else {
            toUpload.push(localRec);
          }
        }

        // Also upload any device-only records created before sign-in
        for (const [k, localRec] of Object.entries(localRecs)) {
          if (!nextCloudKeys.has(k)) {
            toUpload.push(localRec);
          }
        }

        for (const rec of toUpload) {
          try {
            const savedCloud = await saveCloudRecord(user.uid, rec, effectiveSettings.items);
            merged[rec.dateKey] = savedCloud;
            nextCloudKeys.add(rec.dateKey);
            nextCloudUpdated[rec.dateKey] = savedCloud.updatedAtMs;
            pendingCloudRef.current.delete(rec.dateKey);
          } catch {
            pendingCloudRef.current.set(rec.dateKey, rec);
          }
        }

        if (cancelled) return;

        saveLocalRecordsBatch(merged);
        setCloudKeys(nextCloudKeys);
        setCloudUpdatedAtMap(nextCloudUpdated);
        setPendingSyncCount(pendingCloudRef.current.size);
        setRecords(merged);
        setLastSyncedAt(Date.now());

        if (merged[selectedDate] && !pendingCloudRef.current.has(selectedDate)) {
          setDraft(merged[selectedDate]);
        }

        if (toUpload.length > 0 && pendingCloudRef.current.size === 0) {
          showToast(`Cloud synced · backed up ${toUpload.length} ${toUpload.length === 1 ? 'day' : 'days'}`);
        }
      } catch (error) {
        if (!cancelled) {
          const msg = getReadableCloudError(error);
          setCloudError(msg);
          showToast(msg, 5000);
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

  // Flush any queued cloud writes when user is authenticated and online
  const flushPendingCloud = useCallback(async () => {
    if (flushTimerRef.current !== null) {
      window.clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    if (!user || !isOnline || pendingCloudRef.current.size === 0) return;

    const batch = Array.from(pendingCloudRef.current.entries());
    pendingCloudRef.current.clear();

    for (const [dateKey, rec] of batch) {
      try {
        const savedCloud = await saveCloudRecord(user.uid, rec, settings.items);
        setRecords((prev) => {
          const current = prev[dateKey];
          if (current && (current.updatedAtMs ?? 0) > (rec.updatedAtMs ?? 0)) {
            return prev;
          }
          const updated = { ...prev, [dateKey]: savedCloud };
          saveLocalRecord(savedCloud);
          return updated;
        });
        setCloudKeys((prev) => {
          const next = new Set(prev);
          next.add(dateKey);
          return next;
        });
        setCloudUpdatedAtMap((prev) => ({ ...prev, [dateKey]: savedCloud.updatedAtMs }));
        setCloudError(null);
        setLastSyncedAt(Date.now());
      } catch (error) {
        // Re-queue failed write so it retries on next edit or manual Backup Now
        if (!pendingCloudRef.current.has(dateKey)) {
          pendingCloudRef.current.set(dateKey, rec);
        }
        setCloudError(getReadableCloudError(error));
      }
    }
    setPendingSyncCount(pendingCloudRef.current.size);
  }, [user, isOnline, settings.items]);

  // Flush pending cloud writes when coming back online or hiding page
  useEffect(() => {
    if (user && isOnline && pendingCloudRef.current.size > 0) {
      void flushPendingCloud();
    }
  }, [user, isOnline, flushPendingCloud]);

  useEffect(() => {
    const handleHide = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingCloud();
      }
    };
    document.addEventListener('visibilitychange', handleHide);
    return () => {
      document.removeEventListener('visibilitychange', handleHide);
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
      }
    };
  }, [flushPendingCloud]);

  // Switch active draft when changing date
  const switchToDate = useCallback(
    (nextDateKey: string) => {
      if (!LIMITS.DATE_KEY_REGEX.test(nextDateKey)) return;
      void flushPendingCloud();
      setSelectedDate(nextDateKey);
      const existing = records[nextDateKey];
      const nextDraft = existing
        ? { ...structuredClone(existing), stockIn: Array.isArray(existing.stockIn) ? structuredClone(existing.stockIn) : [] }
        : createEmptyRecord(nextDateKey, settings.items);
      draftRef.current = nextDraft;
      setDraft(nextDraft);
    },
    [records, settings.items, flushPendingCloud],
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
    const keys = new Set<string>(Object.keys(records));
    pendingCloudRef.current.forEach((_, k) => keys.add(k));
    let count = 0;
    keys.forEach((k) => {
      const rec = records[k];
      if (!cloudKeys.has(k)) {
        count += 1;
      } else if (rec && (rec.updatedAtMs ?? 0) > (cloudUpdatedAtMap[k] ?? 0)) {
        count += 1;
      }
    });
    return Math.max(count, pendingSyncCount);
  }, [user, records, cloudKeys, cloudUpdatedAtMap, pendingSyncCount]);

  // Immediately save any edit to device storage and queue debounced cloud sync
  const persistRecord = useCallback(
    (next: DailyCountRecord) => {
      const toSave: DailyCountRecord = {
        ...next,
        dateKey: selectedDate,
        dayLabel: getWeekdayName(selectedDate),
        grandTotal: computeGrandTotal(next.entries, activeCategories, next.stockIn),
        notes: next.notes.slice(0, LIMITS.NOTES_MAX),
        updatedAtMs: Date.now(),
      };
      draftRef.current = toSave;
      setDraft(toSave);

      const nextLocal = saveLocalRecord(toSave);
      setRecords((prev) => ({ ...prev, ...nextLocal, [selectedDate]: toSave }));

      if (user) {
        pendingCloudRef.current.set(selectedDate, toSave);
        setPendingSyncCount(pendingCloudRef.current.size);
        if (isOnline) {
          if (flushTimerRef.current !== null) {
            window.clearTimeout(flushTimerRef.current);
          }
          flushTimerRef.current = window.setTimeout(() => {
            void flushPendingCloud();
          }, 700);
        }
      }
    },
    [selectedDate, activeCategories, user, isOnline, flushPendingCloud],
  );

  const applyDraftUpdate = useCallback(
    (updater: (prev: DailyCountRecord) => DailyCountRecord) => {
      const next = updater(draftRef.current);
      persistRecord(next);
    },
    [persistRecord],
  );

  const getOrderCodes = useCallback(() => {
    const totals = new Map<string, number>();
    for (const item of draftRef.current.odItems) {
      const c = item.code.trim().toUpperCase();
      if (!c) continue;
      totals.set(c, (totals.get(c) ?? 0) + parseBatchExpression(item.qty).value);
    }

    const ordered: string[] = [];
    const seen = new Set<string>();
    const addCodeOnce = (raw: string) => {
      const c = raw.trim().toUpperCase();
      if (!c || seen.has(c)) return;
      seen.add(c);
      ordered.push(c);
    };

    for (const code of DEFAULT_ORDER_CODES) addCodeOnce(code);
    for (const cat of activeCategories) addCodeOnce(cat.code);
    for (const code of totals.keys()) addCodeOnce(code);

    return [
      ...ordered.filter((c) => (totals.get(c) ?? 0) > 0),
      ...ordered.filter((c) => (totals.get(c) ?? 0) <= 0),
    ];
  }, [activeCategories]);

  const computeNextCell = useCallback(
    (current: ActiveCell, direction: NavDirection): ActiveCell | null => {
      if (direction === 'close') return null;

      if (current.field === 'order') {
        const orderCodes = getOrderCodes();
        const idx = orderCodes.indexOf(current.code.trim().toUpperCase());
        if (idx < 0) return null;
        if (direction === 'up' || direction === 'prev' || direction === 'left') {
          return idx > 0 ? { code: orderCodes[idx - 1], field: 'order' } : current;
        }
        return idx < orderCodes.length - 1
          ? { code: orderCodes[idx + 1], field: 'order' }
          : direction === 'next'
            ? null
            : current;
      }

      const rowOrder: (CountFieldKey | 'in')[] = [
        ...COUNT_COLUMNS.map((c) => c.key),
        'in',
      ];
      const colIdx = rowOrder.indexOf(current.field);
      const rowIdx = activeCategories.findIndex((c) => c.code === current.code);
      if (colIdx < 0 || rowIdx < 0) return null;

      if (direction === 'right') {
        if (colIdx < rowOrder.length - 1) {
          return { code: current.code, field: rowOrder[colIdx + 1] };
        }
        if (rowIdx < activeCategories.length - 1) {
          return { code: activeCategories[rowIdx + 1].code, field: rowOrder[0] };
        }
        return current;
      }

      if (direction === 'left') {
        if (colIdx > 0) {
          return { code: current.code, field: rowOrder[colIdx - 1] };
        }
        if (rowIdx > 0) {
          return { code: activeCategories[rowIdx - 1].code, field: rowOrder[rowOrder.length - 1] };
        }
        return current;
      }

      if (direction === 'down') {
        if (rowIdx < activeCategories.length - 1) {
          return { code: activeCategories[rowIdx + 1].code, field: current.field };
        }
        return current;
      }

      if (direction === 'up') {
        if (rowIdx > 0) {
          return { code: activeCategories[rowIdx - 1].code, field: current.field };
        }
        return current;
      }

      if (direction === 'prev') {
        if (colIdx > 0) {
          return { code: current.code, field: rowOrder[colIdx - 1] };
        }
        if (rowIdx > 0) {
          return { code: activeCategories[rowIdx - 1].code, field: rowOrder[rowOrder.length - 1] };
        }
        return current;
      }

      // 'next'
      if (colIdx < rowOrder.length - 1) {
        return { code: current.code, field: rowOrder[colIdx + 1] };
      }
      if (rowIdx < activeCategories.length - 1) {
        return { code: activeCategories[rowIdx + 1].code, field: rowOrder[0] };
      }
      return null;
    },
    [activeCategories, getOrderCodes],
  );

  // Scroll newly focused or active cell into view on mobile / tablet screens
  useEffect(() => {
    const target = activeCell ?? focusedCell;
    if (!target) return;
    const selector = `[data-cell-key="${target.code}:${target.field}"]`;
    const el = document.querySelector<HTMLElement>(selector);
    if (el) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [activeCell, focusedCell]);

  // Global Bluetooth keyboard navigation & direct typing when keypad is closed
  useEffect(() => {
    if (activeCell || shareRecord || (tab !== 'today' && tab !== 'od')) return;

    const handleGlobalKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const defaultCell: ActiveCell | null =
        tab === 'od'
          ? getOrderCodes()[0]
            ? { code: getOrderCodes()[0], field: 'order' }
            : null
          : activeCategories[0]
            ? { code: activeCategories[0].code, field: 'display' }
            : null;

      if (!defaultCell) return;

      const currentCell: ActiveCell =
        focusedCell &&
        ((tab === 'od' && focusedCell.field === 'order') ||
          (tab === 'today' && focusedCell.field !== 'order'))
          ? focusedCell
          : defaultCell;

      const key = e.key;
      if (key === 'ArrowRight' || key === 'ArrowLeft' || key === 'ArrowDown' || key === 'ArrowUp') {
        e.preventDefault();
        if (!focusedCell || (tab === 'od' && focusedCell.field !== 'order') || (tab === 'today' && focusedCell.field === 'order')) {
          setFocusedCell(defaultCell);
          return;
        }
        const dir: NavDirection =
          key === 'ArrowRight'
            ? 'right'
            : key === 'ArrowLeft'
              ? 'left'
              : key === 'ArrowDown'
                ? 'down'
                : 'up';
        const next = computeNextCell(currentCell, dir);
        if (next) setFocusedCell(next);
        return;
      }

      if (key === 'Enter' || key === ' ') {
        e.preventDefault();
        setTypedSeed(null);
        setFocusedCell(currentCell);
        setActiveCell(currentCell);
        return;
      }

      if (/^[0-9]$/.test(key) || key === '+' || key === ',') {
        e.preventDefault();
        setFocusedCell(currentCell);
        setTypedSeed(key === '+' ? '' : key === ',' ? '' : key);
        setActiveCell(currentCell);
      }
    };

    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [activeCell, shareRecord, tab, focusedCell, activeCategories, getOrderCodes, computeNextCell]);

  // Commit keypad edit for a cell (main register, Stock In column, or separate Order count)
  const handleCommitCell = (expr: string, move: NavDirection) => {
    if (!activeCell) return;
    const { code, field } = activeCell;

    if (field === 'order') {
      const parsed = parseBatchExpression(expr);
      const upperCode = code.trim().toUpperCase();
      applyDraftUpdate((prev) => {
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
    } else if (field === 'in') {
      const parsed = parseBatchExpression(expr);
      applyDraftUpdate((prev) => {
        const currentItems = prev.stockIn ?? [];
        const matching = currentItems.filter((it) => it.code === code);
        const others = currentItems.filter((it) => it.code !== code);
        if (parsed.value <= 0) {
          return {
            ...prev,
            stockIn: others,
            grandTotal: computeGrandTotal(prev.entries, activeCategories, others),
          };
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
      applyDraftUpdate((prev) => {
        const nextEntry = computeEntryWithField(prev.entries[code], field, expr);
        const nextEntries = { ...prev.entries, [code]: nextEntry };
        return {
          ...prev,
          entries: nextEntries,
          grandTotal: computeGrandTotal(nextEntries, activeCategories, prev.stockIn),
        };
      });
    }

    setTypedSeed(null);
    const nextCell = computeNextCell(activeCell, move);
    setFocusedCell(nextCell ?? activeCell);
    setActiveCell(nextCell);
  };

  const handleOdChange = (nextItems: OdItem[]) => {
    applyDraftUpdate((prev) => ({ ...prev, odItems: nextItems }));
  };

  const handleAddOrderCode = (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, LIMITS.CATEGORY_CODE_MAX);
    if (!cleaned) return;
    applyDraftUpdate((prev) => {
      const existsInOd = prev.odItems.some(
        (it) => it.code.trim().toUpperCase() === cleaned,
      );
      const existsInActive = activeCategories.some((c) => c.code === cleaned);
      const existsInDefault = DEFAULT_ORDER_CODES.includes(cleaned);
      if (
        existsInOd ||
        existsInActive ||
        existsInDefault ||
        prev.odItems.length >= LIMITS.OD_ITEMS_MAX
      ) {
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
    setActiveCell({ code: cleaned, field: 'order' });
  };

  const handleDeleteDate = async (dateKey: string) => {
    pendingCloudRef.current.delete(dateKey);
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
      const empty = createEmptyRecord(dateKey, settings.items);
      draftRef.current = empty;
      setDraft(empty);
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
    if (isSigningIn) return;
    if (isEmbeddedWebView()) {
      const msg =
        'Google blocks sign-in inside the APK. Open the web app in Chrome (Add to Home Screen) to use Cloud Backup.';
      setCloudError(msg);
      showToast(msg, 6000);
      return;
    }

    setIsSigningIn(true);
    setCloudError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google');
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError) {
          const msg = getReadableAuthError(redirectError);
          if (msg) {
            setCloudError(msg);
            showToast(msg, 5500);
          }
        }
      } else {
        const msg = getReadableAuthError(error);
        if (msg) {
          setCloudError(msg);
          showToast(msg, 5500);
        }
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      pendingCloudRef.current.clear();
      setPendingSyncCount(0);
      setCloudKeys(new Set());
      setCloudUpdatedAtMap({});
      setCloudError(null);
      setLastSyncedAt(null);
      await signOut(auth);
      showToast('Signed out');
    } catch {
      showToast('Could not sign out');
    }
  };

  const handleSyncLocalToCloud = async () => {
    if (!user) {
      await handleSignIn();
      return;
    }
    if (!isOnline) {
      const msg = 'No internet connection — cannot backup right now.';
      setCloudError(msg);
      showToast(msg, 4500);
      return;
    }

    setIsSaving(true);
    setCloudError(null);
    try {
      await ensureUserProfile(user);

      // Build complete map of local records including latest active draft
      const candidateMap: Record<string, DailyCountRecord> = { ...records };
      const currentDraft = draftRef.current;
      const draftHasData =
        currentDraft.grandTotal > 0 ||
        currentDraft.odItems.length > 0 ||
        (currentDraft.stockIn?.length ?? 0) > 0 ||
        currentDraft.notes.trim().length > 0;
      if (draftHasData || candidateMap[currentDraft.dateKey]) {
        candidateMap[currentDraft.dateKey] = currentDraft;
      }
      pendingCloudRef.current.forEach((rec, key) => {
        candidateMap[key] = rec;
      });

      const keysToUpload = Object.keys(candidateMap).filter((k) => {
        if (pendingCloudRef.current.has(k)) return true;
        if (!cloudKeys.has(k)) return true;
        return (candidateMap[k].updatedAtMs ?? 0) > (cloudUpdatedAtMap[k] ?? 0);
      });

      const uploadedKeys = new Set(cloudKeys);
      const updatedMap: Record<string, number> = { ...cloudUpdatedAtMap };
      const updatedRecords: Record<string, DailyCountRecord> = { ...records };

      for (const key of keysToUpload) {
        const savedCloud = await saveCloudRecord(user.uid, candidateMap[key], settings.items);
        uploadedKeys.add(key);
        updatedMap[key] = savedCloud.updatedAtMs;
        updatedRecords[key] = savedCloud;
        pendingCloudRef.current.delete(key);
      }

      await saveCloudSettings(user.uid, settings);

      // Also pull latest records from cloud so multi-device changes appear right away
      const cloudRecords = await fetchCloudRecords(user.uid);
      for (const [k, cloudRec] of Object.entries(cloudRecords)) {
        uploadedKeys.add(k);
        const cloudMs = cloudRec.updatedAtMs ?? 0;
        updatedMap[k] = Math.max(updatedMap[k] ?? 0, cloudMs);
        if (!updatedRecords[k] || cloudMs >= (updatedRecords[k].updatedAtMs ?? 0)) {
          updatedRecords[k] = cloudRec;
        }
      }

      saveLocalRecordsBatch(updatedRecords);
      setRecords(updatedRecords);
      setCloudKeys(uploadedKeys);
      setCloudUpdatedAtMap(updatedMap);
      setPendingSyncCount(pendingCloudRef.current.size);
      setLastSyncedAt(Date.now());

      if (updatedRecords[selectedDate] && !pendingCloudRef.current.has(selectedDate)) {
        setDraft(updatedRecords[selectedDate]);
      }

      showToast(
        keysToUpload.length > 0
          ? `Backed up ${keysToUpload.length} ${keysToUpload.length === 1 ? 'day' : 'days'} to cloud`
          : 'All days are backed up to cloud',
      );
    } catch (error) {
      const msg = getReadableCloudError(error);
      setCloudError(msg);
      setPendingSyncCount(pendingCloudRef.current.size);
      showToast(msg, 5500);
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
  const activeNavIndex = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.key === tab),
  );

  return (
    <div className="min-h-[100dvh] bg-[#FAFAFF] text-[#1E1B4B] flex flex-col">
      {/* Top Bar — Rich Royal Purple bar with white wordmark & safe-area padding */}
      <header className="no-print sticky top-0 z-30 bg-[#6D28D9] border-b border-[#5B21B6] shadow-sm pt-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-[54px] lg:h-[64px] flex items-center justify-between gap-8">
          {/* Zone 1: Taqwa Stock (big white) + by AKTK (small soft white) */}
          <button
            type="button"
            onClick={() => setTab('today')}
            className="inline-flex items-baseline gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="font-display text-lg lg:text-xl font-bold tracking-tight text-white">
              Taqwa Stock
            </span>
            <span className="text-[10px] lg:text-[11px] font-semibold tracking-wide text-white/80">
              by AKTK
            </span>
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
                  className={`relative py-2 text-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-white font-semibold'
                      : 'text-white/75 font-medium hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-white rounded-full"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

        </div>
      </header>

      {/* Main Content — Swipe left/right across the screen to switch tabs */}
      <main
        className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5 pb-[calc(84px+env(safe-area-inset-bottom))] lg:pb-12"
        onTouchStart={(e) => {
          if (e.touches.length !== 1 || activeCell || shareRecord || menuOpen) {
            swipeStartRef.current = null;
            return;
          }
          const target = e.target as HTMLElement | null;
          let blocked = false;
          if (target) {
            if (target.closest('input, textarea, select')) {
              blocked = true;
            } else {
              const scrollBox = target.closest<HTMLElement>('[data-scroll-table="true"]');
              if (scrollBox && scrollBox.scrollWidth > scrollBox.clientWidth + 4) {
                blocked = true;
              }
            }
          }
          swipeStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
            time: Date.now(),
            blocked,
          };
        }}
        onTouchEnd={(e) => {
          const start = swipeStartRef.current;
          swipeStartRef.current = null;
          if (!start || start.blocked || e.changedTouches.length !== 1) return;
          const dx = e.changedTouches[0].clientX - start.x;
          const dy = e.changedTouches[0].clientY - start.y;
          const dt = Date.now() - start.time;
          if (dt > 650 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;

          const currentIdx = NAV_ITEMS.findIndex((i) => i.key === tab);
          if (dx < 0 && currentIdx < NAV_ITEMS.length - 1) {
            setTab(NAV_ITEMS[currentIdx + 1].key);
          } else if (dx > 0 && currentIdx > 0) {
            setTab(NAV_ITEMS[currentIdx - 1].key);
          }
        }}
      >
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
            className="no-print fixed bottom-[calc(74px+env(safe-area-inset-bottom))] lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-32px)] px-4 py-2.5 rounded-xl bg-[#1E1B4B] text-white text-xs sm:text-sm font-medium shadow-lg text-center"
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
                  className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E9E5F5] bg-white flex items-center justify-center text-[#1E1B4B] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <label className="relative flex-1 sm:flex-none min-h-[44px] px-4 rounded-xl border border-[#E9E5F5] bg-white flex items-center justify-between gap-3 cursor-pointer hover:border-[#7C3AED] transition-colors">
                  <div className="min-w-0">
                    <div className="font-mono text-sm font-semibold text-[#1E1B4B] leading-tight">
                      {formatShortDate(selectedDate)}
                    </div>
                    <div className="text-[11px] text-[#5B5675] leading-tight">
                      {getWeekdayName(selectedDate)}
                    </div>
                  </div>
                  <CalendarDays className="w-4 h-4 text-[#5B5675] shrink-0" />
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
                  className="min-w-[44px] min-h-[44px] rounded-xl border border-[#E9E5F5] bg-white flex items-center justify-center text-[#1E1B4B] hover:bg-[#F3F4F6] cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>

                {!isToday && (
                  <button
                    type="button"
                    onClick={() => switchToDate(toDateKey(new Date()))}
                    className="min-h-[44px] px-3 rounded-xl border border-[#E9E5F5] bg-white text-xs font-semibold text-[#1E1B4B] hover:bg-[#F3F4F6] cursor-pointer whitespace-nowrap"
                  >
                    Today
                  </button>
                )}
              </div>

              <div className="no-print flex flex-wrap items-center gap-2">
                <PWAInstallButton compact />
                <button
                  type="button"
                  onClick={() => setTab('od')}
                  className="min-h-[40px] px-4 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] text-xs font-bold text-[#6D28D9] hover:bg-[#EDE9FE] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                  className="min-h-[40px] px-3.5 rounded-xl border border-[#E9E5F5] bg-white text-xs font-semibold text-[#1E1B4B] hover:bg-[#FAFAFF] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
                    className="min-w-[40px] min-h-[40px] rounded-xl border border-[#E9E5F5] bg-white text-[#1E1B4B] hover:bg-[#FAFAFF] inline-flex items-center justify-center cursor-pointer"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {menuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#E9E5F5] bg-white shadow-xl p-1.5 z-50"
                    >
                      {!user ? (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={isSigningIn}
                          onClick={() => {
                            setMenuOpen(false);
                            void handleSignIn();
                          }}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center gap-3 hover:bg-[#FAFAFF] disabled:opacity-60 transition-colors cursor-pointer"
                        >
                          <CloudUpload className="w-4 h-4 text-[#6D28D9] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#1E1B4B] leading-tight">
                              {isSigningIn ? 'Signing in...' : 'Backup to cloud'}
                            </div>
                            <div className="text-[11px] text-[#5B5675] leading-tight mt-0.5">
                              Sign in with Google
                            </div>
                          </div>
                        </button>
                      ) : (
                        <>
                          <div className="px-3 py-2 border-b border-[#E9E5F5] mb-1">
                            <div className="text-xs font-bold text-[#1E1B4B] truncate">
                              Cloud backup active
                            </div>
                            <div className="text-[11px] text-[#5B5675] truncate">
                              {user.email}
                            </div>
                          </div>
                          <button
                            type="button"
                            role="menuitem"
                            disabled={isSaving}
                            onClick={() => {
                              setMenuOpen(false);
                              void handleSyncLocalToCloud();
                            }}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl text-left flex items-center gap-3 hover:bg-[#F5F3FF] disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <Cloud className="w-4 h-4 text-[#6D28D9] shrink-0" />
                            <span className="text-sm font-semibold text-[#1E1B4B]">
                              {isSaving
                                ? 'Backing up...'
                                : localUnsyncedCount > 0
                                  ? `Backup ${localUnsyncedCount} ${localUnsyncedCount === 1 ? 'day' : 'days'}`
                                  : 'Backup now'}
                            </span>
                          </button>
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
            <div className="hidden print:block pb-2 border-b border-[#1E1B4B]">
              <h1 className="text-xl font-bold">
                {settings.shopName || 'Taqwa Stock by AKTK'} — {formatShortDate(selectedDate)} ({getWeekdayName(selectedDate)})
              </h1>
            </div>

            {/* Full-width main counting register */}
            <div className="w-full">
              {isLoadingCloud ? (
                <div className="bg-white border border-[#E9E5F5] rounded-2xl p-6 space-y-3 animate-pulse">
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
                  focusedCell={
                    focusedCell && focusedCell.field !== 'order'
                      ? { code: focusedCell.code, field: focusedCell.field }
                      : null
                  }
                  onCellTap={(code, field) => {
                    setTypedSeed(null);
                    setFocusedCell({ code, field });
                    setActiveCell({ code, field });
                  }}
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
          />
        )}

        {/* DEDICATED ORDER COUNT TAB */}
        {tab === 'od' && (
          <div className="max-w-2xl space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#1E1B4B] leading-tight">
                  Order Count
                </h2>
                <p className="text-xs font-medium text-[#5B5675] mt-0.5">
                  {formatShortDate(selectedDate)} · {getWeekdayName(selectedDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('today')}
                className="min-h-[44px] px-4 rounded-xl border border-[#E9E5F5] bg-white text-sm font-bold text-[#1E1B4B] hover:bg-[#FAFAFF] cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Count</span>
              </button>
            </div>
            <OrderCountTable
              categories={settings.items}
              odItems={draft.odItems}
              focusedCode={focusedCell?.field === 'order' ? focusedCell.code : null}
              onCellTap={(code) => {
                setTypedSeed(null);
                setFocusedCell({ code, field: 'order' });
                setActiveCell({ code, field: 'order' });
              }}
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
            isSigningIn={isSigningIn}
            lastSyncedAt={lastSyncedAt}
            cloudError={cloudError}
            onSaveSettings={(next) => void handleSaveSettings(next)}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
            onSyncLocalToCloud={() => void handleSyncLocalToCloud()}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar — Clean tap navigation with animated indicator */}
      <nav
        aria-label="Mobile navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E9E5F5] pb-safe select-none"
      >
        <div className="relative grid grid-cols-4 h-[62px]">
          {/* Animated sliding indicator bar */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-0 left-0 w-1/4 h-[3px] flex justify-center transition-transform duration-200 ease-out ${NAV_INDICATOR_POS[activeNavIndex]}`}
          >
            <span className="w-10 h-full rounded-b-full bg-[#7C3AED]" />
          </span>

          {/* Soft sliding background highlight */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-1.5 left-0 w-1/4 px-1.5 transition-transform duration-200 ease-out ${NAV_INDICATOR_POS[activeNavIndex]}`}
          >
            <span className="block w-full h-full rounded-xl bg-[#F5F3FF]" />
          </span>

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`relative z-10 flex flex-col items-center justify-center gap-1 min-h-[48px] transition-colors cursor-pointer ${
                  active ? 'text-[#7C3AED]' : 'text-[#64748B]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 1.75} />
                <span className={`text-[11px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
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
            : typedSeed !== null
              ? typedSeed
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
        onClose={() => {
          setTypedSeed(null);
          setActiveCell(null);
        }}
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
