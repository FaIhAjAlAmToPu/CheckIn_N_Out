import React, { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import type { GoalMode, TimeSegment, TrackerSettings, TrackerState } from '../types/tracker';
import { formatDate, formatHuman, formatTime } from '../utils/timeCalc';
import { PWAInstallButton } from './PWAInstallButton';

interface LogsAndSettingsViewProps {
  state: TrackerState;
  onSaveSettings: (settings: Partial<TrackerSettings>) => void;
  onAddSegment: () => void;
  onEditSegment: (seg: TimeSegment) => void;
  onDeleteSegment: (id: string) => void;
  onClearAll: () => void;
}

export const LogsAndSettingsView: React.FC<LogsAndSettingsViewProps> = ({
  state,
  onSaveSettings,
  onAddSegment,
  onEditSegment,
  onDeleteSegment,
  onClearAll,
}) => {
  const [goalMode, setGoalMode] = useState<GoalMode>(state.settings.goalMode);
  const [goalHours, setGoalHours] = useState(String(state.settings.weeklyGoalHours));
  const [weekStart, setWeekStart] = useState(String(state.settings.weekStart));
  const [error, setError] = useState('');

  useEffect(() => {
    setGoalMode(state.settings.goalMode);
    setGoalHours(String(state.settings.weeklyGoalHours));
    setWeekStart(String(state.settings.weekStart));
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

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* LEFT: GOAL & SCHEDULE SETTINGS */}
      <div className="space-y-5 lg:col-span-5">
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

        {/* Mobile App Install Card */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Mobile App (Android &amp; iOS)</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            Install Threshold onto your phone&apos;s home screen for full-screen offline access and instant In/Out check-ins.
          </p>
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
