# Threshold — Organization In & Out Tracker

**Threshold** is a mobile-first Progressive Web App (PWA) for **Android, iOS, and Desktop** that tracks when you arrive at, step outside of, and return to your organization. It keeps live timers for both **Time Inside Today** and **Current Trip Outside**, clamps counted hours to configurable organization working hours, and generates weekly goal reports—all stored privately on your device with offline support.

---

## Features

### 1. Three-State Workday Tracking & Same-Date Resume
* **Inside Organization (`inside`):** Live `HH:MM:SS` timer for total time inside today plus current unbroken stretch and arrival timestamp.
* **Outside Organization (`outside`):** Live trip timer for your current time away, with quick reason tags (`Lunch / Break`, `Client / Field`, `Personal`) or a custom note.
* **Off Duty (`off`):**
  * On a **fresh calendar day**, prompts **Arrived Inside (Start Day)** (plus **Arrived earlier? Set arrival time** if you forgot to clock in on arrival).
  * If you tap **Leave for the Day (End Shift)** and return later on the **same date**, it naturally shows **Back Inside Org (Resume Day)** and continues accumulating today's timer without resetting or treating it as a new day.
* **Overnight Open-Session Guard:** If a previous day's shift was left open past midnight, Threshold alerts you and provides a one-tap option to close yesterday's session at your closing time so today's metrics stay clean.

### 2. Optional Organization Threshold Hours (Default `8:00 AM – 6:30 PM`)
* Sessions logged outside your configured threshold hours are **always recorded** in full inside your session history, and live timers always tick so you get instant feedback at any hour.
* **Counted Time** automatically clamps daily and weekly totals to your active organization window (`8:00 AM – 6:30 PM` by default).
* Whenever **Recorded** time differs from **Counted** time, a subtle `Recorded: ...` sub-line appears automatically beneath the counted metric.
* Adjust or toggle the threshold window anytime directly from **Today's Breakdown** or the **Weekly Report** to inspect your Inside/Outside hours across any custom time window.

### 3. Geolocation Auto-Detect (Zero API Cost)
* Uses your device's built-in browser **Geolocation API** (`navigator.geolocation`) and local Haversine distance math—no external paid map APIs or API keys required.
* Tap **Set Org Pin** -> **Use My Current Location** (or enter Latitude/Longitude manually) and choose a perimeter radius (`50m`, `100m`, `150m`, `250m`, or `500m`).
* While the app is open, **Auto-Detect** displays your live distance from the organization pin and offers two modes:
  * **Prompt to Sync (default):** Displays a one-tap banner when you cross inside or outside your organization perimeter.
  * **Auto-Switch:** Automatically transitions your status when crossing the perimeter.

### 4. Notifications & Reminders
* **Fixed Outside Time Alert:** Enable browser notifications and choose a custom trip duration (`15m`, `30m`, `45m`, `60m`, or any custom minute limit). Fires an alert notification and an in-app banner if a single outside trip exceeds your threshold.
* **End-of-Day Reminder:** Optional reminder 15 minutes after your closing threshold if you are still clocked in.
* **Weekly Outside Limit Warning:** Optional alert when you reach 80% of your weekly outside allowance.

### 5. Weekly Reports, Custom Workdays, Off Days & Pacing
* Navigate week-by-week (`Prev` / `Next`) with configurable week start day (**Monday**, **Sunday**, or **Saturday**).
* **Custom Working Weekdays (Advanced Schedule):** Pick any combination of working weekdays (1–7 days) with quick presets (`Mon–Fri`, `Sun–Thu`, `Mon–Thu`, `Mon–Sat`) in **Logs & Goals -> Advanced Work Schedule** or directly from the **Weekly Report**.
* **Off Days & Recalculated Daily Average Goal:** Mark Today as an **Off Day** from the Tracker (or toggle any scheduled workday off in the **Weekly Report**) for holidays or leave. Threshold keeps your weekly target intact and automatically calculates and displays your **new Daily Goal Avg** across the remaining active workdays (for example, `40h` over 5 days = `8h/day`, or `10h/day` with 1 off day and `13h 20m/day` with 2 off days).
* Three weekly goal modes:
  1. **Reach Inside Hours** (e.g., `40h/week` inside)
  2. **Stay Under Outside Limit** (e.g., max `5h/week` outside)
  3. **Reach Outside / Field Hours** (e.g., `10h/week` field visits)
* Includes **Weekly Pacing Hints** across your remaining active workdays, a **7-day Inside vs. Outside paired bar chart**, and a **day-by-day breakdown table**.
* Export via **Copy Summary** (clipboard text for Slack/WhatsApp) or **Download CSV**.

### 6. Quick Entrance QR Links, PWA Shortcuts & JSON Backup
* **URL Action Shortcuts:** Open `/?action=toggle`, `/?action=inside`, or `/?action=outside` to immediately update status—ideal for printing an entrance door QR code or bookmarking on your home screen.
* **Android App Shortcuts:** Long-pressing the installed app icon exposes **Back Inside Org** and **Going Outside** shortcuts.
* **Session Editing & Backup:** Add manual entries, edit timestamps/notes, delete individual logs, and export/restore full **JSON backups** (`threshold-backup-YYYY-MM-DD.json`) when switching devices.

---

## Installing on Mobile (Android & iOS)

Threshold is a full **PWA** with offline asset caching via Workbox (`vite-plugin-pwa`):

* **Android (Chrome):** Tap the **Install App** button in the top bar (or open Chrome's `⋮` menu -> **Install app** / **Add to Home screen**).
* **iPhone & iPad (Safari):** Tap **Install on iOS** in the header (or tap Safari's **Share** button -> **Add to Home Screen**).
  * *Note for iOS notifications:* Web push/local notifications on iOS Safari (16.4+) require adding the app to the Home Screen first.

---

## Tech Stack

* **Framework:** React 19 + TypeScript
* **Build Tool:** Vite 8 + `vite-plugin-pwa` (Workbox offline precaching & manifest)
* **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
* **Typography:** `Plus Jakarta Sans` (UI) + `JetBrains Mono` (tabular timers & metrics)
* **Icons:** `lucide-react`
* **Persistence:** Browser `localStorage` (`org_inout_tracker_v3` with automatic migration from `v1`/`v2`)

---

## Project Structure

```text
├── index.html                        # Entry HTML, PWA/iOS meta tags, Google Fonts
├── metadata.json                     # App metadata & geolocation frame permission
├── package.json                      # Dependencies and npm scripts
├── tsconfig.json                     # TypeScript config (includes vite-plugin-pwa types)
├── vite.config.ts                    # Vite + VitePWA manifest, shortcuts, & Workbox config
├── public/
│   ├── icon.svg                      # Vector brand icon
│   ├── apple-touch-icon.png          # 180x180 iOS home screen icon
│   ├── pwa-192x192.png               # 192x192 Android/Chrome icon
│   ├── pwa-512x512.png               # 512x512 Android/Chrome icon
│   └── pwa-maskable-512x512.png      # 512x512 maskable icon (with safe-zone padding)
└── src/
    ├── main.tsx                      # React root mount + Service Worker registration
    ├── index.css                     # Tailwind CSS v4 setup & font theme tokens
    ├── App.tsx                       # Root state, timers, URL actions, GPS watch, alerts
    ├── types/
    │   └── tracker.ts                # Core TypeScript interfaces
    ├── hooks/
    │   ├── usePWAInstall.ts          # Android install prompt + iOS/standalone detection
    │   └── useOnlineStatus.ts        # Online/offline connectivity hook
    ├── utils/
    │   ├── timeCalc.ts               # Threshold clamping, weekly stats, CSV/JSON export
    │   ├── geolocation.ts            # Geolocation API wrapper & Haversine perimeter math
    │   └── notifications.ts          # Web Notification permission & SW/browser dispatch
    └── components/
        ├── TrackerView.tsx           # Live timers, In/Out actions, Auto-Detect & breakdown
        ├── WeeklyReportView.tsx      # Week navigation, threshold filter, goal bar & chart
        ├── LogsAndSettingsView.tsx   # Goal settings, alerts, geofence, QR links, logs
        ├── Modals.tsx                # Arrival time, threshold window, org pin, log & confirm modals
        ├── PWAInstallButton.tsx      # In-app Android install & iOS guide modal
        └── OfflineIndicator.tsx      # Non-intrusive offline status notice
```

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Start the development server (runs on port 3000)
npm run dev

# 3. Type-check with TypeScript
npm run lint

# 4. Build production bundle (includes service worker & manifest)
npm run build

# 5. Preview the production build locally
npm run preview
```

---

## Platform Limitations & Notes

* **Foreground GPS Only in Browsers:** Web/PWA Geolocation (`watchPosition`) monitors your location while the app is open or active in the foreground. Mobile browsers restrict silent background GPS tracking when a web app is completely closed. For locked-screen background geofencing on Android or iOS, wrap the built `dist/` bundle with **Capacitor** and use native geofencing plugins.
* **Local-Only Storage:** All logs and coordinates stay exclusively on your device (`localStorage`). Use **Export JSON** regularly if you clear browser data or change phones.
