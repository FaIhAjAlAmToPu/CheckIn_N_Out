import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Copy,
  Download,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  Trash2,
  Upload,
} from 'lucide-react';
import type { GoalMode, TimeSegment, TrackerSettings, TrackerState } from '../types/tracker';
import {
  getNotificationPermission,
  requestAppNotificationPermission,
} from '../utils/notifications';
import { formatDate, formatHuman, formatTime } from '../utils/timeCalc';
import { PWAInstallButton } from './PWAInstallButton';

interface LogsAndSettingsViewProps {
  state: TrackerState;
  onSaveSettings: (settings: Partial<TrackerSettings>) => void;
  onOpenOrgLocationModal: () => void;
  onAddSegment: () => void;
  onEditSegment: (seg: TimeSegment) => void;
  onDeleteSegment: (id: string) => void;
  onClearAll: () => void;
  onExportJSON: () => void;
  onImportJSON: (file: File) => void;
  onCopyShortcutLink: (action: 'toggle' | 'inside' | 'outside') => void;
}

const ALERT_PRESETS = [15, 30, 45, 60];

export const LogsAndSettingsView: React.FC<LogsAndSettingsViewProps> = ({
  state,
  onSaveSettings,
  onOpenOrgLocationModal,
  onAddSegment,
  onEditSegment,
  onDeleteSegment,
  onClearAll,
  onExportJSON,
  onImportJSON,
  onCopyShortcutLink,
}) => {
  const [goalMode, setGoalMode] = useState<GoalMode>(state.settings.goalMode);
  const [goalHours, setGoalHours] = useState(String(state.settings.weeklyGoalHours));
  const [weekStart, setWeekStart] = useState(String(state.settings.weekStart));
  const [customAlertMins, setCustomAlertMins] = useState(String(state.settings.outsideAlertMinutes));
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission());
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setGoalMode(state.settings.goalMode);
    setGoalHours(String(state.settings.weeklyGoalHours));
    setWeekStart(String(state.settings.weekStart));
    setCustomAlertMins(String(state.settings.outsideAlertMinutes));
  }, [state.settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const hrs = parseFloat(goalHours);
    if (!hrs || hrs <= 0) {
      setError('Please enter a valid number of hours greater than 0.');
      return;
    }
    setError('');
    onSaveSettings({
      goalMode,
      weeklyGoalHours: hrs,
      weekStart: Number(weekStart),
    });
  };

  const handleToggleOutsideAlert = async (enabled: boolean) => {
    if (enabled) {
      const perm = await requestAppNotificationPermission();
      setNotifPerm(perm);
    }
    onSaveSettings({ outsideAlertEnabled: enabled });
  };

  const handleToggleEodAlert = async (enabled: boolean) => {
    if (enabled) {
      const perm = await requestAppNotificationPermission();
      setNotifPerm(perm);
    }
    onSaveSettings({ endOfDayReminderEnabled: enabled });
  };

  const handleAlertMinutesChange = (val: number) => {
    const clamped = Math.max(1, Math.min(720, Math.round(val)));
    setCustomAlertMins(String(clamped));
    onSaveSettings({ outsideAlertMinutes: clamped });
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* LEFT: SETTINGS, ALERTS, LOCATION, BACKUP */}
      <div className="space-y-5 lg:col-span-5">
        {/* Weekly Goal Settings */}
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
        >
          <h2 className="text-sm font-bold text-slate-900">Weekly Goal Settings</h2>

          <div className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="goal-mode-select" className="block text-xs font-semibold text-slate-700">
                Goal Focus
              </label>
              <select
                id="goal-mode-select"
                value={goalMode}
                onChange={(e) => setGoalMode(e.target.value as GoalMode)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="inside_target">Reach Inside Hours (e.g., 40h/week in org)</option>
                <option value="outside_limit">Stay Under Outside Limit (e.g., max 5h/week away)</option>
                <option value="outside_target">Reach Outside / Field Hours (e.g., 10h/week field)</option>
              </select>
            </div>

            <div>
              <label htmlFor="goal-hours-input" className="block text-xs font-semibold text-slate-700">
                Weekly Goal (Hours)
              </label>
              <input
                id="goal-hours-input"
                type="number"
                min="0.5"
                step="0.5"
                value={goalHours}
                onChange={(e) => {
                  setGoalHours(e.target.value);
                  setError('');
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="week-start-select" className="block text-xs font-semibold text-slate-700">
                Week Starts On
              </label>
              <select
                id="week-start-select"
                value={weekStart}
                onChange={(e) => setWeekStart(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="1">Monday</option>
                <option value="0">Sunday</option>
                <option value="6">Saturday</option>
              </select>
            </div>
          </div>

          {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}

          <button
            type="submit"
            className="mt-4 min-h-[44px] w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
          >
            Save Goal Settings
          </button>
        </form>

        {/* Notifications & Reminders */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-slate-600" aria-hidden="true" />
              <h2 className="text-sm font-bold text-slate-900">Notifications &amp; Alerts</h2>
            </div>
            <span className="text-xs font-medium text-slate-500">
              {notifPerm === 'granted'
                ? 'Allowed'
                : notifPerm === 'denied'
                  ? 'Blocked'
                  : notifPerm === 'unsupported'
                    ? 'In-App Only'
                    : 'Not Set'}
            </span>
          </div>

          <div className="mt-4 space-y-4">
            {/* Fixed Outside Duration Alert */}
            <div>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <label
                    htmlFor="outside-alert-toggle"
                    className="block text-xs font-semibold text-slate-900"
                  >
                    Notify when outside longer than
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Fires an alert &amp; banner once your trip passes this time
                  </span>
                </div>
                <input
                  id="outside-alert-toggle"
                  type="checkbox"
                  checked={state.settings.outsideAlertEnabled}
                  onChange={(e) => handleToggleOutsideAlert(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {ALERT_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handleAlertMinutesChange(mins)}
                    className={`min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                      state.settings.outsideAlertMinutes === mins
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    max="720"
                    aria-label="Custom alert minutes"
                    value={customAlertMins}
                    onChange={(e) => {
                      setCustomAlertMins(e.target.value);
                      const v = parseInt(e.target.value, 10);
                      if (!Number.isNaN(v) && v >= 1) {
                        onSaveSettings({ outsideAlertMinutes: Math.min(720, v) });
                      }
                    }}
                    className="min-h-[36px] w-16 rounded-lg border border-slate-200 px-2 py-1 text-center font-mono text-xs text-slate-900 tabular-nums"
                  />
                  <span className="text-xs text-slate-500">min</span>
                </div>
              </div>
            </div>

            {/* End-of-Day Reminder */}
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
              <div>
                <label htmlFor="eod-alert-toggle" className="block text-xs font-semibold text-slate-900">
                  End-of-day shift reminder
                </label>
                <span className="text-[11px] text-slate-500">
                  Reminds 15m after closing time if still clocked in
                </span>
              </div>
              <input
                id="eod-alert-toggle"
                type="checkbox"
                checked={state.settings.endOfDayReminderEnabled}
                onChange={(e) => handleToggleEodAlert(e.target.checked)}
                className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
            </div>

            {/* 80% Weekly Limit Warning */}
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
              <div>
                <label
                  htmlFor="wk-warning-toggle"
                  className="block text-xs font-semibold text-slate-900"
                >
                  Weekly outside limit warning (80%)
                </label>
                <span className="text-[11px] text-slate-500">
                  Alerts when outside limit allowance reaches 80%
                </span>
              </div>
              <input
                id="wk-warning-toggle"
                type="checkbox"
                checked={state.settings.weeklyLimitWarningEnabled}
                onChange={(e) => onSaveSettings({ weeklyLimitWarningEnabled: e.target.checked })}
                className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
            </div>

            {notifPerm === 'denied' && (
              <p className="text-xs font-medium text-amber-700">
                Browser notifications are blocked—in-app banners still work, or enable notifications in site settings.
              </p>
            )}
            {notifPerm === 'unsupported' && (
              <p className="text-xs text-slate-500">
                On iPhone/iPad, add Threshold to your Home Screen first to enable lock-screen notifications.
              </p>
            )}
          </div>
        </section>

        {/* Location Auto-Detect Card */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">Organization Geofence</h2>
          </div>
          {state.settings.orgLocation ? (
            <div className="mt-2 text-xs text-slate-600">
              <div className="font-semibold text-slate-900">
                {state.settings.orgLocation.label} · {state.settings.orgLocation.radiusMeters}m radius
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                {state.settings.orgLocation.lat.toFixed(5)}, {state.settings.orgLocation.lng.toFixed(5)} ·{' '}
                {state.settings.autoSyncMode === 'auto' ? 'Auto-Switch' : 'Prompt to Sync'}
              </div>
            </div>
          ) : (
            <p className="mt-1.5 text-xs text-slate-600">
              Save your organization&apos;s GPS coordinates to detect entry and exit automatically while the app is open.
            </p>
          )}
          <button
            type="button"
            onClick={onOpenOrgLocationModal}
            className="mt-3 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            {state.settings.orgLocation ? 'Edit Org Coordinates' : 'Set Org Coordinates'}
          </button>
        </section>

        {/* Quick Entrance QR / URL Shortcuts */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-900">Entrance QR &amp; Quick Links</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Print a QR code at your office door pointing to any of these links for instant 1-scan check-in/out on Android &amp; iOS.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onCopyShortcutLink('toggle')}
              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Toggle</span>
            </button>
            <button
              type="button"
              onClick={() => onCopyShortcutLink('inside')}
              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Inside</span>
            </button>
            <button
              type="button"
              onClick={() => onCopyShortcutLink('outside')}
              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-50"
            >
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Outside</span>
            </button>
          </div>
        </section>

        {/* Backup & Restore + Mobile Install */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Backup &amp; Mobile App</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Export a JSON backup before switching phones, or install Threshold onto your home screen.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onExportJSON}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restore JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  onImportJSON(f);
                  e.target.value = '';
                }
              }}
            />
          </div>
          <div className="mt-3">
            <PWAInstallButton />
          </div>
        </section>
      </div>

      {/* RIGHT: RECORDED SESSIONS LOG */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Recorded Sessions (All Hours)</h2>
            <p className="text-xs text-slate-500">
              {state.segments.length} completed entr{state.segments.length === 1 ? 'y' : 'ies'} stored locally
            </p>
          </div>
          <button
            type="button"
            onClick={onAddSegment}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Entry</span>
          </button>
        </div>

        {state.segments.length === 0 ? (
          <div className="mt-6 rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">
            No completed sessions recorded yet. Start tracking from the Tracker tab or add a manual entry.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
            {state.segments.map((seg) => (
              <div key={seg.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    <span className={seg.type === 'inside' ? 'text-emerald-700' : 'text-amber-700'}>
                      {seg.type === 'inside' ? 'Inside' : 'Outside'}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="truncate text-slate-900">{seg.note || seg.type}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {formatDate(seg.start)} · {formatTime(seg.start)} – {formatTime(seg.end)}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="mr-1 font-mono text-xs font-bold text-slate-900 tabular-nums sm:text-sm">
                    {formatHuman(seg.end - seg.start)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onEditSegment(seg)}
                    aria-label="Edit session"
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSegment(seg.id)}
                    aria-label="Delete session"
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {state.segments.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[44px] w-full rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
            >
              Clear All History
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
