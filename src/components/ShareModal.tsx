import { useState } from 'react';
import { Check, Copy, Download, Printer, Share2, X } from 'lucide-react';
import type { CategoryItem, DailyCountRecord } from '../types/stock';
import { buildCsvContent, buildSummaryText, formatShortDate } from '../utils/expression';

interface ShareModalProps {
  open: boolean;
  record: DailyCountRecord | null;
  categories: CategoryItem[];
  shopName: string;
  prevRecord?: DailyCountRecord | null;
  onClose: () => void;
}

export function ShareModal({
  open,
  record,
  categories,
  shopName,
  prevRecord,
  onClose,
}: ShareModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open || !record) return null;

  const summaryText = buildSummaryText(record, categories, shopName, prevRecord);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = summaryText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${shopName || 'Taqwa Stock by AKTK'} — ${formatShortDate(record.dateKey)}`,
          text: summaryText,
        });
      } catch {
        // User cancelled share sheet
      }
    } else {
      await handleCopy();
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildCsvContent(record, categories);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stockbook-${record.dateKey}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    onClose();
    setTimeout(() => window.print(), 150);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share daily stock summary"
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E9E5F5] p-5 sm:p-6 shadow-2xl pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-[#1E1B4B]">Share Count</h2>
            <p className="text-xs text-[#5B5675] mt-0.5">
              {formatShortDate(record.dateKey)} · {record.dayLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[#5B5675] hover:bg-[#F3F4F6] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <pre className="w-full max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#FAFAFF] border border-[#E9E5F5] p-4 font-mono text-xs leading-relaxed text-[#1E1B4B] mb-4">
          {summaryText}
        </pre>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[46px] rounded-xl border border-[#E9E5F5] bg-white text-sm font-semibold text-[#1E1B4B] hover:bg-[#FAFAFF] flex items-center justify-center gap-2 cursor-pointer"
          >
            {copied ? <Check className="w-4 h-4 text-[#047857]" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy Text'}</span>
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[46px] rounded-xl bg-[#1E1B4B] text-sm font-semibold text-white hover:bg-[#312E81] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>Share</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[44px] rounded-xl border border-[#E9E5F5] bg-white text-sm font-medium text-[#1E1B4B] hover:bg-[#FAFAFF] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="min-h-[44px] rounded-xl border border-[#E9E5F5] bg-white text-sm font-medium text-[#1E1B4B] hover:bg-[#FAFAFF] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Page</span>
          </button>
        </div>
      </div>
    </div>
  );
}
