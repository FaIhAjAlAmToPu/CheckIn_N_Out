import React, { useState } from 'react';
import {
  ArrowUpRight,
  BellRing,
  Building2,
  Clock,
  LocateFixed,
  LogOut,
  MapPin,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { TrackerState } from '../types/tracker';
import { formatDistance, type GeoFix } from '../utils/geolocation';
import {
  format12Hour,
  formatDate,
  formatHMS,
  formatHuman,
  formatTime,
  formatWorkingDaysSummary,
  getStatsInRange,
  getTodayRange,
  getWeekBounds,
  getWeekScheduleSummary,
  hasTodayActivity,
  isExplicitOffDay,
  isNowWithinThreshold,
  isScheduledWorkday,
  toDateInputValue,
} from '../utils/timeCalc';

export interface AutoDetectInfo {
  status: 'idle' | 'watching' | 'error';
  errorMessage: string | null;
  fix: GeoFix | null;
  distanceMeters: number | null;
  isInsidePerimeter: boolean | null;
  promptAction: 'enter' | 'exit' | null;
}

interface TrackerViewProps {
  state: TrackerState;
  now: number;
  autoDetect: AutoDetectInfo;
  onPrimaryAction: (note: string) => void;
  onEndDay: () => void;
  onOpenArrivalModal: () => void;
  onOpenWindowModal: () => void;
  onOpenOrgLocationModal: () => void;
  onToggleAutoDetect: (enabled: boolean) => void;
  onRefreshGeo: () => void;
  onAcceptAutoDetectPrompt: () => void;
  onDismissAutoDetectPrompt: () => void;
  onCloseOvernightAtThreshold: () => void;
  onToggleOffDay: (dateKey: string) => void;
  onOpenScheduleModal: () => void;
}

const QUICK_REASONS = ['Lunch / Break', 'Client / Field', 'Personal'];

export const TrackerView: React.FC<TrackerViewProps> = ({
  state,
  now,
  autoDetect,
  onPrimaryAction,
  onEndDay,
  onOpenArrivalModal,
  onOpenWindowModal,
  onOpenOrgLocationModal,
  onToggleAutoDetect,
  onRefreshGeo,
  onAcceptAutoDetectPrompt,
  onDismissAutoDetectPrompt,
  onCloseOvernightAtThreshold,
  onToggleOffDay,
  onOpenScheduleModal,
}) => {
  const [noteInput, setNoteInput] = useState('');

  const { startMs, endMs } = getTodayRange(now);
  const rawToday = getStatsInRange(state, startMs, endMs, false, now);
  const countedToday = state.settings.thresholdEnabled
    ? getStatsInRange(state, startMs, endMs, true, now)
    : rawToday;

  const alreadyActiveToday = hasTodayActivity(state, now);
  const withinThreshold = isNowWithinThreshold(state, now);

  const isOvernightOpen =
    state.currentState !== 'off' && state.sessionStart !== null && state.sessionStart < startMs;

  // Outside overdue alert check
  const outsideElapsedMs =
    state.currentState === 'outside' && state.sessionStart ? Math.max(0, now - state.sessionStart) : 0;
  const isOutsideOverdue =
    state.currentState === 'outside' &&
    state.settings.outsideAlertEnabled &&
    outsideElapsedMs >= state.settings.outsideAlertMinutes * 60000;

  // End-of-day reminder banner check (past thresholdEnd + configured minutes while still active)
  const [endH, endM] = state.settings.thresholdEnd.split(':').map(Number);
  const endReminderTime = new Date(startMs);
  endReminderTime.setHours(
    Number.isFinite(endH) ? endH : 18,
    (Number.isFinite(endM) ? endM : 30) + (state.settings.endOfDayReminderMinutes ?? 15),
    0,
    0
  );
  const showEndOfDayBanner =
    state.settings.endOfDayReminderEnabled &&
    state.currentState !== 'off' &&
    !isOvernightOpen &&
    now >= endReminderTime.getTime();

  const heroTimerMs =
    state.currentState === 'outside' && state.sessionStart
      ? now - state.sessionStart
      : rawToday.insideMs;

  const handlePrimaryClick = () => {
    onPrimaryAction(noteInput.trim());
    setNoteInput('');
  };

  const totalCountedToday = countedToday.insideMs + countedToday.outsideMs;
  const inPct = totalCountedToday > 0 ? Math.round((countedToday.insideMs / totalCountedToday) * 100) : 0;
  const outPct = totalCountedToday > 0 ? 100 - inPct : 0;

  const showInRaw =
    state.settings.thresholdEnabled && Math.abs(rawToday.insideMs - countedToday.insideMs) >= 1000;
  const showOutRaw =
    state.settings.thresholdEnabled && Math.abs(rawToday.outsideMs - countedToday.outsideMs) >= 1000;

  const todayCompletedSegments = state.segments.filter(
    (seg) => seg.end >= startMs && seg.start < endMs
  );

  const todayKey = toDateInputValue(now);
  const todayScheduled = isScheduledWorkday(now, state.settings);
  const todayIsOff = isExplicitOffDay(now, state.settings);
  const weekBounds = getWeekBounds(0, state.settings.weekStart, now);
  const rawWeekStats = getStatsInRange(state, weekBounds.startMs, weekBounds.endMs, false, now);
  const countedWeekStats = state.settings.thresholdEnabled
    ? getStatsInRange(state, weekBounds.startMs, weekBounds.endMs, true, now)
    : rawWeekStats;
  const weekGoalMs = Math.max(0.5, state.settings.weeklyGoalHours || 1) * 3600000;
  const weekMetricMs =
    state.settings.goalMode === 'inside_target' ? countedWeekStats.insideMs : countedWeekStats.outsideMs;
  const weekSchedule = getWeekScheduleSummary(
    state.settings,
    weekMetricMs,
    weekGoalMs,
    weekBounds.startMs,
    weekBounds.endMs,
    now
  );

  const orgLoc = state.settings.orgLocation;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* LEFT / PRIMARY: HERO ACTION CARD + AUTO-DETECT */}
      <div className="space-y-4 lg:col-span-7">
        {/* Auto-Detect Sync Prompt Banner */}
        {autoDetect.promptAction && orgLoc && (
          <div
            role="status"
            className="flex flex-col gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900">
                <LocateFixed className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                <span>
                  {autoDetect.promptAction === 'enter'
                    ? `Inside ${orgLoc.label} perimeter`
                    : `Outside ${orgLoc.label} perimeter`}
                </span>
                {autoDetect.distanceMeters !== null && (
                  <span className="font-mono font-semibold text-blue-700 tabular-nums">
                    ({formatDistance(autoDetect.distanceMeters)} away)
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-blue-800">
                {autoDetect.promptAction === 'enter'
                  ? alreadyActiveToday
                    ? 'Your location matches your organization. Resume your day inside?'
                    : 'Your location matches your organization. Check in inside now?'
                  : 'You moved beyond your organization radius. Switch status to Going Outside?'}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onDismissAutoDetectPrompt}
                className="min-h-[40px] rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={onAcceptAutoDetectPrompt}
                className={`min-h-[40px] whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-bold text-white ${
                  autoDetect.promptAction === 'enter'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-amber-600 hover:bg-amber-700'
                }`}
              >
                {autoDetect.promptAction === 'enter'
                  ? alreadyActiveToday
                    ? 'Resume Inside'
                    : 'Check In Inside'
                  : 'Switch to Outside'}
              </button>
            </div>
          </div>
        )}

        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:p-8">
          {isOvernightOpen && state.sessionStart && (
            <div className="mb-5 flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-left sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-amber-900">
                <span className="font-semibold">Open session from {formatDate(state.sessionStart)}</span>
                <span className="block text-amber-800">
                  Close yesterday&apos;s shift before continuing today.
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseOvernightAtThreshold}
                className="min-h-[38px] shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Close at {format12Hour(state.settings.thresholdEnd)}
              </button>
            </div>
          )}

          {isOutsideOverdue && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-left"
            >
              <div className="flex items-center gap-2.5 text-xs text-amber-950">
                <BellRing className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  Outside alert: You&apos;ve been outside past your{' '}
                  <strong className="tabular-nums">{state.settings.outsideAlertMinutes}m</strong> limit.
                </span>
              </div>
            </div>
          )}

          {showEndOfDayBanner && !isOutsideOverdue && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left">
              <div className="text-xs text-slate-700">
                Past <span className="font-semibold">{format12Hour(state.settings.thresholdEnd)}</span> closing time — tap <strong>Leave for the Day</strong> if your shift has ended.
              </div>
            </div>
          )}

          <div className="text-center">
            {/* Clean unboxed status kicker (Zero-Pill) */}
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide">
              {state.currentState === 'inside' && (
                <>
                  <Building2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span className="text-emerald-700">Inside Organization</span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-slate-500">Time Inside Today</span>
                </>
              )}
              {state.currentState === 'outside' && (
                <>
                  <ArrowUpRight className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span className="text-amber-700">Outside Organization</span>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="text-slate-500">Current Trip Timer</span>
                </>
              )}
              {state.currentState === 'off' && (
                <>
                  <Clock className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span className="text-slate-600">
                    {alreadyActiveToday ? 'Off Duty Today' : 'Not at Organization'}
                  </span>
                </>
              )}
            </div>

            {/* Primary Tabular Timer */}
            <div className="mt-3 font-mono text-5xl font-bold tracking-tight text-slate-900 tabular-nums sm:text-6xl">
              {formatHMS(heroTimerMs)}
            </div>

            {/* Contextual Subtitle */}
            <p className="mt-2.5 text-sm text-slate-600">
              {state.currentState === 'inside' && state.sessionStart && (
                <>
                  Current stretch{' '}
                  <span className="font-mono font-medium text-slate-800 tabular-nums">
                    {formatHMS(Math.max(0, now - Math.max(state.sessionStart, startMs)))}
                  </span>
                  <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                  Since {formatTime(state.sessionStart)}
                </>
              )}
              {state.currentState === 'outside' && state.sessionStart && (
                <>
                  Stepped out at {formatTime(state.sessionStart)}
                  {state.currentNote ? ` · ${state.currentNote}` : ''}
                </>
              )}
              {state.currentState === 'off' && (
                <>
                  {alreadyActiveToday
                    ? `Total inside today: ${formatHuman(rawToday.insideMs)} · Tap below if returning`
                    : todayIsOff && todayScheduled
                      ? 'Today is marked as an Off Day · Tap below if working today'
                      : 'Tap below when you arrive at your organization'}
                </>
              )}
            </p>

            {/* Subtle after-hours threshold notice */}
            {state.currentState !== 'off' && state.settings.thresholdEnabled && !withinThreshold && (
              <p className="mt-2 text-xs font-medium text-blue-700">
                Outside org hours ({format12Hour(state.settings.thresholdStart)} –{' '}
                {format12Hour(state.settings.thresholdEnd)})
                <span className="mx-1.5 text-blue-300" aria-hidden="true">·</span>
                Recorded in logs, not counted toward threshold
              </p>
            )}
          </div>

          {/* Reason Selector when currently Inside */}
          {state.currentState === 'inside' && (
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="flex flex-wrap justify-center gap-2">
                {QUICK_REASONS.map((reason) => {
                  const selected = noteInput === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setNoteInput(selected ? '' : reason)}
                      className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                      }`}
                    >
                      {reason}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Optional note before stepping outside..."
                aria-label="Optional reason for going outside"
                className="mt-3 min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {/* Primary & Secondary Thumb-Zone Actions */}
          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              onClick={handlePrimaryClick}
              className={`flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-base font-bold text-white transition-transform active:scale-[0.98] ${
                state.currentState === 'inside'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {state.currentState === 'inside' && 'Going Outside'}
              {state.currentState === 'outside' && 'Back Inside Org'}
              {state.currentState === 'off' &&
                (alreadyActiveToday ? 'Back Inside Org (Resume Day)' : 'Arrived Inside (Start Day)')}
            </button>

            {state.currentState === 'off' && !alreadyActiveToday && (
              <button
                type="button"
                onClick={onOpenArrivalModal}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Arrived earlier? Set arrival time
              </button>
            )}

            {state.currentState !== 'off' && (
              <button
                type="button"
                onClick={onEndDay}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Leave for the Day (End Shift)</span>
              </button>
            )}
          </div>

          {/* AUTO-DETECT LOCATION BAR */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <MapPin className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Auto-Detect Location</span>
                  {orgLoc && (
                    <>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="truncate font-medium text-slate-600">
                        {orgLoc.label} ({orgLoc.radiusMeters}m)
                      </span>
                    </>
                  )}
                </div>

                {!orgLoc ? (
                  <p className="mt-0.5 text-xs text-slate-500">
                    Save your org GPS coordinates to detect entry and exit automatically.
                  </p>
                ) : !state.settings.autoDetectEnabled ? (
                  <p className="mt-0.5 text-xs text-slate-500">
                    Paused — enable to monitor perimeter while app is open.
                  </p>
                ) : autoDetect.status === 'error' ? (
                  <p className="mt-0.5 text-xs font-medium text-red-600">
                    {autoDetect.errorMessage}
                  </p>
                ) : autoDetect.distanceMeters !== null ? (
                  <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                    <span
                      className={`font-semibold ${
                        autoDetect.isInsidePerimeter ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {autoDetect.isInsidePerimeter ? 'Inside perimeter' : 'Outside perimeter'}
                    </span>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                    <span>{formatDistance(autoDetect.distanceMeters)} from pin</span>
                    {autoDetect.fix && (
                      <>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                        <span>±{autoDetect.fix.accuracy}m GPS</span>
                      </>
                    )}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-slate-500">Reading device GPS...</p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {orgLoc && state.settings.autoDetectEnabled && (
                  <button
                    type="button"
                    onClick={onRefreshGeo}
                    aria-label="Refresh GPS location"
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={onOpenOrgLocationModal}
                  className="min-h-[38px] whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {orgLoc ? 'Edit Pin' : 'Set Org Pin'}
                </button>

                {orgLoc && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.autoDetectEnabled}
                    onClick={() => onToggleAutoDetect(!state.settings.autoDetectEnabled)}
                    className={`min-h-[38px] min-w-[54px] rounded-lg px-2.5 py-1.5 text-xs font-bold transition-colors ${
                      state.settings.autoDetectEnabled
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {state.settings.autoDetectEnabled ? 'On' : 'Off'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* RIGHT / SECONDARY: TODAY'S LIVE BREAKDOWN */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:col-span-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-slate-900">Today&apos;s Breakdown</h2>
          <button
            type="button"
            onClick={onOpenWindowModal}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-200/80"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span>
              {state.settings.thresholdEnabled
                ? `${format12Hour(state.settings.thresholdStart)} – ${format12Hour(state.settings.thresholdEnd)}`
                : 'All Hours'}
            </span>
          </button>
        </div>

        {/* Side-by-side live Inside & Outside counters */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-600">Inside Today</span>
              <span className={state.currentState === 'inside' ? 'text-emerald-700' : 'text-slate-400'}>
                {state.currentState === 'inside' ? 'Running' : 'Paused'}
              </span>
            </div>
            <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {formatHMS(countedToday.insideMs)}
            </div>
            {showInRaw && (
              <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                Recorded: {formatHMS(rawToday.insideMs)}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-600">Outside Today</span>
              <span className={state.currentState === 'outside' ? 'text-amber-700' : 'text-slate-400'}>
                {state.currentState === 'outside' ? 'Running' : 'Paused'}
              </span>
            </div>
            <div className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
              {formatHMS(countedToday.outsideMs)}
            </div>
            {showOutRaw && (
              <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                Recorded: {formatHMS(rawToday.outsideMs)}
              </div>
            )}
          </div>
        </div>

        {/* Visual Ratio Bar */}
        <div className="mt-4">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="bg-emerald-500 transition-[width] duration-300"
              style={{ width: `${inPct}%` }}
            />
            <div
              className="bg-amber-500 transition-[width] duration-300"
              style={{ width: `${outPct}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>{totalCountedToday > 0 ? `${inPct}% Inside · ${outPct}% Outside` : 'No counted time yet today'}</span>
            <span className="tabular-nums">
              {countedToday.outsideTrips} trip{countedToday.outsideTrips === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {/* Today's Schedule & Off-Day Toggle */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
          <div className="min-w-0 text-xs">
            {!todayScheduled ? (
              <div className="text-slate-600">
                <span className="font-semibold text-slate-800">Scheduled non-workday</span>
                <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                <span>{formatWorkingDaysSummary(state.settings.workingDays, state.settings.weekStart)}</span>
              </div>
            ) : todayIsOff ? (
              <div className="text-amber-800">
                <span className="font-semibold">Off Day today</span>
                <span className="mx-1.5 text-amber-300" aria-hidden="true">·</span>
                <span>
                  {weekSchedule.activeDaysInWeek > 0
                    ? `Weekly goal: ${formatHuman(weekSchedule.effectiveGoalMs)} (${weekSchedule.activeDaysInWeek} active)`
                    : 'All workdays marked off this week'}
                </span>
              </div>
            ) : (
              <div className="text-slate-600">
                <span className="font-semibold text-slate-800">
                  {state.settings.goalMode === 'outside_limit'
                    ? `Daily allowance avg: ${formatHuman(weekSchedule.adjustedDailyGoalMs)}`
                    : `Daily goal avg: ${formatHuman(weekSchedule.adjustedDailyGoalMs)}`}
                </span>
                {weekSchedule.explicitOffDaysInWeek > 0 && (
                  <>
                    <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                    <span className="text-amber-700">
                      Weekly goal: {formatHuman(weekSchedule.effectiveGoalMs)} ({weekSchedule.explicitOffDaysInWeek} off)
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {todayScheduled ? (
            <button
              type="button"
              onClick={() => onToggleOffDay(todayKey)}
              className={`min-h-[36px] shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                todayIsOff
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {todayIsOff ? 'Restore Workday' : 'Mark Off Day'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenScheduleModal}
              className="min-h-[36px] shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Edit Weekdays
            </button>
          )}
        </div>

        {/* Today's Completed Activity List */}
        {todayCompletedSegments.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-500">Today&apos;s Activity</h3>
            <div className="mt-2 divide-y divide-slate-100">
              {todayCompletedSegments.slice(0, 5).map((seg) => (
                <div key={seg.id} className="flex items-center justify-between py-2.5 text-xs">
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                      <span className={seg.type === 'inside' ? 'text-emerald-700' : 'text-amber-700'}>
                        {seg.type === 'inside' ? 'Inside' : 'Outside'}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="truncate text-slate-700">{seg.note || seg.type}</span>
                    </div>
                    <div className="mt-0.5 text-slate-500 tabular-nums">
                      {formatTime(seg.start)} – {formatTime(seg.end)}
                    </div>
                  </div>
                  <div className="shrink-0 font-mono font-semibold text-slate-900 tabular-nums">
                    {formatHuman(seg.end - seg.start)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
