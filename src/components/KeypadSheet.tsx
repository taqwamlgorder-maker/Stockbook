import { useEffect, useState } from 'react';
import { ArrowRight, Delete, X } from 'lucide-react';
import type { CountFieldKey } from '../types/stock';
import { LIMITS } from '../types/stock';
import { parseBatchExpression } from '../utils/expression';

interface KeypadSheetProps {
  open: boolean;
  categoryCode: string;
  categoryLabel: string;
  field: CountFieldKey | 'in' | 'order';
  fieldLabel: string;
  initialExpr: string;
  onClose: () => void;
  onCommit: (expr: string, moveNext: boolean) => void;
}

const QUICK_ADD = [1, 5, 10];
const KEY_ROWS = [
  ['7', '8', '9'],
  ['4', '5', '6'],
  ['1', '2', '3'],
  [',', '0', '+'],
];

export function KeypadSheet({
  open,
  categoryCode,
  categoryLabel,
  field,
  fieldLabel,
  initialExpr,
  onClose,
  onCommit,
}: KeypadSheetProps) {
  const [expr, setExpr] = useState(initialExpr);

  useEffect(() => {
    if (open) {
      setExpr(initialExpr);
    }
  }, [open, initialExpr, categoryCode, fieldLabel]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const parsed = parseBatchExpression(expr);

  const appendChar = (ch: string) => {
    setExpr((prev) => {
      if (prev.length >= LIMITS.EXPR_MAX) return prev;
      if (ch === '+' || ch === ',') {
        const trimmed = prev.trimEnd();
        if (!trimmed || trimmed.endsWith('+') || trimmed.endsWith(',')) {
          return prev;
        }
        return ch === '+' ? `${trimmed} + ` : `${trimmed}, `;
      }
      return prev + ch;
    });
  };

  const handleQuickAdd = (amount: number) => {
    setExpr((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return String(amount);
      if (trimmed.endsWith('+') || trimmed.endsWith(',')) {
        return `${trimmed} ${amount}`;
      }
      const next = `${trimmed} + ${amount}`;
      return next.length <= LIMITS.EXPR_MAX ? next : prev;
    });
  };

  const smartBackspace = () => {
    setExpr((prev) => {
      if (prev.endsWith(' + ') || prev.endsWith(', ')) {
        return prev.slice(0, -3);
      }
      return prev.slice(0, -1);
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${categoryCode} ${fieldLabel}`}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl border border-[#E2E8F0] px-5 pt-3 pb-5 sm:p-6 pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-[#D1D5DB] rounded-full mx-auto mb-3 sm:hidden" aria-hidden="true" />

        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-medium text-[#475569]">
              <span className="font-mono font-bold text-[#1E40AF]">{categoryCode}</span>
              {categoryLabel && categoryLabel !== categoryCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{categoryLabel}</span>
                </>
              )}
            </div>
            <h3 className="mt-0.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A] leading-tight">
              {fieldLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keypad"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-[#475569] hover:bg-[#F3F4F6] hover:text-[#0F172A] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {field !== 'order' && (
          <div className="mb-3 flex items-center gap-2 text-xs overflow-x-auto no-scrollbar">
            {['Display', 'Box', 'Tray', 'Transfer', 'Repair', 'In'].map((label, idx) => {
              const isActive = label.toLowerCase() === fieldLabel.toLowerCase();
              return (
                <span key={label} className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
                  {idx > 0 && <span className="text-[#D1D5DB]" aria-hidden="true">·</span>}
                  <span
                    className={
                      isActive
                        ? 'font-bold text-[#1E40AF] underline decoration-2 underline-offset-4'
                        : 'text-[#8A92A3]'
                    }
                  >
                    {label}
                  </span>
                </span>
              );
            })}
          </div>
        )}

        {/* Expression Display */}
        <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-4 py-3 mb-3">
          <div className="flex items-baseline justify-between gap-3">
            <input
              type="text"
              inputMode="none"
              value={expr}
              onChange={(e) => setExpr(e.target.value.slice(0, LIMITS.EXPR_MAX).replace(/[^0-9+,\s]/g, ''))}
              placeholder="0"
              aria-label="Count expression"
              className="w-full bg-transparent text-base font-mono text-[#0F172A] placeholder:text-[#8A92A3] focus:outline-none"
            />
            <span className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] shrink-0">
              {parsed.value}
            </span>
          </div>
          {(parsed.terms.length > 1 || expr.length > 0) && (
            <div className="mt-1 flex items-center justify-between text-xs text-[#475569]">
              <span>
                {parsed.terms.length > 1 ? `${parsed.terms.join(' + ')} = ${parsed.value}` : ''}
              </span>
              {expr.length > 0 && (
                <button
                  type="button"
                  onClick={() => setExpr('')}
                  className="font-medium text-[#1E40AF] hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </div>

        {/* Quick add row */}
        <div className="grid grid-cols-4 gap-2 mb-3">
          {QUICK_ADD.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => handleQuickAdd(amt)}
              className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white text-sm font-mono font-semibold text-[#0F172A] hover:bg-[#F1F5F9] active:scale-[0.98] transition cursor-pointer"
            >
              +{amt}
            </button>
          ))}
          <button
            type="button"
            onClick={smartBackspace}
            aria-label="Backspace"
            className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F1F5F9] flex items-center justify-center text-[#0F172A] hover:bg-[#EBEEF2] active:scale-[0.98] transition cursor-pointer"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {/* Tactile keypad grid */}
        <div className="grid grid-cols-3 gap-2 mb-4" onKeyDown={(e) => {
          if (e.key === 'Backspace') {
            smartBackspace();
          }
        }}>
          {KEY_ROWS.flat().map((key) => {
            const isOp = key === '+' || key === ',';
            return (
              <button
                key={key}
                type="button"
                onClick={() => appendChar(key)}
                className={`min-h-[52px] rounded-xl text-xl font-mono font-semibold active:scale-[0.97] transition cursor-pointer select-none ${
                  isOp
                    ? 'bg-[#DBEAFE] text-[#1E3A8A] hover:bg-[#BFDBFE]'
                    : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#ECEFF3]'
                }`}
              >
                {key}
              </button>
            );
          })}
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onCommit(expr, false)}
            className="min-h-[48px] rounded-xl border border-[#E2E8F0] bg-white text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9] active:scale-[0.98] transition cursor-pointer"
          >
            Done
          </button>
          <button
            type="button"
            onClick={() => onCommit(expr, true)}
            className="min-h-[48px] rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white hover:bg-[#1E40AF] active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Next Cell</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
