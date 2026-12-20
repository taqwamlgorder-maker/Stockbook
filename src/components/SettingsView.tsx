import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowUp,
  CloudUpload,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  Plus,
  RotateCcw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  LIMITS,
  type CategoryItem,
  type CategorySettingsData,
} from '../types/stock';
import { normalizeCategoryCode } from '../utils/expression';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  user: User | null;
  settings: CategorySettingsData;
  localUnsyncedCount: number;
  isSyncing: boolean;
  onSaveSettings: (next: CategorySettingsData) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncLocalToCloud: () => void;
  onLoadSample: () => void;
}

export function SettingsView({
  user,
  settings,
  localUnsyncedCount,
  isSyncing,
  onSaveSettings,
  onSignIn,
  onSignOut,
  onSyncLocalToCloud,
  onLoadSample,
}: SettingsViewProps) {
  const [shopName, setShopName] = useState(settings.shopName);
  const [newCode, setNewCode] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSaveShopName = (e: FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...settings,
      shopName: shopName.trim().slice(0, LIMITS.SHOP_NAME_MAX),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleAddCategory = (e: FormEvent) => {
    e.preventDefault();
    const code = normalizeCategoryCode(newCode);
    if (!code || settings.items.length >= LIMITS.CATEGORY_COUNT_MAX) return;
    if (settings.items.some((c) => c.code === code)) return;

    const nextItems: CategoryItem[] = [
      ...settings.items,
      {
        code,
        label: newLabel.trim().slice(0, LIMITS.CATEGORY_LABEL_MAX) || code,
        active: true,
      },
    ];
    onSaveSettings({ ...settings, items: nextItems });
    setNewCode('');
    setNewLabel('');
  };

  const updateLabel = (code: string, label: string) => {
    onSaveSettings({
      ...settings,
      items: settings.items.map((it) =>
        it.code === code ? { ...it, label: label.slice(0, LIMITS.CATEGORY_LABEL_MAX) } : it,
      ),
    });
  };

  const toggleActive = (code: string) => {
    const activeCount = settings.items.filter((c) => c.active).length;
    const target = settings.items.find((c) => c.code === code);
    if (target?.active && activeCount <= 1) return;
    onSaveSettings({
      ...settings,
      items: settings.items.map((it) => (it.code === code ? { ...it, active: !it.active } : it)),
    });
  };

  const moveItem = (index: number, delta: number) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= settings.items.length) return;
    const copy = [...settings.items];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    onSaveSettings({ ...settings, items: copy });
  };

  const removeItem = (code: string) => {
    if (settings.items.length <= 1) return;
    onSaveSettings({
      ...settings,
      items: settings.items.filter((it) => it.code !== code),
    });
  };

  const resetDefaults = () => {
    onSaveSettings({
      ...settings,
      items: [...DEFAULT_CATEGORIES],
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left column: Register categories & shop name */}
      <div className="lg:col-span-7 space-y-6">
        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <h2 className="text-base font-semibold text-[#0F172A] mb-3">Showroom Name</h2>
          <form onSubmit={handleSaveShopName} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value.slice(0, LIMITS.SHOP_NAME_MAX))}
              placeholder="Shop name"
              aria-label="Showroom name"
              className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] text-sm text-[#0F172A] placeholder:text-[#8A92A3] focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {savedNotice ? 'Saved' : 'Save Name'}
            </button>
          </form>
        </section>

        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-baseline gap-2">
              <h2 className="text-base font-semibold text-[#0F172A]">Register Categories</h2>
              <span className="text-xs font-mono tabular-nums text-[#475569]">
                {settings.items.length}/{LIMITS.CATEGORY_COUNT_MAX}
              </span>
            </div>
            <button
              type="button"
              onClick={resetDefaults}
              className="min-h-[36px] px-3 rounded-lg text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F3F4F6] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <ul className="divide-y divide-[#E2E8F0] border-t border-b border-[#E2E8F0] mb-4">
            {settings.items.map((item, idx) => (
              <li key={item.code} className="flex items-center gap-2 py-2.5">
                <span className="w-12 font-mono text-sm font-semibold text-[#0F172A] shrink-0">
                  {item.code}
                </span>
                <input
                  type="text"
                  value={item.label}
                  onChange={(e) => updateLabel(item.code, e.target.value)}
                  aria-label={`Label for ${item.code}`}
                  className={`flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg border border-transparent hover:border-[#E2E8F0] focus:border-[#1D4ED8] focus:outline-none text-sm ${
                    item.active ? 'text-[#0F172A]' : 'text-[#9CA3AF] line-through'
                  }`}
                />
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${item.code} up`}
                    className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#475569] hover:bg-[#F3F4F6] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === settings.items.length - 1}
                    aria-label={`Move ${item.code} down`}
                    className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#475569] hover:bg-[#F3F4F6] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleActive(item.code)}
                    aria-label={`${item.active ? 'Hide' : 'Show'} ${item.code}`}
                    className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#475569] hover:bg-[#F3F4F6] cursor-pointer"
                  >
                    {item.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.code)}
                    disabled={settings.items.length <= 1}
                    aria-label={`Delete ${item.code}`}
                    className="min-w-[34px] min-h-[34px] rounded-lg flex items-center justify-center text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <form onSubmit={handleAddCategory} className="grid grid-cols-[96px_1fr_44px] gap-2">
            <input
              type="text"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.slice(0, LIMITS.CATEGORY_CODE_MAX))}
              placeholder="Code"
              aria-label="New category code"
              className="min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] text-sm font-mono uppercase text-[#0F172A] placeholder:text-[#8A92A3] placeholder:normal-case focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
            />
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value.slice(0, LIMITS.CATEGORY_LABEL_MAX))}
              placeholder="Category name"
              aria-label="New category name"
              className="min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] text-sm text-[#0F172A] placeholder:text-[#8A92A3] focus:outline-none focus:bg-white focus:border-[#1D4ED8]"
            />
            <button
              type="submit"
              disabled={!newCode.trim() || settings.items.length >= LIMITS.CATEGORY_COUNT_MAX}
              aria-label="Add category"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0F172A] text-white flex items-center justify-center hover:bg-[#1E293B] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-5 h-5" />
            </button>
          </form>
        </section>
      </div>

      {/* Right column: Account/Cloud Sync + Mobile Install / APK */}
      <div className="lg:col-span-5 space-y-6">
        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <h2 className="text-base font-semibold text-[#0F172A] mb-1">Cloud Backup &amp; Sync</h2>
          {user ? (
            <div className="space-y-4 mt-3">
              <div className="flex items-center justify-between gap-3 py-2 border-y border-[#E2E8F0]">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#0F172A] truncate">
                    {user.displayName || 'Signed in'}
                  </div>
                  <div className="text-xs text-[#475569] truncate">{user.email}</div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="min-h-[40px] px-3 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
              {localUnsyncedCount > 0 && (
                <button
                  type="button"
                  onClick={onSyncLocalToCloud}
                  disabled={isSyncing}
                  className="w-full min-h-[44px] rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1E40AF] text-sm font-semibold hover:bg-[#DBEAFE] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>
                    {isSyncing
                      ? 'Syncing...'
                      : `Upload ${localUnsyncedCount} Local ${localUnsyncedCount === 1 ? 'Day' : 'Days'}`}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <>
              <p className="text-xs text-[#475569] mb-4 leading-relaxed">
                Counts work on this phone right away. Sign in with Google to back up daily registers and open them across devices.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="w-full min-h-[46px] rounded-xl bg-[#0F172A] text-white text-sm font-semibold hover:bg-[#1E293B] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google</span>
              </button>
            </>
          )}
        </section>

        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <div className="flex items-start gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1E40AF] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Install on Phone (App / APK)</h2>
              <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                Add StockBook directly to your Android or iPhone home screen so it opens full-screen and works offline.
              </p>
            </div>
          </div>

          <div className="mb-3">
            <PWAInstallButton />
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] text-xs text-[#475569] space-y-1.5 leading-relaxed">
            <p>
              <strong className="text-[#0F172A]">Android Chrome:</strong> Tap the menu (&#8942;) and choose <em>Install app</em> or <em>Add to Home screen</em>.
            </p>
            <p>
              <strong className="text-[#0F172A]">Standalone APK file:</strong> After publishing this app, paste its shared link into PWABuilder to package a signed Android APK / AAB.
            </p>
          </div>
        </section>

        <section className="bg-white border border-[#E2E8F0] rounded-2xl p-5">
          <h2 className="text-base font-semibold text-[#0F172A] mb-1">Notebook Example</h2>
          <p className="text-xs text-[#475569] mb-3 leading-relaxed">
            Load your 19/12/26 Saturday sheet (NS 76, ER 178, BD 134, BL 34, MT 18, NT 30) to test calculations and sharing.
          </p>
          <button
            type="button"
            onClick={onLoadSample}
            className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
          >
            Load 19/12/26 Sample
          </button>
        </section>
      </div>
    </div>
  );
}
