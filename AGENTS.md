# AGENTS.md — Coding Agent Guide for Threshold

This document gives AI coding agents and contributors full architectural context, data invariants, UI rules, and safe extension patterns for **Threshold** (Organization In/Out Tracker).

---

## 1. Project Summary

**Threshold** is a client-side, offline-capable React + TypeScript + Vite PWA for tracking presence **Inside** vs. **Outside** an organization.

* **Runtime model:** Pure client-side SPA (`vite` dev server on port `3000`, static `dist/` output). There is no backend server or database; all state lives in `localStorage` under `STORAGE_KEY = 'org_inout_tracker_v3'`.
* **Target devices:** Mobile-first (`375px–430px` thumb-zone ergonomics on Android Chrome & iOS Safari) with a responsive multi-column desktop layout (`lg:grid-cols-12`, `max-w-5xl`).

---

## 2. File Map & Responsibilities

| Path | Responsibility |
| :--- | :--- |
| `src/types/tracker.ts` | Canonical TypeScript types (`PresenceState`, `GoalMode`, `AutoSyncMode`, `OrgLocation`, `TimeSegment`, `TrackerSettings`, `TrackerState`, `RangeStats`). |
| `src/utils/timeCalc.ts` | Persistence (`loadTrackerState`, `saveTrackerState`, `v1`/`v2` migration), interval overlap math (`overlapMs`, `getStatsInRange`), threshold window clamping (`getDayActiveWindow`), schedule & off-day daily goal averaging (`getWeekScheduleSummary`), weekly bounds & pacing hints (`getWeekBounds`, `getWeeklyPacingHint`), formatting (`formatHMS`, `formatHuman`, `format12Hour`), and exports (`buildCSVContent`, `buildJSONBackup`, `parseJSONBackup`, `buildWeeklySummaryText`). |
| `src/utils/geolocation.ts` | Browser Geolocation API wrappers (`getCurrentGeoPosition`, `mapGeoError`), `haversineDistanceMeters`, and `evaluatePerimeter`. |
| `src/utils/notifications.ts` | Web `Notification` permission helpers and dispatch via active Service Worker registration (`registration.showNotification`) with `new Notification` fallback. |
| `src/hooks/usePWAInstall.ts` | Captures `beforeinstallprompt`, detects `display-mode: standalone`, and detects iOS/iPadOS Safari. |
| `src/hooks/useOnlineStatus.ts` | Tracks `navigator.onLine` for offline status feedback. |
| `src/App.tsx` | Top-level state owner, 1-second timer tick + `visibilitychange` clock sync, URL query shortcut handler (`?action=toggle\|inside\|outside`), `navigator.geolocation.watchPosition` lifecycle, notification triggers, toast/modal orchestration, and responsive top/bottom navigation shell. |
| `src/components/TrackerView.tsx` | Primary check-in/out hero timer, Auto-Detect perimeter status & sync prompt banner, overdue/end-of-day alert banners, quick reason selector, today's off-day toggle, and live Today's Breakdown card. |
| `src/components/WeeklyReportView.tsx` | Week navigator, interactive org hours filter (`From` / `To` + reset), goal progress bar + adjusted daily average & pacing hint, 4-KPI weekly summary, 7-day paired Inside/Outside bar chart, daily table with per-day off toggles, and Copy/CSV actions. |
| `src/components/LogsAndSettingsView.tsx` | Weekly goal settings with Advanced Work Schedule (working weekdays + today off toggle), notification/alert controls, geofence settings trigger, entrance QR shortcut links, JSON backup/restore, and full session log CRUD list. |
| `src/components/Modals.tsx` | `ArrivalModal`, `WindowModal`, `LogEditorModal`, `ConfirmModal`, `OrgLocationModal`, and `WorkScheduleModal`. |
| `src/components/PWAInstallButton.tsx` | Header/settings install CTA (`Install App` on Chromium, guided modal on iOS Safari). |
| `src/components/OfflineIndicator.tsx` | Offline banner shown only when `!isOnline`. |
| `vite.config.ts` | Configures `VitePWA` (`registerType: 'autoUpdate'`, manifest, app `shortcuts`, Workbox font caching, `devOptions.enabled: true`) and asset copy plugin. |
| `public/*` | `icon.svg`, `apple-touch-icon.png` (180x180), `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`. |

---

## 3. Core Business Logic & Invariants (Do Not Break)

### A. State Machine & Same-Date Resume
`TrackerState.currentState` is one of `'off' | 'inside' | 'outside'`:
1. **`off` -> `inside`**: Starts an inside session (`sessionStart = Date.now()`).
   * **Same-date rule:** Always check `hasTodayActivity(state, now)` before rendering the primary button label.
   * If `false`: render `"Arrived Inside (Start Day)"` and show `"Arrived earlier? Set arrival time"`.
   * If `true`: the user already clocked in/out today and tapped **Leave for the Day**. Render `"Back Inside Org (Resume Day)"` and accumulate onto today's existing totals.
2. **`inside` -> `outside`**: Closes the active `'inside'` segment into `segments` (with `note: 'Inside Org'`), opens an `'outside'` segment with the user's optional `note`.
3. **`outside` -> `inside`**: Closes the active `'outside'` segment into `segments` (preserving `currentNote || 'Outside'`), opens a new `'inside'` segment.
4. **`inside` / `outside` -> `off`** (`handleEndDay`): Closes the active segment and resets `sessionStart = null`.

### B. Threshold Clamping vs. Raw Recording
* **Golden rule:** Every session is **always recorded in full** inside `state.segments`. Never truncate stored timestamps when `thresholdEnabled` is true.
* Clamping happens **strictly at read/aggregation time** inside `getStatsInRange(state, rangeStartMs, rangeEndMs, useThreshold, now)`:
  * When `useThreshold === true`, each calendar day in `[rangeStartMs, rangeEndMs)` is intersected with `[thresholdStart, thresholdEnd]` (default `08:00`–`18:30`).
  * Both `counted` (`useThreshold = true`) and `raw` (`useThreshold = false`) stats are computed so the UI can display `Recorded: ...` via progressive disclosure whenever they differ by `>= 1s` (Today) or `>= 1m` (Weekly).
* The Hero timer (`heroTimerMs`) always shows **live raw elapsed time** (`rawToday.insideMs` when inside/off, `now - sessionStart` when outside) so users receive immediate second-by-second feedback even outside org hours.

### C. Overnight Open Sessions
* If `currentState !== 'off'` and `sessionStart < todayStartMs`, `TrackerView` shows an alert banner offering `onCloseOvernightAtThreshold` to close the stale previous-day session without polluting today's counters (today's counters already clamp to `[todayStartMs, todayEndMs)`).

### D. Geolocation Auto-Detect (`navigator.geolocation`)
* Runs `watchPosition` only when `settings.autoDetectEnabled && settings.orgLocation !== null`.
* `expectedAction`:
  * `'enter'` when `perimeter.isInside && (currentState === 'off' || currentState === 'outside')`
  * `'exit'` when `!perimeter.isInside && currentState === 'inside'`
* Respect `settings.autoSyncMode`:
  * `'prompt'`: show the sync banner unless `dismissedAction === expectedAction`. Reset `dismissedAction` when `expectedAction` turns `null` or when the user manually toggles/refreshes GPS.
  * `'auto'`: immediately transition status once and show a toast.
* **Important:** Do not introduce paid mapping APIs unless explicitly requested (and if requested, follow the `google-maps-platform` skill workflow).

### E. Notification De-Duplication
In `App.tsx`, use refs (`notifiedTripStartRef`, `notifiedEodDateRef`, `notifiedWeekStartRef`) so each outside trip, workday closing reminder (`endOfDayReminderMinutes`), or weekly limit warning (`weeklyLimitWarningPercent`) fires at most once per cycle.

### F. Storage Schema & Migrations
* Always preserve backward compatibility in `loadTrackerState()` (`org_inout_tracker_v1`, `org_inout_tracker_v2`, `org_inout_tracker_v3`) and keep `sanitizeSettings()` defensive against partial/old JSON backups.

### G. Custom Workdays, Off Days & Pro-Rated Weekly Goals
* Default schedule: `weekStart = 6` (Saturday), `weeklyGoalHours = 36`, `workingDays = [0, 1, 2, 3, 6]` (`Sat–Wed`, 5 days). Users can pick any day `0–6` as `weekStart` and any 1–7 weekdays as `workingDays` (`sanitizeWorkingDays` + UI guards ensure `>= 1` day).
* `settings.offDays` (`string[]`, `"YYYY-MM-DD"` local date strings) marks specific dates as off days. Only dates falling on a scheduled workday reduce `activeDaysInWeek` inside `getWeekScheduleSummary()`.
* Marking an off day **never discards** logged hours on that date; it proportionally reduces that week's target (`effectiveGoalMs = goalMs * activeDaysInWeek / scheduledDaysInWeek`) and recalculates `remainingPaceMs` across remaining active workdays.

---

## 4. UI, Styling & Runtime Guardrails

* **No browser blocking dialogs:** Never use `window.alert()`, `window.confirm()`, `window.prompt()`, or `window.open()`. Use `ConfirmModal` and the in-app `toastMsg` system in `App.tsx`.
* **Typography & Tabular Figures:** Use `Plus Jakarta Sans` (`font-sans`) for prose/UI and `JetBrains Mono` (`font-mono tabular-nums`) on all timers, durations, distances, and coordinates.
* **Clean Visual Hierarchy:**
  * Avoid static rounded pill badges (`rounded-full` capsules) for statuses or metadata—render status text inline with `·` separators and semantic color + text/icon.
  * Avoid thick left accent borders (`border-l-4`) or decorative pulsing dots (`animate-pulse`).
  * Keep interactive touch targets `>= 40px–44px` (`min-h-[44px]`) on mobile.
  * Keep the top bar (`h-14`) + mobile bottom tab bar (`h-14`) compact so fixed chrome remains under 15% of mobile viewport height.
* **PWA Integrity:**
  * Keep `manifest.short_name` `<= 12` characters (`"Threshold"`).
  * Keep `purpose: "any"` separate from `purpose: "maskable"` in `vite.config.ts`.
  * Keep `apple-touch-icon.png` as a PNG (iOS Safari ignores SVGs for home screen icons).
  * Keep the `copy-unbundled-src-assets` plugin and `server.hmr` logic intact in `vite.config.ts`.

---

## 5. Verification Checklist Before Finishing Any Edit

Run both commands and ensure zero errors:

```bash
npm run lint    # tsc --noEmit
npm run build   # vite build (validates bundle + VitePWA manifest/SW generation)
```

Also verify manually if changing core flows:
1. Same-date `Arrived Inside` -> `Leave for the Day` -> button switches to `Back Inside Org (Resume Day)` and continues today's counter.
2. Changing `thresholdStart` / `thresholdEnd` updates Today's Breakdown and Weekly Report immediately without altering raw logs.
3. `?action=toggle` / `?action=inside` / `?action=outside` updates status once and strips the query parameter from `window.location`.
4. JSON export (`buildJSONBackup`) re-imports cleanly via `parseJSONBackup`.

---

## 6. Safe Future Extension Paths

* **Locked-Screen Background Geofencing (Native):** Wrap `dist/` with Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/ios`) and bridge a native background geofencing plugin into `App.tsx`'s `handlePrimaryAction` / `closeActiveSegment`.
* **Background-Reliable iOS Push Alerts:** Add an Express backend (`server.ts` + `web-push` with VAPID keys) to schedule/cancel server-side push notifications when the user taps **Going Outside** / **Back Inside**.
* **Multi-Device Cloud Sync:** Replace or augment `loadTrackerState` / `saveTrackerState` with an authenticated backend (e.g., Firebase Firestore or Cloud SQL), keeping `localStorage` as an offline cache.
