import type { OrgLocation, RangeStats, TimeSegment, TrackerSettings, TrackerState } from '../types/tracker';

export const STORAGE_KEY = 'org_inout_tracker_v3';
const LEGACY_KEYS = ['org_inout_tracker_v2', 'org_inout_tracker_v1'];

export const DEFAULT_THRESHOLD_START = '08:00';
export const DEFAULT_THRESHOLD_END = '18:30';

export function getDefaultSettings(): TrackerSettings {
  return {
    goalMode: 'inside_target',
    weeklyGoalHours: 40,
    weekStart: 1,
    thresholdEnabled: true,
    thresholdStart: DEFAULT_THRESHOLD_START,
    thresholdEnd: DEFAULT_THRESHOLD_END,
    orgLocation: null,
    autoDetectEnabled: false,
    autoSyncMode: 'prompt',
    outsideAlertEnabled: false,
    outsideAlertMinutes: 30,
    endOfDayReminderEnabled: false,
    weeklyLimitWarningEnabled: true,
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
    weekStart: typeof s.weekStart === 'number' ? s.weekStart : defaults.weekStart,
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
        ? s.outsideAlertMinutes
        : defaults.outsideAlertMinutes,
    endOfDayReminderEnabled:
      typeof s.endOfDayReminderEnabled === 'boolean'
        ? s.endOfDayReminderEnabled
        : defaults.endOfDayReminderEnabled,
    weeklyLimitWarningEnabled:
      typeof s.weeklyLimitWarningEnabled === 'boolean'
        ? s.weeklyLimitWarningEnabled
        : defaults.weeklyLimitWarningEnabled,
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

export function getWeeklyPacingHint(
  metricMs: number,
  goalMs: number,
  goalMode: TrackerSettings['goalMode'],
  weekStartMs: number,
  weekEndMs: number,
  now: number = Date.now()
): string | null {
  if (goalMode === 'outside_limit') {
    const ratio = metricMs / goalMs;
    if (ratio >= 0.8 && ratio <= 1) {
      return `${Math.round(ratio * 100)}% of weekly outside allowance used — pace carefully.`;
    }
    return null;
  }

  if (metricMs >= goalMs) return null;
  const remainingMs = goalMs - metricMs;
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  // Count remaining weekdays (Mon-Fri) including today from today through weekEndMs
  let remainingWorkdays = 0;
  const cur = new Date(Math.max(todayStart.getTime(), weekStartMs));
  while (cur.getTime() < weekEndMs) {
    const dow = cur.getDay();
    if (dow !== 0 && dow !== 6) remainingWorkdays++;
    cur.setDate(cur.getDate() + 1);
  }
  if (remainingWorkdays <= 0) {
    const daysLeft = Math.max(1, Math.ceil((weekEndMs - todayStart.getTime()) / 86400000));
    return `Need ~${formatHuman(remainingMs / daysLeft)}/day over ${daysLeft} remaining day${daysLeft === 1 ? '' : 's'}.`;
  }
  return `Pace: ~${formatHuman(remainingMs / remainingWorkdays)}/weekday across ${remainingWorkdays} remaining weekday${remainingWorkdays === 1 ? '' : 's'}.`;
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

  lines.push(
    `Weekly Goal: ${state.settings.weeklyGoalHours}h (${state.settings.goalMode.replace('_', ' ')})`
  );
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
