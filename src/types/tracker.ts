export type PresenceState = 'off' | 'inside' | 'outside';

export type GoalMode = 'inside_target' | 'outside_limit' | 'outside_target';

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
  thresholdEnabled: boolean;
  thresholdStart: string; // "HH:MM" 24h
  thresholdEnd: string;   // "HH:MM" 24h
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
