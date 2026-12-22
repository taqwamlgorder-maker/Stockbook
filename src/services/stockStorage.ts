import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_CATEGORIES,
  EMPTY_ENTRY,
  LIMITS,
  type CategoryEntry,
  type CategoryItem,
  type CategorySettingsData,
  type DailyCountRecord,
  type OdItem,
  type StockInItem,
} from '../types/stock';
import { computeGrandTotal, getWeekdayName, normalizeCategoryCode, parseBatchExpression } from '../utils/expression';

const LOCAL_RECORDS_KEY = 'stockbook_local_records_v1';
const LOCAL_SETTINGS_KEY = 'stockbook_local_settings_v1';

function sanitizeEntries(
  rawEntries: Record<string, CategoryEntry>,
): Record<string, CategoryEntry> {
  const sanitized: Record<string, CategoryEntry> = {};
  const keys = Object.keys(rawEntries).slice(0, LIMITS.CATEGORY_COUNT_MAX);

  for (const rawKey of keys) {
    const code = normalizeCategoryCode(rawKey);
    if (!code) continue;
    const item = rawEntries[rawKey] ?? EMPTY_ENTRY;
    const displayExpr = String(item.displayExpr ?? '').slice(0, LIMITS.EXPR_MAX);
    const boxExpr = String(item.boxExpr ?? '').slice(0, LIMITS.EXPR_MAX);
    const trayExpr = String(item.trayExpr ?? '').slice(0, LIMITS.EXPR_MAX);
    const transferExpr = String(item.transferExpr ?? '').slice(0, LIMITS.EXPR_MAX);
    const repairExpr = String(item.repairExpr ?? '').slice(0, LIMITS.EXPR_MAX);

    const display = parseBatchExpression(displayExpr).value;
    const box = parseBatchExpression(boxExpr).value;
    const tray = parseBatchExpression(trayExpr).value;
    const transfer = parseBatchExpression(transferExpr).value;
    const repair = parseBatchExpression(repairExpr).value;

    sanitized[code] = {
      displayExpr,
      boxExpr,
      trayExpr,
      transferExpr,
      repairExpr,
      display,
      box,
      tray,
      transfer,
      repair,
      total: Math.min(display + box + tray + transfer + repair, LIMITS.GRAND_TOTAL_MAX),
    };
  }
  return sanitized;
}

function sanitizeOdItems(rawItems: OdItem[]): OdItem[] {
  return rawItems.slice(0, LIMITS.OD_ITEMS_MAX).map((item, idx) => ({
    id: String(item.id || `od-${idx}`).slice(0, 60).replace(/[^a-zA-Z0-9_\-]/g, '') || `od-${idx}`,
    code: normalizeCategoryCode(item.code || 'ITEM') || 'ITEM',
    qty: String(item.qty ?? '').slice(0, 16),
    note: String(item.note ?? '').slice(0, LIMITS.OD_NOTE_MAX),
    checked: Boolean(item.checked),
  }));
}

function sanitizeStockIn(rawItems: StockInItem[]): StockInItem[] {
  return rawItems.slice(0, LIMITS.STOCK_IN_MAX).map((item, idx) => {
    const qtyExpr = String(item.qtyExpr ?? item.qty ?? '').slice(0, LIMITS.EXPR_MAX);
    const parsedQty = parseBatchExpression(qtyExpr).value;
    return {
      id: String(item.id || `in-${idx}`).slice(0, 60).replace(/[^a-zA-Z0-9_\-]/g, '') || `in-${idx}`,
      code: normalizeCategoryCode(item.code || 'ITEM') || 'ITEM',
      qtyExpr,
      qty: parsedQty,
      source: String(item.source ?? '').trim().slice(0, LIMITS.STOCK_IN_SOURCE_MAX),
    };
  });
}

function sanitizeCategories(rawItems: CategoryItem[]): CategoryItem[] {
  const seen = new Set<string>();
  const cleaned: CategoryItem[] = [];
  for (const item of rawItems) {
    const code = normalizeCategoryCode(item.code);
    if (!code || seen.has(code)) continue;
    seen.add(code);
    cleaned.push({
      code,
      label: String(item.label || code).trim().slice(0, LIMITS.CATEGORY_LABEL_MAX) || code,
      active: Boolean(item.active),
    });
    if (cleaned.length >= LIMITS.CATEGORY_COUNT_MAX) break;
  }
  return cleaned.length > 0 ? cleaned : [...DEFAULT_CATEGORIES];
}

// ---------- Local Storage Fallback ----------

export function loadLocalRecords(): Record<string, DailyCountRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_RECORDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DailyCountRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalRecord(record: DailyCountRecord): Record<string, DailyCountRecord> {
  const all = loadLocalRecords();
  all[record.dateKey] = {
    ...record,
    entries: sanitizeEntries(record.entries),
    odItems: sanitizeOdItems(record.odItems),
    stockIn: sanitizeStockIn(Array.isArray(record.stockIn) ? record.stockIn : []),
    updatedAtMs:
      typeof record.updatedAtMs === 'number' && Number.isFinite(record.updatedAtMs) && record.updatedAtMs > 0
        ? record.updatedAtMs
        : Date.now(),
  };
  try {
    localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(all));
  } catch {
    // Storage quota or unavailable
  }
  return all;
}

export function saveLocalRecordsBatch(records: Record<string, DailyCountRecord>): void {
  const cleaned: Record<string, DailyCountRecord> = {};
  for (const [key, record] of Object.entries(records)) {
    if (!LIMITS.DATE_KEY_REGEX.test(key)) continue;
    cleaned[key] = {
      ...record,
      dateKey: key,
      entries: sanitizeEntries(record.entries ?? {}),
      odItems: sanitizeOdItems(Array.isArray(record.odItems) ? record.odItems : []),
      stockIn: sanitizeStockIn(Array.isArray(record.stockIn) ? record.stockIn : []),
      updatedAtMs:
        typeof record.updatedAtMs === 'number' && Number.isFinite(record.updatedAtMs)
          ? record.updatedAtMs
          : 0,
    };
  }
  try {
    localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(cleaned));
  } catch {
    // Storage quota or unavailable
  }
}

export function deleteLocalRecord(dateKey: string): Record<string, DailyCountRecord> {
  const all = loadLocalRecords();
  delete all[dateKey];
  try {
    localStorage.setItem(LOCAL_RECORDS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage error
  }
  return all;
}

export function loadLocalSettings(): CategorySettingsData {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    if (!raw) {
      return { shopName: '', items: [...DEFAULT_CATEGORIES] };
    }
    const parsed = JSON.parse(raw) as CategorySettingsData;
    return {
      shopName: String(parsed.shopName ?? '').slice(0, LIMITS.SHOP_NAME_MAX),
      items: sanitizeCategories(Array.isArray(parsed.items) ? parsed.items : DEFAULT_CATEGORIES),
    };
  } catch {
    return { shopName: '', items: [...DEFAULT_CATEGORIES] };
  }
}

export function saveLocalSettings(settings: CategorySettingsData): CategorySettingsData {
  const cleaned: CategorySettingsData = {
    shopName: String(settings.shopName ?? '').trim().slice(0, LIMITS.SHOP_NAME_MAX),
    items: sanitizeCategories(settings.items),
  };
  try {
    localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore storage error
  }
  return cleaned;
}

// ---------- Firestore Sync ----------

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const payload = {
      displayName: (user.displayName ?? '').slice(0, LIMITS.DISPLAY_NAME_MAX),
      email: (user.email ?? '').slice(0, LIMITS.EMAIL_MAX),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        uid: user.uid,
        ...payload,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudSettings(uid: string): Promise<CategorySettingsData | null> {
  const path = `users/${uid}/settings/categories`;
  const ref = doc(db, 'users', uid, 'settings', 'categories');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      shopName: String(data.shopName ?? '').slice(0, LIMITS.SHOP_NAME_MAX),
      items: sanitizeCategories(Array.isArray(data.items) ? data.items : DEFAULT_CATEGORIES),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudSettings(
  uid: string,
  settings: CategorySettingsData,
): Promise<CategorySettingsData> {
  const path = `users/${uid}/settings/categories`;
  const ref = doc(db, 'users', uid, 'settings', 'categories');
  const cleaned: CategorySettingsData = {
    shopName: String(settings.shopName ?? '').trim().slice(0, LIMITS.SHOP_NAME_MAX),
    items: sanitizeCategories(settings.items),
  };
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        shopName: cleaned.shopName,
        items: cleaned.items,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        shopName: cleaned.shopName,
        items: cleaned.items,
        updatedAt: serverTimestamp(),
      });
    }
    return cleaned;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudRecords(uid: string): Promise<Record<string, DailyCountRecord>> {
  const path = `users/${uid}/dailyCounts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'dailyCounts'),
      where('ownerId', '==', uid),
      limit(90),
    );
    const snap = await getDocs(q);
    const records: Record<string, DailyCountRecord> = {};
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const dateKey = String(d.dateKey ?? docSnap.id);
      if (!LIMITS.DATE_KEY_REGEX.test(dateKey)) return;
      const updatedTs = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : 0;
      records[dateKey] = {
        dateKey,
        dayLabel: String(d.dayLabel ?? getWeekdayName(dateKey)).slice(0, LIMITS.DAY_LABEL_MAX),
        entries: sanitizeEntries((d.entries ?? {}) as Record<string, CategoryEntry>),
        odItems: sanitizeOdItems(Array.isArray(d.odItems) ? (d.odItems as OdItem[]) : []),
        stockIn: sanitizeStockIn(Array.isArray(d.stockIn) ? (d.stockIn as StockInItem[]) : []),
        grandTotal: Math.min(Math.max(0, Number(d.grandTotal) || 0), LIMITS.GRAND_TOTAL_MAX),
        notes: String(d.notes ?? '').slice(0, LIMITS.NOTES_MAX),
        updatedAtMs: updatedTs,
      };
    });
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudRecord(
  uid: string,
  record: DailyCountRecord,
  categories: CategoryItem[],
): Promise<DailyCountRecord> {
  if (!LIMITS.DATE_KEY_REGEX.test(record.dateKey)) {
    throw new Error('Invalid date key format.');
  }
  const path = `users/${uid}/dailyCounts/${record.dateKey}`;
  const ref = doc(db, 'users', uid, 'dailyCounts', record.dateKey);
  const sanitizedEntries = sanitizeEntries(record.entries);
  const sanitizedOd = sanitizeOdItems(record.odItems);
  const sanitizedStockIn = sanitizeStockIn(Array.isArray(record.stockIn) ? record.stockIn : []);
  const grandTotal = computeGrandTotal(sanitizedEntries, categories, sanitizedStockIn);
  const dayLabel = (record.dayLabel || getWeekdayName(record.dateKey)).slice(0, LIMITS.DAY_LABEL_MAX);
  const notes = String(record.notes ?? '').slice(0, LIMITS.NOTES_MAX);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        dayLabel,
        entries: sanitizedEntries,
        odItems: sanitizedOd,
        stockIn: sanitizedStockIn,
        grandTotal,
        notes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        dateKey: record.dateKey,
        dayLabel,
        entries: sanitizedEntries,
        odItems: sanitizedOd,
        stockIn: sanitizedStockIn,
        grandTotal,
        notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      dateKey: record.dateKey,
      dayLabel,
      entries: sanitizedEntries,
      odItems: sanitizedOd,
      stockIn: sanitizedStockIn,
      grandTotal,
      notes,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudRecord(uid: string, dateKey: string): Promise<void> {
  if (!LIMITS.DATE_KEY_REGEX.test(dateKey)) return;
  const path = `users/${uid}/dailyCounts/${dateKey}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'dailyCounts', dateKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
