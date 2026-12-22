import { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
          compact
            ? 'min-h-[40px] px-3.5 text-xs bg-[#F5F3FF] text-[#6D28D9] border border-[#DDD6FE] hover:bg-[#EDE9FE]'
            : 'min-h-[46px] px-5 text-sm bg-[#1E1B4B] text-white hover:bg-[#312E81]'
        }`}
      >
        <Download className="w-4 h-4" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            compact
              ? 'min-h-[40px] px-3.5 text-xs bg-[#F5F3FF] text-[#6D28D9] border border-[#DDD6FE] hover:bg-[#EDE9FE]'
              : 'min-h-[46px] px-5 text-sm border border-[#E9E5F5] bg-white text-[#1E1B4B] hover:bg-[#FAFAFF]'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>Add to Phone</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-[#E9E5F5]"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-semibold text-[#1E1B4B]">Install on iPhone / iPad</h3>
              <p className="mt-2 text-sm text-[#5B5675] leading-relaxed">
                1. Tap the <strong className="text-[#1E1B4B]">Share</strong> button in Safari.
                <br />
                2. Scroll down and tap <strong className="text-[#1E1B4B]">Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#1E1B4B] text-sm font-medium text-white hover:bg-[#312E81] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
