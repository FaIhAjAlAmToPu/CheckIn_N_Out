import { useCallback, useEffect, useRef, useState } from 'react';
import { BarChart3, Clock, ListChecks } from 'lucide-react';
import { LogsAndSettingsView } from './components/LogsAndSettingsView';
import {
  ArrivalModal,
  ConfirmModal,
  LogEditorModal,
  OrgLocationModal,
  WindowModal,
  WorkScheduleModal,
} from './components/Modals';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { type AutoDetectInfo, TrackerView } from './components/TrackerView';
import { WeeklyReportView } from './components/WeeklyReportView';
import type { AutoSyncMode, OrgLocation, TimeSegment, TrackerSettings, TrackerState } from './types/tracker';
import {
  evaluatePerimeter,
  type GeoFix,
  getCurrentGeoPosition,
  isGeolocationSupported,
  mapGeoError,
} from './utils/geolocation';
import { sendAppNotification } from './utils/notifications';
import {
  buildCSVContent,
  buildJSONBackup,
  buildWeeklySummaryText,
  getDefaultState,
  getStatsInRange,
  getTodayRange,
  getWeekBounds,
  getWeekScheduleSummary,
  hasTodayActivity,
  loadTrackerState,
  parseJSONBackup,
  saveTrackerState,
  toDateInputValue,
} from './utils/timeCalc';

type TabKey = 'tracker' | 'report' | 'logs';

export default function App() {
  const [state, setState] = useState<TrackerState>(() => loadTrackerState());
  const [activeTab, setActiveTab] = useState<TabKey>('tracker');
  const [now, setNow] = useState<number>(() => Date.now());

  // Modals
  const [arrivalModalOpen, setArrivalModalOpen] = useState(false);
  const [windowModalOpen, setWindowModalOpen] = useState(false);
  const [orgLocModalOpen, setOrgLocModalOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [logEditorOpen, setLogEditorOpen] = useState(false);
  const [editingSegment, setEditingSegment] = useState<TimeSegment | null>(null);
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    onConfirm: () => {},
  });

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Geolocation Auto-Detect State
  const [geoStatus, setGeoStatus] = useState<'idle' | 'watching' | 'error'>('idle');
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoFix, setGeoFix] = useState<GeoFix | null>(null);
  const [dismissedAction, setDismissedAction] = useState<'enter' | 'exit' | null>(null);

  // Notification de-duplication refs
  const notifiedTripStartRef = useRef<number | null>(null);
  const notifiedEodDateRef = useRef<string | null>(null);
  const notifiedWeekStartRef = useRef<number | null>(null);

  // Persist every state transition
  useEffect(() => {
    saveTrackerState(state);
  }, [state]);

  // Live 1s timer + instant sync when returning from mobile background
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now());
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const closeActiveSegment = useCallback((prev: TrackerState, endMs: number): TimeSegment[] => {
    if ((prev.currentState === 'inside' || prev.currentState === 'outside') && prev.sessionStart) {
      const startMs = Math.min(prev.sessionStart, endMs);
      if (endMs - startMs < 1000) return prev.segments;
      const newSeg: TimeSegment = {
        id: `${endMs}_${Math.random().toString(36).slice(2, 7)}`,
        type: prev.currentState,
        start: startMs,
        end: endMs,
        note: prev.currentState === 'outside' ? prev.currentNote || 'Outside' : 'Inside Org',
      };
      return [newSeg, ...prev.segments].sort((a, b) => b.start - a.start);
    }
    return prev.segments;
  }, []);

  // Handle URL ?action=toggle | inside | outside (for QR Door Check-In & PWA Shortcuts)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (!action) return;

    const ts = Date.now();
    if (action === 'inside' || action === 'outside' || action === 'toggle') {
      setState((prev) => {
        const target =
          action === 'toggle'
            ? prev.currentState === 'inside'
              ? 'outside'
              : 'inside'
            : action;

        if (prev.currentState === target) {
          return prev;
        }
        return {
          ...prev,
          segments: closeActiveSegment(prev, ts),
          currentState: target,
          sessionStart: ts,
          currentNote: target === 'outside' ? 'Quick Check-Out' : '',
        };
      });
      showToast(
        action === 'inside'
          ? 'Checked in Inside via shortcut.'
          : action === 'outside'
            ? 'Checked out Outside via shortcut.'
            : 'Status toggled via quick check-in.'
      );
    }

    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);
  }, [closeActiveSegment, showToast]);

  // Evaluate perimeter whenever geoFix or orgLocation changes
  const perimeter =
    geoFix && state.settings.orgLocation
      ? evaluatePerimeter(geoFix, state.settings.orgLocation)
      : null;

  const expectedAction: 'enter' | 'exit' | null = (() => {
    if (!state.settings.autoDetectEnabled || !state.settings.orgLocation || !perimeter) {
      return null;
    }
    if (perimeter.isInside && (state.currentState === 'off' || state.currentState === 'outside')) {
      return 'enter';
    }
    if (!perimeter.isInside && state.currentState === 'inside') {
      return 'exit';
    }
    return null;
  })();

  // Clear dismissed flag if expected transition changes (e.g., user physically moves back across boundary)
  useEffect(() => {
    if (!expectedAction || expectedAction !== dismissedAction) {
      if (expectedAction === null && dismissedAction !== null) {
        setDismissedAction(null);
      }
    }
  }, [expectedAction, dismissedAction]);

  // Auto-Switch mode if user chose 'auto'
  useEffect(() => {
    if (!expectedAction || state.settings.autoSyncMode !== 'auto') return;
    const ts = Date.now();
    setNow(ts);
    setState((prev) => {
      if (expectedAction === 'enter' && prev.currentState !== 'inside') {
        const resuming = hasTodayActivity(prev, ts);
        showToast(resuming ? 'Auto-Detected arrival: Resumed inside.' : 'Auto-Detected arrival: Checked in.');
        return {
          ...prev,
          segments: closeActiveSegment(prev, ts),
          currentState: 'inside',
          sessionStart: ts,
          currentNote: '',
        };
      }
      if (expectedAction === 'exit' && prev.currentState === 'inside') {
        showToast('Auto-Detected exit: Switched to Going Outside.');
        return {
          ...prev,
          segments: closeActiveSegment(prev, ts),
          currentState: 'outside',
          sessionStart: ts,
          currentNote: 'Auto-Detected Exit',
        };
      }
      return prev;
    });
  }, [expectedAction, state.settings.autoSyncMode, closeActiveSegment, showToast]);

  // Geolocation API watcher when Auto-Detect is enabled
  useEffect(() => {
    if (!state.settings.autoDetectEnabled || !state.settings.orgLocation) {
      setGeoStatus('idle');
      setGeoError(null);
      return;
    }

    if (!isGeolocationSupported()) {
      setGeoStatus('error');
      setGeoError('Geolocation is not supported on this browser.');
      return;
    }

    setGeoStatus('watching');
    setGeoError(null);

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGeoStatus('watching');
        setGeoError(null);
        setGeoFix({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 0),
          timestamp: pos.timestamp || Date.now(),
        });
      },
      (err) => {
        setGeoStatus('error');
        setGeoError(mapGeoError(err));
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 20000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [state.settings.autoDetectEnabled, state.settings.orgLocation]);

  const handleRefreshGeo = async () => {
    setDismissedAction(null);
    try {
      const fix = await getCurrentGeoPosition();
      setGeoStatus('watching');
      setGeoError(null);
      setGeoFix(fix);
      showToast(`Location updated (±${fix.accuracy}m).`);
    } catch (err) {
      setGeoStatus('error');
      setGeoError(err instanceof Error ? err.message : 'Unable to refresh GPS.');
    }
  };

  // Notifications watcher: Outside duration alert, End-of-day reminder, 80% weekly limit warning
  useEffect(() => {
    // 1. Outside duration alert
    if (
      state.settings.outsideAlertEnabled &&
      state.currentState === 'outside' &&
      state.sessionStart !== null
    ) {
      const elapsedMin = (now - state.sessionStart) / 60000;
      if (
        elapsedMin >= state.settings.outsideAlertMinutes &&
        notifiedTripStartRef.current !== state.sessionStart
      ) {
        notifiedTripStartRef.current = state.sessionStart;
        void sendAppNotification(
          'Outside Time Limit Reached',
          `You have been outside for ${state.settings.outsideAlertMinutes} minutes.`,
          'threshold-outside-limit'
        );
      }
    }

    // 2. End-of-day reminder
    if (state.settings.endOfDayReminderEnabled && state.currentState !== 'off') {
      const { startMs } = getTodayRange(now);
      const [eh, em] = state.settings.thresholdEnd.split(':').map(Number);
      const reminderAt = new Date(startMs);
      reminderAt.setHours(
        Number.isFinite(eh) ? eh : 18,
        (Number.isFinite(em) ? em : 30) + (state.settings.endOfDayReminderMinutes ?? 15),
        0,
        0
      );
      const todayKey = toDateInputValue(now);

      if (
        state.sessionStart &&
        state.sessionStart >= startMs &&
        now >= reminderAt.getTime() &&
        notifiedEodDateRef.current !== todayKey
      ) {
        notifiedEodDateRef.current = todayKey;
        void sendAppNotification(
          'Still Clocked In?',
          'Org closing hours have passed. Tap Leave for the Day if your shift is complete.',
          'threshold-eod-reminder'
        );
      }
    }

    // 3. Weekly outside limit warning
    if (state.settings.weeklyLimitWarningEnabled && state.settings.goalMode === 'outside_limit') {
      const { startMs, endMs } = getWeekBounds(0, state.settings.weekStart, now);
      const wkStats = getStatsInRange(state, startMs, endMs, state.settings.thresholdEnabled, now);
      const baseGoalMs = Math.max(0.5, state.settings.weeklyGoalHours) * 3600000;
      const schedule = getWeekScheduleSummary(
        state.settings,
        wkStats.outsideMs,
        baseGoalMs,
        startMs,
        endMs,
        now
      );
      const warnPct = Math.max(1, Math.min(100, state.settings.weeklyLimitWarningPercent || 80));
      if (
        schedule.effectiveGoalMs > 0 &&
        wkStats.outsideMs / schedule.effectiveGoalMs >= warnPct / 100 &&
        notifiedWeekStartRef.current !== startMs
      ) {
        notifiedWeekStartRef.current = startMs;
        void sendAppNotification(
          `Weekly Outside Allowance at ${warnPct}%`,
          `You have used ${warnPct}% of your weekly outside time limit.`,
          'threshold-weekly-limit'
        );
      }
    }
  }, [now, state]);

  const handlePrimaryAction = (note: string) => {
    const ts = Date.now();
    setNow(ts);
    setDismissedAction(null);
    setState((prev) => {
      if (prev.currentState === 'off') {
        return {
          ...prev,
          currentState: 'inside',
          sessionStart: ts,
          currentNote: '',
        };
      }
      if (prev.currentState === 'inside') {
        return {
          ...prev,
          segments: closeActiveSegment(prev, ts),
          currentState: 'outside',
          sessionStart: ts,
          currentNote: note,
        };
      }
      return {
        ...prev,
        segments: closeActiveSegment(prev, ts),
        currentState: 'inside',
        sessionStart: ts,
        currentNote: '',
      };
    });
  };

  const handleAcceptAutoDetectPrompt = () => {
    if (!expectedAction) return;
    if (expectedAction === 'enter' && state.currentState !== 'inside') {
      handlePrimaryAction('');
      showToast('Status synced: Inside Org.');
    } else if (expectedAction === 'exit' && state.currentState === 'inside') {
      handlePrimaryAction('Auto-Detected Exit');
      showToast('Status synced: Going Outside.');
    }
  };

  const handleEndDay = () => {
    const ts = Date.now();
    setNow(ts);
    setDismissedAction(null);
    setState((prev) => ({
      ...prev,
      segments: closeActiveSegment(prev, ts),
      currentState: 'off',
      sessionStart: null,
      currentNote: '',
    }));
    showToast('Shift ended for now. You can resume anytime today.');
  };

  const handleCloseOvernightAtThreshold = () => {
    setState((prev) => {
      if (!prev.sessionStart) return prev;
      const startDate = new Date(prev.sessionStart);
      const [eh, em] = prev.settings.thresholdEnd.split(':').map(Number);
      const endDate = new Date(startDate);
      endDate.setHours(Number.isFinite(eh) ? eh : 18, Number.isFinite(em) ? em : 30, 0, 0);
      let endMs = endDate.getTime();
      if (endMs <= prev.sessionStart) {
        const endOfDay = new Date(startDate);
        endOfDay.setHours(23, 59, 0, 0);
        endMs = Math.max(prev.sessionStart + 60000, endOfDay.getTime());
      }
      return {
        ...prev,
        segments: closeActiveSegment(prev, endMs),
        currentState: 'off',
        sessionStart: null,
        currentNote: '',
      };
    });
    showToast('Previous shift closed cleanly.');
  };

  const handleConfirmArrival = (arrivalMs: number) => {
    setState((prev) => ({
      ...prev,
      currentState: 'inside',
      sessionStart: arrivalMs,
      currentNote: '',
    }));
    setArrivalModalOpen(false);
    setNow(Date.now());
    showToast('Started day from your selected arrival time.');
  };

  const handleUpdateThreshold = (enabled: boolean, start: string, end: string) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        thresholdEnabled: enabled,
        thresholdStart: start,
        thresholdEnd: end,
      },
    }));
    setWindowModalOpen(false);
  };

  const handleSaveOrgLocation = (
    orgLocation: OrgLocation | null,
    autoDetectEnabled: boolean,
    autoSyncMode: AutoSyncMode
  ) => {
    setDismissedAction(null);
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        orgLocation,
        autoDetectEnabled,
        autoSyncMode,
      },
    }));
    setOrgLocModalOpen(false);
    showToast(orgLocation ? 'Organization coordinates saved.' : 'Organization coordinates cleared.');
  };

  const handleSaveSettings = (partial: Partial<TrackerSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
    showToast('Settings saved.');
  };

  const handleToggleOffDay = (dateKey: string) => {
    const currentlyOff = state.settings.offDays.includes(dateKey);
    setState((prev) => {
      const exists = prev.settings.offDays.includes(dateKey);
      const nextOffDays = exists
        ? prev.settings.offDays.filter((d) => d !== dateKey)
        : [...prev.settings.offDays, dateKey].sort();
      return {
        ...prev,
        settings: { ...prev.settings, offDays: nextOffDays },
      };
    });
    showToast(
      currentlyOff
        ? 'Restored as a working day.'
        : 'Marked as an Off Day — daily goal average updated.'
    );
  };

  const handleSaveSchedule = (workingDays: number[]) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        workingDays: [...workingDays].sort((a, b) => a - b),
      },
    }));
    setScheduleModalOpen(false);
    showToast('Working weekdays updated.');
  };

  const handleSaveSegment = (seg: TimeSegment) => {
    setState((prev) => {
      const exists = prev.segments.some((s) => s.id === seg.id);
      const next = exists
        ? prev.segments.map((s) => (s.id === seg.id ? seg : s))
        : [seg, ...prev.segments];
      return {
        ...prev,
        segments: next.sort((a, b) => b.start - a.start),
      };
    });
    setLogEditorOpen(false);
    setEditingSegment(null);
    showToast('Session entry saved.');
  };

  const handleDeleteSegment = (id: string) => {
    setConfirmState({
      open: true,
      title: 'Delete Session Entry?',
      message: 'This recorded session will be permanently removed from your device.',
      confirmLabel: 'Delete',
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          segments: prev.segments.filter((s) => s.id !== id),
        }));
        setConfirmState((c) => ({ ...c, open: false }));
        showToast('Session deleted.');
      },
    });
  };

  const handleClearAll = () => {
    setConfirmState({
      open: true,
      title: 'Clear All History?',
      message: 'All recorded sessions and current active timers on this device will be erased.',
      confirmLabel: 'Clear Everything',
      onConfirm: () => {
        const defaults = getDefaultState();
        setState((prev) => ({
          ...defaults,
          settings: prev.settings,
        }));
        setConfirmState((c) => ({ ...c, open: false }));
        showToast('All history cleared.');
      },
    });
  };

  const handleCopySummary = async (weekOffset: number) => {
    const text = buildWeeklySummaryText(state, weekOffset, now);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Weekly summary copied to clipboard.');
    } catch {
      showToast('Clipboard unavailable in this browser context.');
    }
  };

  const handleExportCSV = () => {
    const csv = buildCSVContent(state.segments);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'threshold-inout-report.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV report downloaded.');
  };

  const handleExportJSON = () => {
    const json = buildJSONBackup(state);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `threshold-backup-${toDateInputValue(Date.now())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON backup downloaded.');
  };

  const handleImportJSON = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = parseJSONBackup(String(reader.result || ''));
        setState((prev) => ({
          ...prev,
          segments: result.segments,
          settings: result.settings || prev.settings,
        }));
        showToast(`Restored ${result.segments.length} recorded sessions.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to read backup file.');
      }
    };
    reader.readAsText(file);
  };

  const handleCopyShortcutLink = async (action: 'toggle' | 'inside' | 'outside') => {
    const url = `${window.location.origin}/?action=${action}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Copied ${action} link for QR code or bookmark.`);
    } catch {
      showToast(`Shortcut path: /?action=${action}`);
    }
  };

  const autoDetectInfo: AutoDetectInfo = {
    status: geoStatus,
    errorMessage: geoError,
    fix: geoFix,
    distanceMeters: perimeter ? perimeter.distanceMeters : null,
    isInsidePerimeter: perimeter ? perimeter.isInside : null,
    promptAction:
      state.settings.autoSyncMode === 'prompt' && expectedAction && expectedAction !== dismissedAction
        ? expectedAction
        : null,
  };

  const navItems: Array<{ key: TabKey; label: string; Icon: typeof Clock }> = [
    { key: 'tracker', label: 'Tracker', Icon: Clock },
    { key: 'report', label: 'Weekly Report', Icon: BarChart3 },
    { key: 'logs', label: 'Logs & Goals', Icon: ListChecks },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-20 text-slate-900 md:pb-10">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('tracker')}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Threshold
          </button>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Primary navigation">
            {navItems.map(({ key, label }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`min-h-[40px] border-b-2 px-1 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <PWAInstallButton />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-7">
        {activeTab === 'tracker' && (
          <TrackerView
            state={state}
            now={now}
            autoDetect={autoDetectInfo}
            onPrimaryAction={handlePrimaryAction}
            onEndDay={handleEndDay}
            onOpenArrivalModal={() => setArrivalModalOpen(true)}
            onOpenWindowModal={() => setWindowModalOpen(true)}
            onOpenOrgLocationModal={() => setOrgLocModalOpen(true)}
            onToggleAutoDetect={(enabled) => {
              setDismissedAction(null);
              handleSaveSettings({ autoDetectEnabled: enabled });
            }}
            onRefreshGeo={handleRefreshGeo}
            onAcceptAutoDetectPrompt={handleAcceptAutoDetectPrompt}
            onDismissAutoDetectPrompt={() => setDismissedAction(expectedAction)}
            onCloseOvernightAtThreshold={handleCloseOvernightAtThreshold}
            onToggleOffDay={handleToggleOffDay}
            onOpenScheduleModal={() => setScheduleModalOpen(true)}
          />
        )}

        {activeTab === 'report' && (
          <WeeklyReportView
            state={state}
            now={now}
            onUpdateThreshold={handleUpdateThreshold}
            onCopySummary={handleCopySummary}
            onExportCSV={handleExportCSV}
            onToggleOffDay={handleToggleOffDay}
            onOpenScheduleModal={() => setScheduleModalOpen(true)}
          />
        )}

        {activeTab === 'logs' && (
          <LogsAndSettingsView
            state={state}
            onSaveSettings={handleSaveSettings}
            onToggleOffDay={handleToggleOffDay}
            onOpenOrgLocationModal={() => setOrgLocModalOpen(true)}
            onAddSegment={() => {
              setEditingSegment(null);
              setLogEditorOpen(true);
            }}
            onEditSegment={(seg) => {
              setEditingSegment(seg);
              setLogEditorOpen(true);
            }}
            onDeleteSegment={handleDeleteSegment}
            onClearAll={handleClearAll}
            onExportJSON={handleExportJSON}
            onImportJSON={handleImportJSON}
            onCopyShortcutLink={handleCopyShortcutLink}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md pb-safe md:hidden"
      >
        <div className="grid h-14 grid-cols-3 items-center">
          {navItems.map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  active ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.25 : 1.75} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Feedback */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg md:bottom-6"
        >
          {toastMsg}
        </div>
      )}

      <OfflineIndicator />

      {/* Modals */}
      <ArrivalModal
        open={arrivalModalOpen}
        onClose={() => setArrivalModalOpen(false)}
        onConfirm={handleConfirmArrival}
      />
      <WindowModal
        open={windowModalOpen}
        enabled={state.settings.thresholdEnabled}
        start={state.settings.thresholdStart}
        end={state.settings.thresholdEnd}
        onClose={() => setWindowModalOpen(false)}
        onSave={handleUpdateThreshold}
      />
      <OrgLocationModal
        open={orgLocModalOpen}
        orgLocation={state.settings.orgLocation}
        autoDetectEnabled={state.settings.autoDetectEnabled}
        autoSyncMode={state.settings.autoSyncMode}
        onClose={() => setOrgLocModalOpen(false)}
        onSave={handleSaveOrgLocation}
      />
      <WorkScheduleModal
        open={scheduleModalOpen}
        workingDays={state.settings.workingDays}
        weekStart={state.settings.weekStart}
        onClose={() => setScheduleModalOpen(false)}
        onSave={handleSaveSchedule}
      />
      <LogEditorModal
        open={logEditorOpen}
        segment={editingSegment}
        onClose={() => {
          setLogEditorOpen(false);
          setEditingSegment(null);
        }}
        onSave={handleSaveSegment}
      />
      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        onCancel={() => setConfirmState((c) => ({ ...c, open: false }))}
        onConfirm={confirmState.onConfirm}
      />
    </div>
  );
}
