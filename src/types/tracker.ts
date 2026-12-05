export type PresenceState = 'off' | 'inside' | 'outside';

export type GoalMode = 'inside_target' | 'outside_limit' | 'outside_target';

export type AutoSyncMode = 'prompt' | 'auto';

export interface OrgLocation {
  lat: number;
  lng: number;
  radiusMeters: number;
  label: string;
}

export interface TimeSegment {
  id: string;
  type: 'inside' | 'outside';
  start: number;
  end: number;
  note: string;
}

export interface TrackerSettings {
  goalMode: GoalMode;
  weeklyGoalHours: number;
  weekStart: number; // 0 = Sun, 1 = Mon, 6 = Sat
  workingDays: number[]; // Array of weekday numbers 0 (Sun) - 6 (Sat)
  offDays: string[];     // Array of "YYYY-MM-DD" dates marked as off days
  thresholdEnabled: boolean;
  thresholdStart: string; // "HH:MM" 24h
  thresholdEnd: string;   // "HH:MM" 24h
  // Geolocation Auto-Detect
  orgLocation: OrgLocation | null;
  autoDetectEnabled: boolean;
  autoSyncMode: AutoSyncMode;
  // Notifications & Alerts
  outsideAlertEnabled: boolean;
  outsideAlertMinutes: number;
  endOfDayReminderEnabled: boolean;
  endOfDayReminderMinutes: number;
  weeklyLimitWarningEnabled: boolean;
  weeklyLimitWarningPercent: number;
}

export interface TrackerState {
  currentState: PresenceState;
  sessionStart: number | null;
  currentNote: string;
  segments: TimeSegment[];
  settings: TrackerSettings;
}

export interface RangeStats {
  insideMs: number;
  outsideMs: number;
  outsideTrips: number;
}
