import type { OrgLocation, RangeStats, TimeSegment, TrackerSettings, TrackerState } from '../types/tracker';

export const STORAGE_KEY = 'org_inout_tracker_v3';
const LEGACY_KEYS = ['org_inout_tracker_v2', 'org_inout_tracker_v1'];

export const DEFAULT_THRESHOLD_START = '08:00';
export const DEFAULT_THRESHOLD_END = '18:30';

export const DEFAULT_WORKING_DAYS = [0, 1, 2, 3, 6]; // Sat - Wed (5 days)

export function getDefaultSettings(): TrackerSettings {
  return {
    goalMode: 'inside_target',
    weeklyGoalHours: 36,
    weekStart: 6, // Saturday
    workingDays: [...DEFAULT_WORKING_DAYS],
    offDays: [],
    thresholdEnabled: true,
    thresholdStart: DEFAULT_THRESHOLD_START,
    thresholdEnd: DEFAULT_THRESHOLD_END,
    orgLocation: null,
    autoDetectEnabled: false,
    autoSyncMode: 'prompt',
    outsideAlertEnabled: false,
    outsideAlertMinutes: 30,
    endOfDayReminderEnabled: false,
    endOfDayReminderMinutes: 15,
    weeklyLimitWarningEnabled: true,
    weeklyLimitWarningPercent: 80,
  };
}

export function getDefaultState(): TrackerState {
  return {
    currentState: 'off',
    sessionStart: null,
    currentNote: '',
    segments: [],
    settings: getDefaultSettings(),
  };
}

function sanitizeOrgLocation(raw: unknown): OrgLocation | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.lat !== 'number' || typeof o.lng !== 'number') return null;
  if (Number.isNaN(o.lat) || Number.isNaN(o.lng)) return null;
  return {
    lat: o.lat,
    lng: o.lng,
    radiusMeters: typeof o.radiusMeters === 'number' && o.radiusMeters >= 20 ? o.radiusMeters : 100,
    label: typeof o.label === 'string' && o.label.trim() ? o.label.trim() : 'Organization',
  };
}

function sanitizeWorkingDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_WORKING_DAYS];
  const unique = Array.from(
    new Set(
      raw.filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b);
  return unique.length > 0 ? unique : [...DEFAULT_WORKING_DAYS];
}

function sanitizeOffDays(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))
  ).sort();
}

function sanitizeSettings(raw: unknown): TrackerSettings {
  const defaults = getDefaultSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const s = raw as Record<string, unknown>;
  return {
    goalMode: ['inside_target', 'outside_limit', 'outside_target'].includes(String(s.goalMode))
      ? (s.goalMode as TrackerSettings['goalMode'])
      : defaults.goalMode,
    weeklyGoalHours:
      typeof s.weeklyGoalHours === 'number' && s.weeklyGoalHours > 0
        ? s.weeklyGoalHours
        : defaults.weeklyGoalHours,
    weekStart:
      typeof s.weekStart === 'number' && Number.isInteger(s.weekStart) && s.weekStart >= 0 && s.weekStart <= 6
        ? s.weekStart
        : defaults.weekStart,
    workingDays: sanitizeWorkingDays(s.workingDays),
    offDays: sanitizeOffDays(s.offDays),
    thresholdEnabled:
      typeof s.thresholdEnabled === 'boolean' ? s.thresholdEnabled : defaults.thresholdEnabled,
    thresholdStart:
      typeof s.thresholdStart === 'string' && s.thresholdStart ? s.thresholdStart : defaults.thresholdStart,
    thresholdEnd:
      typeof s.thresholdEnd === 'string' && s.thresholdEnd ? s.thresholdEnd : defaults.thresholdEnd,
    orgLocation: sanitizeOrgLocation(s.orgLocation),
    autoDetectEnabled:
      typeof s.autoDetectEnabled === 'boolean' ? s.autoDetectEnabled : defaults.autoDetectEnabled,
    autoSyncMode: s.autoSyncMode === 'auto' ? 'auto' : 'prompt',
    outsideAlertEnabled:
      typeof s.outsideAlertEnabled === 'boolean' ? s.outsideAlertEnabled : defaults.outsideAlertEnabled,
    outsideAlertMinutes:
      typeof s.outsideAlertMinutes === 'number' && s.outsideAlertMinutes >= 1
        ? Math.round(s.outsideAlertMinutes)
        : defaults.outsideAlertMinutes,
    endOfDayReminderEnabled:
      typeof s.endOfDayReminderEnabled === 'boolean'
        ? s.endOfDayReminderEnabled
        : defaults.endOfDayReminderEnabled,
    endOfDayReminderMinutes:
      typeof s.endOfDayReminderMinutes === 'number' &&
      s.endOfDayReminderMinutes >= 0 &&
      s.endOfDayReminderMinutes <= 240
        ? Math.round(s.endOfDayReminderMinutes)
        : defaults.endOfDayReminderMinutes,
    weeklyLimitWarningEnabled:
      typeof s.weeklyLimitWarningEnabled === 'boolean'
        ? s.weeklyLimitWarningEnabled
        : defaults.weeklyLimitWarningEnabled,
    weeklyLimitWarningPercent:
      typeof s.weeklyLimitWarningPercent === 'number' &&
      s.weeklyLimitWarningPercent >= 1 &&
      s.weeklyLimitWarningPercent <= 100
        ? Math.round(s.weeklyLimitWarningPercent)
        : defaults.weeklyLimitWarningPercent,
  };
}

export function loadTrackerState(): TrackerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      return {
        currentState: ['off', 'inside', 'outside'].includes(p.currentState) ? p.currentState : 'off',
        sessionStart: typeof p.sessionStart === 'number' ? p.sessionStart : null,
        currentNote: typeof p.currentNote === 'string' ? p.currentNote : '',
        segments: Array.isArray(p.segments) ? p.segments : [],
        settings: sanitizeSettings(p.settings),
      };
    }

    for (const key of LEGACY_KEYS) {
      const oldRaw = localStorage.getItem(key);
      if (!oldRaw) continue;
      const old = JSON.parse(oldRaw);
      if (key === 'org_inout_tracker_v2') {
        return {
          currentState: old.currentState || 'off',
          sessionStart: old.sessionStart || null,
          currentNote: old.currentNote || '',
          segments: Array.isArray(old.segments) ? old.segments : [],
          settings: sanitizeSettings(old.settings),
        };
      }
      const migratedSegs: TimeSegment[] = Array.isArray(old.logs)
        ? old.logs.map((l: { id: string; start: number; end: number; note?: string }) => ({
            id: l.id,
            type: 'outside',
            start: l.start,
            end: l.end,
            note: l.note || 'Outside',
          }))
        : [];
      return {
        currentState: old.isOutside ? 'outside' : 'off',
        sessionStart: old.isOutside ? old.activeStart : null,
        currentNote: old.activeNote || '',
        segments: migratedSegs,
        settings: {
          ...getDefaultSettings(),
          weekStart: typeof old.settings?.weekStart === 'number' ? old.settings.weekStart : 1,
        },
      };
    }
  } catch {
    // Fallback to clean state if storage is unreadable
  }

  return getDefaultState();
}

export function saveTrackerState(state: TrackerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function overlapMs(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  const s = Math.max(aStart, bStart);
  const e = Math.min(aEnd, bEnd);
  return Math.max(0, e - s);
}

export function getTodayRange(now: number = Date.now()): { startMs: number; endMs: number } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 1);
  return { startMs: start.getTime(), endMs: end.getTime() };
}

export function getDayActiveWindow(
  dayStartMs: number,
  nextDayStartMs: number,
  useThreshold: boolean,
  thresholdStart: string,
  thresholdEnd: string
): { wStart: number; wEnd: number } {
  if (!useThreshold) return { wStart: dayStartMs, wEnd: nextDayStartMs };
  const [sh, sm] = thresholdStart.split(':').map(Number);
  const [eh, em] = thresholdEnd.split(':').map(Number);
  const d1 = new Date(dayStartMs);
  d1.setHours(sh || 0, sm || 0, 0, 0);
  const d2 = new Date(dayStartMs);
  d2.setHours(eh || 0, em || 0, 0, 0);
  return { wStart: d1.getTime(), wEnd: Math.max(d1.getTime(), d2.getTime()) };
}

export function isNowWithinThreshold(state: TrackerState, now: number = Date.now()): boolean {
  if (!state.settings.thresholdEnabled) return true;
  const { startMs, endMs } = getTodayRange(now);
  const { wStart, wEnd } = getDayActiveWindow(
    startMs,
    endMs,
    true,
    state.settings.thresholdStart,
    state.settings.thresholdEnd
  );
  return now >= wStart && now <= wEnd;
}

export function getStatsInRange(
  state: TrackerState,
  rangeStartMs: number,
  rangeEndMs: number,
  useThreshold: boolean,
  now: number = Date.now()
): RangeStats {
  let insideMs = 0;
  let outsideMs = 0;
  const outsideTripIds = new Set<string>();

  const allSegs: Array<{ id: string; type: 'inside' | 'outside'; start: number; end: number }> = [
    ...state.segments,
  ];
  if ((state.currentState === 'inside' || state.currentState === 'outside') && state.sessionStart) {
    allSegs.push({
      id: '__active__',
      type: state.currentState,
      start: state.sessionStart,
      end: now,
    });
  }

  const cursor = new Date(rangeStartMs);
  cursor.setHours(0, 0, 0, 0);

  while (cursor.getTime() < rangeEndMs) {
    const dayStart = cursor.getTime();
    const nextDay = new Date(cursor);
    nextDay.setDate(cursor.getDate() + 1);
    const nextDayStart = nextDay.getTime();

    const { wStart, wEnd } = getDayActiveWindow(
      dayStart,
      nextDayStart,
      useThreshold,
      state.settings.thresholdStart,
      state.settings.thresholdEnd
    );
    const effStart = Math.max(wStart, rangeStartMs);
    const effEnd = Math.min(wEnd, rangeEndMs);

    if (effEnd > effStart) {
      for (const seg of allSegs) {
        const dur = overlapMs(seg.start, seg.end, effStart, effEnd);
        if (dur > 0) {
          if (seg.type === 'inside') {
            insideMs += dur;
          } else {
            outsideMs += dur;
            outsideTripIds.add(seg.id);
          }
        }
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return { insideMs, outsideMs, outsideTrips: outsideTripIds.size };
}

export function hasTodayActivity(state: TrackerState, now: number = Date.now()): boolean {
  const { startMs, endMs } = getTodayRange(now);
  const raw = getStatsInRange(state, startMs, endMs, false, now);
  return raw.insideMs + raw.outsideMs > 0;
}

export function getWeekBounds(
  offset: number,
  weekStartDay: number,
  now: number = Date.now()
): { startMs: number; endMs: number; startDate: Date } {
  const base = new Date(now);
  const day = base.getDay();
  const diff = (day - weekStartDay + 7) % 7;
  const start = new Date(base);
  start.setDate(base.getDate() - diff + offset * 7);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 7);
  return { startMs: start.getTime(), endMs: end.getTime(), startDate: start };
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const WEEKDAY_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export function getOrderedWeekdays(weekStartDay: number): number[] {
  return Array.from({ length: 7 }, (_, i) => (weekStartDay + i) % 7);
}

export function formatWorkingDaysSummary(workingDays: number[], weekStartDay: number = 1): string {
  const ordered = getOrderedWeekdays(weekStartDay).filter((d) => workingDays.includes(d));
  if (ordered.length === 0) return 'No workdays';
  if (ordered.length === 7) return 'Every day (7d)';

  // Check if contiguous in the ordered week view
  const indices = ordered.map((d) => (d - weekStartDay + 7) % 7);
  const isContiguous = indices.every((val, idx) => idx === 0 || val === indices[idx - 1] + 1);

  if (isContiguous && ordered.length >= 3) {
    return `${WEEKDAY_SHORT[ordered[0]]}–${WEEKDAY_SHORT[ordered[ordered.length - 1]]} (${ordered.length}d)`;
  }
  return `${ordered.map((d) => WEEKDAY_SHORT[d]).join(', ')} (${ordered.length}d)`;
}

export function isScheduledWorkday(ms: number, settings: TrackerSettings): boolean {
  return settings.workingDays.includes(new Date(ms).getDay());
}

export function isExplicitOffDay(ms: number, settings: TrackerSettings): boolean {
  return settings.offDays.includes(toDateInputValue(ms));
}

export interface WeekScheduleSummary {
  scheduledDaysInWeek: number;
  explicitOffDaysInWeek: number;
  activeDaysInWeek: number;
  remainingActiveDays: number;
  baseGoalMs: number;
  effectiveGoalMs: number;
  baseDailyGoalMs: number;
  adjustedDailyGoalMs: number;
  remainingPaceMs: number | null;
}

export function getWeekScheduleSummary(
  settings: TrackerSettings,
  metricMs: number,
  goalMs: number,
  weekStartMs: number,
  weekEndMs: number,
  now: number = Date.now()
): WeekScheduleSummary {
  const workingSet = new Set(settings.workingDays);
  const offSet = new Set(settings.offDays);

  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayStartMs = todayStart.getTime();

  let scheduledDaysInWeek = 0;
  let explicitOffDaysInWeek = 0;
  let remainingActiveDays = 0;

  const cur = new Date(weekStartMs);
  cur.setHours(0, 0, 0, 0);
  while (cur.getTime() < weekEndMs) {
    const dayMs = cur.getTime();
    const dow = cur.getDay();
    const dateKey = toDateInputValue(dayMs);
    if (workingSet.has(dow)) {
      scheduledDaysInWeek++;
      if (offSet.has(dateKey)) {
        explicitOffDaysInWeek++;
      } else if (dayMs >= todayStartMs) {
        remainingActiveDays++;
      }
    }
    cur.setDate(cur.getDate() + 1);
  }

  const activeDaysInWeek = Math.max(0, scheduledDaysInWeek - explicitOffDaysInWeek);
  const effectiveGoalMs =
    scheduledDaysInWeek > 0 ? (goalMs * activeDaysInWeek) / scheduledDaysInWeek : 0;
  const baseDailyGoalMs = scheduledDaysInWeek > 0 ? goalMs / scheduledDaysInWeek : 0;
  const adjustedDailyGoalMs = activeDaysInWeek > 0 ? effectiveGoalMs / activeDaysInWeek : 0;
  const remainingPaceMs =
    settings.goalMode !== 'outside_limit' && metricMs < effectiveGoalMs && remainingActiveDays > 0
      ? (effectiveGoalMs - metricMs) / remainingActiveDays
      : null;

  return {
    scheduledDaysInWeek,
    explicitOffDaysInWeek,
    activeDaysInWeek,
    remainingActiveDays,
    baseGoalMs: goalMs,
    effectiveGoalMs,
    baseDailyGoalMs,
    adjustedDailyGoalMs,
    remainingPaceMs,
  };
}

export function getWeeklyPacingHint(
  metricMs: number,
  goalMs: number,
  settings: TrackerSettings,
  weekStartMs: number,
  weekEndMs: number,
  now: number = Date.now()
): string | null {
  const summary = getWeekScheduleSummary(settings, metricMs, goalMs, weekStartMs, weekEndMs, now);
  const targetMs = summary.effectiveGoalMs;

  if (settings.goalMode === 'outside_limit') {
    if (targetMs <= 0) {
      return 'All scheduled workdays are marked as off days this week.';
    }
    const warnThreshold = Math.max(1, Math.min(100, settings.weeklyLimitWarningPercent || 80)) / 100;
    const ratio = metricMs / targetMs;
    if (ratio >= warnThreshold && ratio <= 1) {
      return `${Math.round(ratio * 100)}% of weekly outside allowance used — pace carefully.`;
    }
    return null;
  }

  if (summary.activeDaysInWeek === 0) {
    return 'All scheduled workdays are marked as off days this week.';
  }

  if (metricMs >= targetMs) return null;

  const remainingMs = targetMs - metricMs;
  if (summary.remainingActiveDays > 0 && summary.remainingPaceMs !== null) {
    return `Pace: ~${formatHuman(summary.remainingPaceMs)}/day across ${summary.remainingActiveDays} remaining workday${summary.remainingActiveDays === 1 ? '' : 's'}.`;
  }

  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const daysLeft = Math.max(1, Math.ceil((weekEndMs - todayStart.getTime()) / 86400000));
  return `No scheduled workdays left — need ${formatHuman(remainingMs)} (~${formatHuman(remainingMs / daysLeft)}/day over ${daysLeft} calendar day${daysLeft === 1 ? '' : 's'}).`;
}

export function formatHMS(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function formatHuman(ms: number): string {
  const mins = Math.round(ms / 60000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

export function format12Hour(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hr12 = h % 12 === 0 ? 12 : h % 12;
  return `${hr12}:${String(m || 0).padStart(2, '0')} ${suffix}`;
}

export function toTimeInputValue(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function toDateInputValue(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildWeeklySummaryText(
  state: TrackerState,
  weekOffset: number,
  now: number = Date.now()
): string {
  const { startMs, endMs } = getWeekBounds(weekOffset, state.settings.weekStart, now);
  const counted = getStatsInRange(state, startMs, endMs, state.settings.thresholdEnabled, now);
  const raw = getStatsInRange(state, startMs, endMs, false, now);
  const windowLabel = state.settings.thresholdEnabled
    ? `${format12Hour(state.settings.thresholdStart)} - ${format12Hour(state.settings.thresholdEnd)}`
    : 'All Hours';

  const goalMs = Math.max(0.5, state.settings.weeklyGoalHours || 1) * 3600000;
  const metricMs = state.settings.goalMode === 'inside_target' ? counted.insideMs : counted.outsideMs;
  const schedule = getWeekScheduleSummary(state.settings, metricMs, goalMs, startMs, endMs, now);

  const lines = [
    `Threshold — Weekly In/Out Report`,
    `Period: ${formatDate(startMs)} - ${formatDate(endMs - 1)}`,
    `Counted Window: ${windowLabel}`,
    `Counted Time Inside: ${formatHuman(counted.insideMs)}`,
    `Counted Time Outside: ${formatHuman(counted.outsideMs)} (${counted.outsideTrips} trips)`,
  ];

  if (
    state.settings.thresholdEnabled &&
    (Math.abs(raw.insideMs - counted.insideMs) >= 60000 ||
      Math.abs(raw.outsideMs - counted.outsideMs) >= 60000)
  ) {
    lines.push(
      `Total Recorded (All Hours): Inside ${formatHuman(raw.insideMs)}, Outside ${formatHuman(raw.outsideMs)}`
    );
  }

  if (schedule.explicitOffDaysInWeek > 0) {
    lines.push(
      `Weekly Goal: ${formatHuman(schedule.effectiveGoalMs)} (adjusted from ${state.settings.weeklyGoalHours}h for ${schedule.explicitOffDaysInWeek} off day${schedule.explicitOffDaysInWeek === 1 ? '' : 's'} · ${state.settings.goalMode.replace('_', ' ')})`
    );
  } else {
    lines.push(
      `Weekly Goal: ${state.settings.weeklyGoalHours}h (${state.settings.goalMode.replace('_', ' ')})`
    );
  }
  if (schedule.activeDaysInWeek > 0) {
    lines.push(
      `Daily Goal Avg: ${formatHuman(schedule.adjustedDailyGoalMs)}/day across ${schedule.activeDaysInWeek} active workday${schedule.activeDaysInWeek === 1 ? '' : 's'}`
    );
  }
  return lines.join('\n');
}

export function buildCSVContent(segments: TimeSegment[]): string {
  const header = ['Type', 'Date', 'Start', 'End', 'Recorded Duration (Minutes)', 'Note'];
  const rows = segments.map((s) => {
    const mins = ((s.end - s.start) / 60000).toFixed(1);
    const note = `"${String(s.note || '').replace(/"/g, '""')}"`;
    return [
      s.type.toUpperCase(),
      `"${formatDate(s.start)}"`,
      `"${formatTime(s.start)}"`,
      `"${formatTime(s.end)}"`,
      mins,
      note,
    ].join(',');
  });
  return [header.join(','), ...rows].join('\n');
}

export function buildJSONBackup(state: TrackerState): string {
  return JSON.stringify(
    {
      app: 'threshold-org-tracker',
      version: 3,
      exportedAt: new Date().toISOString(),
      segments: state.segments,
      settings: state.settings,
    },
    null,
    2
  );
}

export function parseJSONBackup(rawJson: string): {
  segments: TimeSegment[];
  settings?: TrackerSettings;
} {
  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.segments)) {
    throw new Error('Invalid backup file: missing sessions list.');
  }

  const validSegments: TimeSegment[] = (parsed.segments as unknown[])
    .filter(
      (s): s is TimeSegment =>
        !!s &&
        typeof s === 'object' &&
        ((s as TimeSegment).type === 'inside' || (s as TimeSegment).type === 'outside') &&
        typeof (s as TimeSegment).start === 'number' &&
        typeof (s as TimeSegment).end === 'number' &&
        (s as TimeSegment).end > (s as TimeSegment).start
    )
    .map((s): TimeSegment => ({
      id: typeof s.id === 'string' && s.id ? s.id : `${s.start}_${Math.random().toString(36).slice(2, 7)}`,
      type: s.type,
      start: s.start,
      end: s.end,
      note: typeof s.note === 'string' ? s.note : s.type === 'inside' ? 'Inside Org' : 'Outside',
    }))
    .sort((a, b) => b.start - a.start);

  return {
    segments: validSegments,
    settings: parsed.settings ? sanitizeSettings(parsed.settings) : undefined,
  };
}
