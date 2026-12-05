import React, { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Copy, Download, RotateCcw } from 'lucide-react';
import type { TrackerState } from '../types/tracker';
import {
  DEFAULT_THRESHOLD_END,
  DEFAULT_THRESHOLD_START,
  formatDate,
  formatHuman,
  formatWorkingDaysSummary,
  getStatsInRange,
  getWeekBounds,
  getWeeklyPacingHint,
  getWeekScheduleSummary,
  isExplicitOffDay,
  isScheduledWorkday,
  toDateInputValue,
} from '../utils/timeCalc';

interface WeeklyReportViewProps {
  state: TrackerState;
  now: number;
  onUpdateThreshold: (enabled: boolean, start: string, end: string) => void;
  onCopySummary: (weekOffset: number) => void;
  onExportCSV: () => void;
  onToggleOffDay: (dateKey: string) => void;
  onOpenScheduleModal: () => void;
}

export const WeeklyReportView: React.FC<WeeklyReportViewProps> = ({
  state,
  now,
  onUpdateThreshold,
  onCopySummary,
  onExportCSV,
  onToggleOffDay,
  onOpenScheduleModal,
}) => {
  const [weekOffset, setWeekOffset] = useState(0);
  const [timeError, setTimeError] = useState('');

  const { startMs, endMs, startDate } = getWeekBounds(weekOffset, state.settings.weekStart, now);
  const weekLabel =
    weekOffset === 0
      ? `This Week · ${formatDate(startMs)} – ${formatDate(endMs - 1)}`
      : `${formatDate(startMs)} – ${formatDate(endMs - 1)}`;

  const rawTotals = getStatsInRange(state, startMs, endMs, false, now);
  const totals = state.settings.thresholdEnabled
    ? getStatsInRange(state, startMs, endMs, true, now)
    : rawTotals;

  const avgOutMs = totals.outsideTrips > 0 ? totals.outsideMs / totals.outsideTrips : 0;

  // Weekly goal computation (pro-rated when scheduled workdays are marked as off days)
  const baseGoalMs = Math.max(0.5, state.settings.weeklyGoalHours || 1) * 3600000;
  const mode = state.settings.goalMode;
  const metricMs = mode === 'inside_target' ? totals.insideMs : totals.outsideMs;
  const schedule = getWeekScheduleSummary(state.settings, metricMs, baseGoalMs, startMs, endMs, now);
  const effectiveGoalMs = schedule.effectiveGoalMs;
  const hasOffReduction = schedule.explicitOffDaysInWeek > 0;
  const pct =
    effectiveGoalMs > 0
      ? Math.min(100, Math.round((metricMs / effectiveGoalMs) * 100))
      : metricMs > 0
        ? 100
        : 0;

  let goalHeadline = '';
  let goalTone = 'text-slate-900';
  let barColor = 'bg-blue-600';
  let goalLeft = '';
  let goalRight = '';

  if (effectiveGoalMs <= 0) {
    goalHeadline = 'All scheduled workdays off this week (0h target)';
    goalTone = 'text-amber-800';
    barColor = 'bg-amber-500';
    goalLeft =
      mode === 'inside_target'
        ? `${formatHuman(metricMs)} inside`
        : `${formatHuman(metricMs)} outside`;
    goalRight = `Target: 0h (base ${formatHuman(baseGoalMs)})`;
  } else if (mode === 'inside_target') {
    if (metricMs >= effectiveGoalMs) {
      goalHeadline = `Inside Goal Reached (${pct}%)`;
      goalTone = 'text-emerald-700';
      barColor = 'bg-emerald-600';
    } else {
      goalHeadline = `${formatHuman(effectiveGoalMs - metricMs)} more inside to reach goal`;
      barColor = 'bg-blue-600';
    }
    goalLeft = `${formatHuman(metricMs)} inside (${pct}%)`;
    goalRight = hasOffReduction
      ? `Target: ${formatHuman(effectiveGoalMs)} (base ${formatHuman(baseGoalMs)})`
      : `Target: ${formatHuman(effectiveGoalMs)}`;
  } else if (mode === 'outside_limit') {
    const warnThresholdPct = Math.max(1, Math.min(100, state.settings.weeklyLimitWarningPercent || 80));
    if (metricMs <= effectiveGoalMs) {
      goalHeadline = `Within Outside Limit (${formatHuman(effectiveGoalMs - metricMs)} remaining)`;
      goalTone = 'text-emerald-700';
      barColor = pct >= warnThresholdPct ? 'bg-amber-500' : 'bg-emerald-600';
    } else {
      goalHeadline = `Outside Limit Exceeded by ${formatHuman(metricMs - effectiveGoalMs)}`;
      goalTone = 'text-red-700';
      barColor = 'bg-red-600';
    }
    goalLeft = `${formatHuman(metricMs)} outside (${pct}%)`;
    goalRight = hasOffReduction
      ? `Max Limit: ${formatHuman(effectiveGoalMs)} (base ${formatHuman(baseGoalMs)})`
      : `Max Limit: ${formatHuman(effectiveGoalMs)}`;
  } else {
    if (metricMs >= effectiveGoalMs) {
      goalHeadline = `Field / Outside Target Reached (${pct}%)`;
      goalTone = 'text-emerald-700';
      barColor = 'bg-emerald-600';
    } else {
      goalHeadline = `${formatHuman(effectiveGoalMs - metricMs)} more outside to reach target`;
      barColor = 'bg-amber-500';
    }
    goalLeft = `${formatHuman(metricMs)} outside (${pct}%)`;
    goalRight = hasOffReduction
      ? `Target: ${formatHuman(effectiveGoalMs)} (base ${formatHuman(baseGoalMs)})`
      : `Target: ${formatHuman(effectiveGoalMs)}`;
  }

  const pacingHint =
    weekOffset === 0
      ? getWeeklyPacingHint(metricMs, baseGoalMs, state.settings, startMs, endMs, now)
      : null;

  // 7-day dataset
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    const ds = d.getTime();
    const next = new Date(d);
    next.setDate(d.getDate() + 1);
    const de = next.getTime();

    const rawD = getStatsInRange(state, ds, de, false, now);
    const cntD = state.settings.thresholdEnabled ? getStatsInRange(state, ds, de, true, now) : rawD;
    const dateKey = toDateInputValue(ds);
    const isScheduled = isScheduledWorkday(ds, state.settings);
    const isOff = isExplicitOffDay(ds, state.settings);

    return {
      dateKey,
      isScheduled,
      isOff,
      shortDay: d.toLocaleDateString([], { weekday: 'short' }),
      fullDate: formatDate(ds),
      inMs: cntD.insideMs,
      outMs: cntD.outsideMs,
      rawInMs: rawD.insideMs,
      rawOutMs: rawD.outsideMs,
      trips: cntD.outsideTrips,
    };
  });

  const maxDayMs = Math.max(...days.flatMap((d) => [d.inMs, d.outMs]), 1);

  const handleTimeChange = (newStart: string, newEnd: string, enabled: boolean) => {
    if (enabled && newStart >= newEnd) {
      setTimeError('Start time must be earlier than end time.');
      return;
    }
    setTimeError('');
    onUpdateThreshold(enabled, newStart, newEnd);
  };

  const showInRaw =
    state.settings.thresholdEnabled && Math.abs(rawTotals.insideMs - totals.insideMs) >= 60000;
  const showOutRaw =
    state.settings.thresholdEnabled && Math.abs(rawTotals.outsideMs - totals.outsideMs) >= 60000;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* LEFT COLUMN: WEEK NAVIGATION, THRESHOLD WINDOW, GOAL & KPI */}
      <div className="space-y-5 lg:col-span-5">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          {/* Week Navigator */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              aria-label="Previous week"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="text-center text-sm font-bold text-slate-900">{weekLabel}</div>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              aria-label="Next week"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Interactive Threshold Time Window */}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">Count Within Org Hours</div>
                <div className="text-xs text-slate-500">
                  Adjust hours to inspect counted Inside/Outside totals
                </div>
              </div>
              <input
                type="checkbox"
                aria-label="Count within organization hours"
                checked={state.settings.thresholdEnabled}
                onChange={(e) =>
                  handleTimeChange(
                    state.settings.thresholdStart,
                    state.settings.thresholdEnd,
                    e.target.checked
                  )
                }
                className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
            </div>

            <div
              className={`mt-3 grid grid-cols-2 gap-3 transition-opacity ${
                state.settings.thresholdEnabled ? 'opacity-100' : 'opacity-45'
              }`}
            >
              <div>
                <label htmlFor="report-from-time" className="block text-xs font-semibold text-slate-600">
                  From
                </label>
                <input
                  id="report-from-time"
                  type="time"
                  value={state.settings.thresholdStart}
                  disabled={!state.settings.thresholdEnabled}
                  onChange={(e) =>
                    handleTimeChange(
                      e.target.value,
                      state.settings.thresholdEnd,
                      state.settings.thresholdEnabled
                    )
                  }
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label htmlFor="report-to-time" className="block text-xs font-semibold text-slate-600">
                  To
                </label>
                <input
                  id="report-to-time"
                  type="time"
                  value={state.settings.thresholdEnd}
                  disabled={!state.settings.thresholdEnabled}
                  onChange={(e) =>
                    handleTimeChange(
                      state.settings.thresholdStart,
                      e.target.value,
                      state.settings.thresholdEnabled
                    )
                  }
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 disabled:bg-slate-50"
                />
              </div>
            </div>

            {timeError && <p className="mt-2 text-xs font-medium text-red-600">{timeError}</p>}

            <button
              type="button"
              onClick={() => {
                setTimeError('');
                onUpdateThreshold(true, DEFAULT_THRESHOLD_START, DEFAULT_THRESHOLD_END);
              }}
              className="mt-2.5 inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset to Default (8:00 AM – 6:30 PM)</span>
            </button>
          </div>

          {/* Weekly Goal Progress */}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-500">Weekly Goal Progress</h2>
              <button
                type="button"
                onClick={onOpenScheduleModal}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200/80"
              >
                <CalendarDays className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>{formatWorkingDaysSummary(state.settings.workingDays, state.settings.weekStart)}</span>
              </button>
            </div>
            <p className={`mt-1.5 text-base font-bold ${goalTone}`}>{goalHeadline}</p>
            <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>{goalLeft}</span>
              <span>{goalRight}</span>
            </div>

            {/* Daily Goal Average (automatically recalculates on Off Days) */}
            <div className="mt-3 rounded-xl bg-slate-50 px-3.5 py-2.5">
              {schedule.activeDaysInWeek > 0 ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      {mode === 'outside_limit' ? 'Daily Allowance Avg' : 'Daily Goal Avg'}
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatHuman(schedule.adjustedDailyGoalMs)} / day
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {schedule.explicitOffDaysInWeek > 0 ? (
                      <>
                        <span className="font-semibold text-amber-700">
                          Reduced for {schedule.explicitOffDaysInWeek} off day
                          {schedule.explicitOffDaysInWeek === 1 ? '' : 's'}
                        </span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                        <span>
                          {schedule.activeDaysInWeek} of {schedule.scheduledDaysInWeek} workdays (
                          {formatHuman(baseGoalMs)} → {formatHuman(effectiveGoalMs)})
                        </span>
                      </>
                    ) : (
                      <span>
                        Across {schedule.activeDaysInWeek} scheduled workday
                        {schedule.activeDaysInWeek === 1 ? '' : 's'} ({formatHuman(effectiveGoalMs)} weekly)
                      </span>
                    )}
                  </p>
                </>
              ) : (
                <p className="text-xs font-medium text-amber-800">
                  All {schedule.scheduledDaysInWeek} scheduled workdays are marked off this week.
                </p>
              )}
            </div>

            {pacingHint && (
              <p className="mt-2.5 text-xs font-medium text-slate-600">{pacingHint}</p>
            )}
          </div>
        </section>

        {/* Weekly Summary KPI Grid */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900">Weekly Summary</h2>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-500">Counted Inside</div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                {formatHuman(totals.insideMs)}
              </div>
              {showInRaw && (
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Recorded: {formatHuman(rawTotals.insideMs)}
                </div>
              )}
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-500">Counted Outside</div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-700 tabular-nums">
                {formatHuman(totals.outsideMs)}
              </div>
              {showOutRaw && (
                <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Recorded: {formatHuman(rawTotals.outsideMs)}
                </div>
              )}
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-500">Outside Trips</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {totals.outsideTrips}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-500">Avg Outside Trip</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                {formatHuman(avgOutMs)}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => onCopySummary(weekOffset)}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Summary</span>
            </button>
            <button
              type="button"
              onClick={onExportCSV}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download CSV</span>
            </button>
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN: 7-DAY PAIRED BAR CHART & DAILY BREAKDOWN */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-7 lg:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Daily Inside vs Outside</h2>
          <div className="flex items-center gap-4 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Inside
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
              Outside
            </span>
          </div>
        </div>

        {/* Paired Bar Chart */}
        <div className="mt-6 flex h-44 items-end justify-between gap-2">
          {days.map((d) => {
            const inH = Math.round((d.inMs / maxDayMs) * 100);
            const outH = Math.round((d.outMs / maxDayMs) * 100);
            const topLabel = d.inMs > 0 ? formatHuman(d.inMs) : d.outMs > 0 ? formatHuman(d.outMs) : '';

            return (
              <div key={d.fullDate} className="flex h-full flex-1 flex-col items-center justify-end">
                <div className="mb-1 text-[10px] font-medium text-slate-500 tabular-nums">
                  {topLabel}
                </div>
                <div className="flex h-32 w-full items-end justify-center gap-1">
                  <div
                    className="w-2.5 rounded-t-sm bg-emerald-500 transition-[height] duration-300 sm:w-3.5"
                    style={{ height: `${d.inMs > 0 ? Math.max(4, inH) : 2}%`, opacity: d.inMs > 0 ? 1 : 0.2 }}
                  />
                  <div
                    className="w-2.5 rounded-t-sm bg-amber-500 transition-[height] duration-300 sm:w-3.5"
                    style={{ height: `${d.outMs > 0 ? Math.max(4, outH) : 2}%`, opacity: d.outMs > 0 ? 1 : 0.2 }}
                  />
                </div>
                <div
                  className={`mt-2 text-xs font-semibold ${
                    !d.isScheduled || d.isOff ? 'text-slate-400' : 'text-slate-700'
                  }`}
                >
                  {d.shortDay}
                </div>
                <div className="h-3.5 text-[10px] font-semibold text-amber-700">
                  {d.isScheduled && d.isOff ? 'Off' : ''}
                </div>
              </div>
            );
          })}
        </div>

        {/* Day-by-Day Table */}
        <div className="mt-5 divide-y divide-slate-100 border-t border-slate-100">
          {days.map((d) => {
            const hasDiff =
              state.settings.thresholdEnabled &&
              (Math.abs(d.rawInMs - d.inMs) >= 60000 || Math.abs(d.rawOutMs - d.outMs) >= 60000);
            return (
              <div key={d.dateKey} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold text-slate-800">
                    <span>{d.fullDate}</span>
                    {!d.isScheduled ? (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-xs font-medium text-slate-400">Non-workday</span>
                      </>
                    ) : d.isOff ? (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-xs font-semibold text-amber-700">Off Day</span>
                      </>
                    ) : null}
                  </div>
                  <div className="mt-0.5 tabular-nums">
                    <div className="text-xs font-semibold">
                      <span className="text-emerald-700">In: {formatHuman(d.inMs)}</span>
                      <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
                      <span className="text-amber-700">Out: {formatHuman(d.outMs)}</span>
                    </div>
                    {hasDiff && (
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        Recorded: In {formatHuman(d.rawInMs)} · Out {formatHuman(d.rawOutMs)}
                      </div>
                    )}
                  </div>
                </div>

                {d.isScheduled && (
                  <button
                    type="button"
                    onClick={() => onToggleOffDay(d.dateKey)}
                    className={`min-h-[36px] shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      d.isOff
                        ? 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {d.isOff ? 'Undo Off' : 'Mark Off'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
