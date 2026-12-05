import React, { useEffect, useState } from 'react';
import { CalendarDays, Crosshair, MapPin, X } from 'lucide-react';
import type { AutoSyncMode, OrgLocation, TimeSegment } from '../types/tracker';
import { getCurrentGeoPosition } from '../utils/geolocation';
import {
  DEFAULT_THRESHOLD_END,
  DEFAULT_THRESHOLD_START,
  formatWorkingDaysSummary,
  getOrderedWeekdays,
  toDateInputValue,
  toTimeInputValue,
  WEEKDAY_SHORT,
} from '../utils/timeCalc';

interface ArrivalModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (arrivalMs: number) => void;
}

export const ArrivalModal: React.FC<ArrivalModalProps> = ({ open, onClose, onConfirm }) => {
  const [timeVal, setTimeVal] = useState('09:00');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setTimeVal(toTimeInputValue(Date.now()));
      setError('');
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!timeVal) return;
    const [hh, mm] = timeVal.split(':').map(Number);
    const d = new Date();
    d.setHours(hh, mm, 0, 0);
    if (d.getTime() > Date.now()) {
      setError('Arrival time cannot be in the future.');
      return;
    }
    onConfirm(d.getTime());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="arrival-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-safe shadow-xl sm:rounded-2xl"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 id="arrival-modal-title" className="text-base font-bold text-slate-900">
            Set Today&apos;s Arrival Time
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Pick the time you arrived at your organization today.
        </p>

        <div className="mt-4">
          <label htmlFor="arrival-time-input" className="block text-xs font-semibold text-slate-700">
            Arrival Time Today
          </label>
          <input
            id="arrival-time-input"
            type="time"
            value={timeVal}
            onChange={(e) => {
              setTimeVal(e.target.value);
              setError('');
            }}
            className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
          />
          {error && <p className="mt-1.5 text-xs font-medium text-red-600">{error}</p>}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Start From Time
          </button>
        </div>
      </form>
    </div>
  );
};

interface WindowModalProps {
  open: boolean;
  enabled: boolean;
  start: string;
  end: string;
  onClose: () => void;
  onSave: (enabled: boolean, start: string, end: string) => void;
}

export const WindowModal: React.FC<WindowModalProps> = ({
  open,
  enabled,
  start,
  end,
  onClose,
  onSave,
}) => {
  const [localEnabled, setLocalEnabled] = useState(enabled);
  const [localStart, setLocalStart] = useState(start);
  const [localEnd, setLocalEnd] = useState(end);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setLocalEnabled(enabled);
      setLocalStart(start);
      setLocalEnd(end);
      setError('');
    }
  }, [open, enabled, start, end]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (localEnabled && localStart >= localEnd) {
      setError('Start time must be earlier than end time.');
      return;
    }
    onSave(localEnabled, localStart, localEnd);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="window-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-safe shadow-xl sm:rounded-2xl"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 id="window-modal-title" className="text-base font-bold text-slate-900">
            Organization Counted Hours
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Sessions outside these hours are still recorded in your logs, while counted totals reflect time within this window.
        </p>

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <label htmlFor="modal-threshold-toggle" className="text-sm font-semibold text-slate-900">
            Count only within Org Hours
          </label>
          <input
            id="modal-threshold-toggle"
            type="checkbox"
            checked={localEnabled}
            onChange={(e) => setLocalEnabled(e.target.checked)}
            className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
          />
        </div>

        <div className={`mt-4 grid grid-cols-2 gap-3 transition-opacity ${localEnabled ? 'opacity-100' : 'opacity-45'}`}>
          <div>
            <label htmlFor="modal-start-time" className="block text-xs font-semibold text-slate-700">
              Start Time
            </label>
            <input
              id="modal-start-time"
              type="time"
              value={localStart}
              disabled={!localEnabled}
              onChange={(e) => {
                setLocalStart(e.target.value);
                setError('');
              }}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label htmlFor="modal-end-time" className="block text-xs font-semibold text-slate-700">
              End Time
            </label>
            <input
              id="modal-end-time"
              type="time"
              value={localEnd}
              disabled={!localEnabled}
              onChange={(e) => {
                setLocalEnd(e.target.value);
                setError('');
              }}
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 disabled:bg-slate-50"
            />
          </div>
        </div>

        {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}

        <button
          type="button"
          onClick={() => {
            setLocalEnabled(true);
            setLocalStart(DEFAULT_THRESHOLD_START);
            setLocalEnd(DEFAULT_THRESHOLD_END);
            setError('');
          }}
          className="mt-3 min-h-[36px] text-xs font-semibold text-blue-600 hover:text-blue-700"
        >
          Reset to Default (8:00 AM – 6:30 PM)
        </button>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Apply
          </button>
        </div>
      </form>
    </div>
  );
};

interface LogEditorModalProps {
  open: boolean;
  segment: TimeSegment | null; // null = creating a new manual entry
  onClose: () => void;
  onSave: (seg: TimeSegment) => void;
}

export const LogEditorModal: React.FC<LogEditorModalProps> = ({ open, segment, onClose, onSave }) => {
  const [type, setType] = useState<'inside' | 'outside'>('outside');
  const [dateStr, setDateStr] = useState('');
  const [startStr, setStartStr] = useState('');
  const [endStr, setEndStr] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      if (segment) {
        setType(segment.type);
        setDateStr(toDateInputValue(segment.start));
        setStartStr(toTimeInputValue(segment.start));
        setEndStr(toTimeInputValue(segment.end));
        setNote(segment.note);
      } else {
        const now = Date.now();
        setType('outside');
        setDateStr(toDateInputValue(now));
        setStartStr(toTimeInputValue(now - 1800000));
        setEndStr(toTimeInputValue(now));
        setNote('');
      }
      setError('');
    }
  }, [open, segment]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateStr || !startStr || !endStr) {
      setError('Please enter date, start time, and end time.');
      return;
    }
    const [y, m, d] = dateStr.split('-').map(Number);
    const [sh, sm] = startStr.split(':').map(Number);
    const [eh, em] = endStr.split(':').map(Number);
    const startMs = new Date(y, m - 1, d, sh, sm, 0, 0).getTime();
    const endMs = new Date(y, m - 1, d, eh, em, 0, 0).getTime();

    if (endMs <= startMs) {
      setError('End time must be after start time.');
      return;
    }

    onSave({
      id: segment ? segment.id : `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      start: startMs,
      end: endMs,
      note: note.trim() || (type === 'inside' ? 'Inside Org' : 'Outside'),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-editor-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-safe shadow-xl sm:rounded-2xl"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-center justify-between">
          <h3 id="log-editor-title" className="text-base font-bold text-slate-900">
            {segment ? 'Edit Session' : 'Add Manual Entry'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setType('inside')}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              type === 'inside' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            Inside Org
          </button>
          <button
            type="button"
            onClick={() => setType('outside')}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              type === 'outside' ? 'bg-white text-amber-700 shadow-xs' : 'text-slate-600'
            }`}
          >
            Outside Org
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="log-date" className="block text-xs font-semibold text-slate-700">
              Date
            </label>
            <input
              id="log-date"
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="log-start" className="block text-xs font-semibold text-slate-700">
                Start Time
              </label>
              <input
                id="log-start"
                type="time"
                value={startStr}
                onChange={(e) => {
                  setStartStr(e.target.value);
                  setError('');
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="log-end" className="block text-xs font-semibold text-slate-700">
                End Time
              </label>
              <input
                id="log-end"
                type="time"
                value={endStr}
                onChange={(e) => {
                  setEndStr(e.target.value);
                  setError('');
                }}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>
          <div>
            <label htmlFor="log-note" className="block text-xs font-semibold text-slate-700">
              Note / Reason
            </label>
            <input
              id="log-note"
              type="text"
              value={note}
              placeholder={type === 'inside' ? 'Inside Org' : 'e.g., Client visit, Lunch'}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
            />
          </div>
        </div>

        {error && <p className="mt-2 text-xs font-medium text-red-600">{error}</p>}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Save Entry
          </button>
        </div>
      </form>
    </div>
  );
};

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  message,
  confirmLabel,
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-sm rounded-t-3xl bg-white p-6 pb-safe shadow-xl sm:rounded-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <h3 id="confirm-modal-title" className="text-base font-bold text-slate-900">
          {title}
        </h3>
        <p className="mt-1.5 text-sm text-slate-600">{message}</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[44px] rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

interface OrgLocationModalProps {
  open: boolean;
  orgLocation: OrgLocation | null;
  autoDetectEnabled: boolean;
  autoSyncMode: AutoSyncMode;
  onClose: () => void;
  onSave: (
    location: OrgLocation | null,
    autoDetectEnabled: boolean,
    autoSyncMode: AutoSyncMode
  ) => void;
}

const RADIUS_OPTIONS = [50, 100, 150, 250, 500];

export const OrgLocationModal: React.FC<OrgLocationModalProps> = ({
  open,
  orgLocation,
  autoDetectEnabled,
  autoSyncMode,
  onClose,
  onSave,
}) => {
  const [label, setLabel] = useState('Main Office');
  const [latStr, setLatStr] = useState('');
  const [lngStr, setLngStr] = useState('');
  const [radiusInput, setRadiusInput] = useState('100');
  const [enableAuto, setEnableAuto] = useState(true);
  const [syncMode, setSyncMode] = useState<AutoSyncMode>('prompt');
  const [locating, setLocating] = useState(false);
  const [accuracyHint, setAccuracyHint] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setLabel(orgLocation?.label || 'Main Office');
      setLatStr(orgLocation ? String(orgLocation.lat) : '');
      setLngStr(orgLocation ? String(orgLocation.lng) : '');
      setRadiusInput(String(orgLocation?.radiusMeters || 100));
      setEnableAuto(orgLocation ? autoDetectEnabled : true);
      setSyncMode(autoSyncMode);
      setAccuracyHint('');
      setError('');
    }
  }, [open, orgLocation, autoDetectEnabled, autoSyncMode]);

  if (!open) return null;

  const parsedRadius = parseInt(radiusInput, 10);

  const handleUseCurrentLocation = async () => {
    setLocating(true);
    setError('');
    setAccuracyHint('');
    try {
      const fix = await getCurrentGeoPosition();
      setLatStr(fix.lat.toFixed(6));
      setLngStr(fix.lng.toFixed(6));
      setAccuracyHint(`Captured current GPS (±${fix.accuracy}m accuracy)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch current GPS location.');
    } finally {
      setLocating(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(latStr);
    const lng = parseFloat(lngStr);
    if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setError('Enter valid coordinates or tap "Use My Current Location".');
      return;
    }
    if (Number.isNaN(parsedRadius) || parsedRadius < 20 || parsedRadius > 10000) {
      setError('Enter a perimeter radius between 20m and 10,000m.');
      return;
    }
    onSave(
      {
        lat,
        lng,
        radiusMeters: parsedRadius,
        label: label.trim() || 'Organization',
      },
      enableAuto,
      syncMode
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="org-loc-title"
    >
      <form
        onSubmit={handleSubmit}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 pb-safe shadow-xl sm:rounded-2xl"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-slate-700" aria-hidden="true" />
            <h3 id="org-loc-title" className="text-base font-bold text-slate-900">
              Organization Coordinates
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Saved privately on your device. Auto-Detect checks your browser GPS while the app is open and prompts you to sync when entering or leaving this radius.
        </p>

        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-slate-900 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
        >
          <Crosshair className="h-4 w-4" aria-hidden="true" />
          <span>{locating ? 'Reading Device GPS...' : 'Use My Current Location'}</span>
        </button>

        {accuracyHint && (
          <p className="mt-2 text-xs font-medium text-emerald-700">{accuracyHint}</p>
        )}

        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <div>
            <label htmlFor="org-loc-label" className="block text-xs font-semibold text-slate-700">
              Place Name
            </label>
            <input
              id="org-loc-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Main Office, Campus"
              className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="org-lat" className="block text-xs font-semibold text-slate-700">
                Latitude
              </label>
              <input
                id="org-lat"
                type="number"
                step="any"
                value={latStr}
                onChange={(e) => {
                  setLatStr(e.target.value);
                  setError('');
                }}
                placeholder="37.422000"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="org-lng" className="block text-xs font-semibold text-slate-700">
                Longitude
              </label>
              <input
                id="org-lng"
                type="number"
                step="any"
                value={lngStr}
                onChange={(e) => {
                  setLngStr(e.target.value);
                  setError('');
                }}
                placeholder="-122.084000"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="org-custom-radius" className="block text-xs font-semibold text-slate-700">
              Perimeter Radius (meters)
            </label>
            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
              {RADIUS_OPTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRadiusInput(String(r));
                    setError('');
                  }}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                    parsedRadius === r
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                  }`}
                >
                  {r}m
                </button>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Custom:</span>
              <input
                id="org-custom-radius"
                type="number"
                min="20"
                max="10000"
                step="1"
                value={radiusInput}
                onChange={(e) => {
                  setRadiusInput(e.target.value);
                  setError('');
                }}
                className="min-h-[38px] w-24 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums"
              />
              <span className="text-xs text-slate-500">m (min 20m)</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label htmlFor="org-autodetect-enable" className="text-xs font-semibold text-slate-800">
              Enable Auto-Detect on Tracker
            </label>
            <input
              id="org-autodetect-enable"
              type="checkbox"
              checked={enableAuto}
              onChange={(e) => setEnableAuto(e.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
          </div>

          {enableAuto && (
            <div>
              <span className="block text-xs font-semibold text-slate-700">When boundary crossed</span>
              <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setSyncMode('prompt')}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    syncMode === 'prompt' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Prompt to Sync
                </button>
                <button
                  type="button"
                  onClick={() => setSyncMode('auto')}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                    syncMode === 'auto' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Auto-Switch
                </button>
              </div>
            </div>
          )}
        </div>

        {error && <p className="mt-2.5 text-xs font-medium text-red-600">{error}</p>}

        <div className="mt-5 flex items-center gap-3">
          {orgLocation && (
            <button
              type="button"
              onClick={() => onSave(null, false, 'prompt')}
              className="min-h-[44px] rounded-xl border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-600 hover:bg-red-50"
            >
              Clear Pin
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Save Location
          </button>
        </div>
      </form>
    </div>
  );
};

interface WorkScheduleModalProps {
  open: boolean;
  workingDays: number[];
  weekStart: number;
  onClose: () => void;
  onSave: (workingDays: number[]) => void;
}

const SCHEDULE_PRESETS: Array<{ label: string; days: number[] }> = [
  { label: 'Sat–Wed', days: [0, 1, 2, 3, 6] },
  { label: 'Sun–Thu', days: [0, 1, 2, 3, 4] },
  { label: 'Mon–Fri', days: [1, 2, 3, 4, 5] },
  { label: 'Mon–Thu', days: [1, 2, 3, 4] },
];

export const WorkScheduleModal: React.FC<WorkScheduleModalProps> = ({
  open,
  workingDays,
  weekStart,
  onClose,
  onSave,
}) => {
  const [selectedDays, setSelectedDays] = useState<number[]>(workingDays);
  const [hint, setHint] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedDays([...workingDays].sort((a, b) => a - b));
      setHint('');
    }
  }, [open, workingDays]);

  if (!open) return null;

  const orderedDays = getOrderedWeekdays(weekStart);

  const toggleDay = (dow: number) => {
    setHint('');
    setSelectedDays((prev) => {
      if (prev.includes(dow)) {
        if (prev.length <= 1) {
          setHint('Keep at least 1 working day selected.');
          return prev;
        }
        return prev.filter((d) => d !== dow);
      }
      return [...prev, dow].sort((a, b) => a - b);
    });
  };

  const applyPreset = (days: number[]) => {
    setHint('');
    setSelectedDays([...days].sort((a, b) => a - b));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedDays.length === 0) return;
    onSave(selectedDays);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="work-schedule-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-3xl bg-white p-6 pb-safe shadow-xl sm:rounded-2xl"
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-slate-700" aria-hidden="true" />
            <h3 id="work-schedule-title" className="text-base font-bold text-slate-900">
              Working Weekdays
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Pick the days you normally work each week. Your weekly goal will average across these days (minus any specific off days).
        </p>

        <div className="mt-4">
          <span className="block text-xs font-semibold text-slate-700">Quick Presets</span>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {SCHEDULE_PRESETS.map((preset) => {
              const active =
                preset.days.length === selectedDays.length &&
                preset.days.every((d) => selectedDays.includes(d));
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset.days)}
                  className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700">Custom Days</span>
            <span className="font-medium text-slate-500">
              {formatWorkingDaysSummary(selectedDays, weekStart)}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1.5">
            {orderedDays.map((dow) => {
              const selected = selectedDays.includes(dow);
              return (
                <button
                  key={dow}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleDay(dow)}
                  className={`min-h-[44px] rounded-xl text-xs font-bold transition-colors ${
                    selected
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  {WEEKDAY_SHORT[dow]}
                </button>
              );
            })}
          </div>
          {hint && <p className="mt-2 text-xs font-medium text-amber-700">{hint}</p>}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Save Schedule
          </button>
        </div>
      </form>
    </div>
  );
};


