import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || !compact) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Smartphone className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          <span>{isIOS ? 'Install on iOS' : 'Get Mobile App'}</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
          >
            <div className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-safe shadow-xl sm:rounded-2xl">
              <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 id="install-guide-title" className="text-base font-bold text-slate-900">
                    Install on Android &amp; iOS
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Add Threshold to your home screen for one-tap offline tracking.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close installation guide"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-4 space-y-4 border-t border-slate-100 pt-4 text-sm text-slate-700">
                <div>
                  <div className="font-semibold text-slate-900">iPhone &amp; iPad (Safari)</div>
                  <p className="mt-1 text-slate-600">
                    1. Tap the <Share className="mx-0.5 inline h-4 w-4 text-blue-600" aria-hidden="true" /> <strong>Share</strong> button in Safari&apos;s toolbar.<br />
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-3">
                  <div className="font-semibold text-slate-900">Android (Chrome)</div>
                  <p className="mt-1 text-slate-600">
                    1. Open the <strong>⋮</strong> menu in Chrome.<br />
                    2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
