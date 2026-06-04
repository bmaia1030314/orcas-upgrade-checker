# Project Context

- **Owner:** brunomaia
- **Project:** vibe
- **Stack:** React + TypeScript + Vite + Three.js
- **Created:** 2026-03-15

## Learnings

- Initialized as security and scale specialist.
- Prioritizes risk mitigation, maintainability, and enterprise-safe defaults.

## Work Log

### 2026-03-15: PWA & Offline Support Implementation

**Task:** Add Progressive Web App capabilities and offline support to Averca Weather App

**Completed:**

1. **PWA Plugin Integration**
   - Installed `vite-plugin-pwa` with legacy peer deps (Vite 8 compatibility)
   - Configured VitePWA plugin in `vite.config.ts` with generateSW mode
   - Service worker auto-updates enabled

2. **Caching Strategies Implemented**
   - **API Caching:** NetworkFirst strategy for Open-Meteo API (15-minute cache, 10-second timeout)
   - **Static Assets:** CacheFirst for JS/CSS/fonts (30-day expiration, 50 max entries)
   - **Images:** CacheFirst for images (30-day expiration, 30 max entries)
   - **Runtime caching:** Workbox precaching with automatic manifest generation

3. **Web App Manifest**
   - App name: "Averca Weather" / short: "Weather"
   - Standalone display mode with portrait orientation
   - Theme colors configured for light (#4A90E2) and dark modes
   - Icon placeholders configured (192x192, 512x512)

4. **Offline Support Features**
   - Created `weatherCache.ts` utility for localStorage caching
   - Created `useOnlineStatus.ts` hook for network detection
   - Modified `App.tsx` to use cache when offline
   - Offline data served with clear user notification
   - 15-minute cache duration for weather data

5. **Network Status Detection**
   - Real-time online/offline indicator in header
   - Visual warning badge when offline
   - Auto-refresh when reconnecting to network
   - Accessible status updates with aria-live regions

6. **UI Enhancements**
   - Created `App.css` with offline indicator styles
   - Pulse animation for offline warning
   - Dark mode support for all PWA indicators
   - "Last updated" timestamp display
   - Refresh button for manual updates

7. **Build Configuration**
   - Updated `tsconfig.app.json` to exclude test files from production build
   - Fixed TypeScript errors for production compilation
   - Verified PWA artifact generation (manifest.webmanifest, sw.js, registerSW.js)

**Security Considerations:**
- Service worker uses HTTPS-only caching patterns
- API cache limits prevent storage abuse (10 max entries)
- localStorage wrapped with error handling
- No sensitive data cached (only public weather forecasts)
- Cache expiration enforced to prevent stale data

**Scale Considerations:**
- Workbox runtime caching reduces API load
- Static asset caching improves repeat visit performance
- Image caching reduces bandwidth usage
- Network-first with fallback ensures reliability
- Cache size limits prevent storage overflow

**Build Output:**
- Service worker: `dist/sw.js` (1.7 KB)
- Manifest: `dist/manifest.webmanifest` (449 bytes)
- Registration script: `dist/registerSW.js` (134 bytes)
- Total precached: 7 entries (1.09 MB)

**Next Steps:**
- Generate actual PWA icons (currently placeholders)
- Consider adding install prompt for better PWA discovery
- Monitor cache hit rates in production
- Consider adding offline queue for user actions

---

### 2026-03-16: Auto-Refresh & Data Freshness Implementation

**Task:** Implement comprehensive auto-refresh system with data freshness indicators

**Completed:**

1. **useDataFreshness Hook** (`src/useDataFreshness.ts`)
   - Custom hook for managing data freshness state
   - Configurable auto-refresh intervals (15 min, 30 min, 1 hour, off)
   - Stale data detection based on configurable threshold (30 min default)
   - Relative time formatting (just now, X minutes/hours ago)
   - Integration with Page Visibility API for smart refresh control
   - Automatic background refresh on page refocus (15 min threshold)

2. **Auto-Refresh System**
   - Automatic refresh every 30 minutes by default (configurable)
   - Pauses when tab is hidden using Page Visibility API
   - Resumes when tab becomes visible
   - Background refresh with toast notification
   - Does not interfere with manual refreshes

3. **Pull-to-Refresh (Mobile)**
   - Touch-based pull-to-refresh gesture on main content
   - Visual indicator with distance tracking (0-150px)
   - "Pull to refresh" / "Release to refresh" feedback
   - Smooth CSS animations for pull indicator
   - Triggers data refresh on release when threshold met

4. **Manual Refresh Button**
   - Enhanced refresh button in header with spinning animation
   - Disabled state during active refresh to prevent spam
   - Integrates with data freshness tracking
   - Visual feedback with rotation animation

5. **Stale Data Indicator**
   - "Last updated X minutes/hours ago" display in header
   - Relative time updates every minute automatically
   - Orange warning color when data is >30 minutes old
   - Warning emoji (⚠️) for stale data
   - Accessible with aria-live updates

6. **Background Refresh on Focus**
   - Automatically checks data age when user returns to tab
   - Triggers refresh if data is >15 minutes old
   - Shows brief "Refreshing..." toast notification
   - Non-intrusive background operation

7. **Settings UI**
   - Dropdown settings menu with gear icon
   - Four auto-refresh interval options: 15 min, 30 min, 1 hour, Off
   - Visual indication of active interval
   - Persisted to localStorage for session continuity

8. **CSS Enhancements** (`src/App.css`)
   - Pull-to-refresh indicator styles with smooth transitions
   - Refresh toast notification with slide-down animation
   - Stale data warning styling (orange text + weight)
   - Spinning animation for refresh button
   - Settings dropdown menu with glassmorphism design
   - Mobile-optimized touch interactions

**Security & Privacy:**
- No sensitive data in refresh operations
- All refresh intervals respect user preferences
- localStorage used only for user settings
- No tracking of usage patterns

**Performance:**
- Refresh intervals pause when tab hidden (battery optimization)
- Pull-to-refresh debounced to prevent excessive API calls
- Toast notifications auto-dismiss after 2 seconds
- Minute counter updates efficiently using setInterval

**Accessibility:**
- Stale data indicator has aria-live region for screen readers
- Refresh button has proper aria-label
- Settings menu has aria-expanded state
- All interactive elements keyboard accessible

**User Experience:**
- Non-intrusive background refreshes
- Clear visual feedback for all refresh operations
- Intuitive pull-to-refresh on mobile
- Configurable intervals for user control
- Persistent settings across sessions

**Technical Implementation:**
- React hooks for clean state management
- Page Visibility API for tab state detection
- Touch events for pull-to-refresh
- CSS animations for smooth interactions
- TypeScript for type safety
- localStorage for settings persistence

**Build Status:**
- All TypeScript compilation successful for new features
- Pre-existing WeatherScene3D.tsx errors (unrelated to this task)
- Ready for testing in development environment

---

### 2026-03-30: Production-safe timeout and Azure error-handling refactor

**Task:** Improve timeout/error handling consistency in auth/session and Azure utilities; reduce duplicated API route error mapping in `app/api/servers/[serverId]/**`.

**Completed:**

1. **Auth token timeout hardening**
   - Refactored `getAccessToken` to use `AbortController` instead of `Promise.race` timer rejection.
   - Preserved timeout default and user-facing error semantics while making timeout cancellation explicit.
   - Kept singleton credential behavior unchanged.

2. **Shared ARM request utility**
   - Added `lib/azure/arm-request.ts` with:
     - `fetchAzureArm(...)` for consistent request timeout + abort behavior.
     - `throwForAzureArmResponse(...)` for consistent HTTP failure formatting.
   - Adopted in `subscriptions`, `server-config`, `mysql provider upgrade`, and MySQL upgrade validation probe.

3. **Shared API route Azure error mapping**
   - Added `lib/api/azure-route-errors.ts` with:
     - centralized Azure auth/timeout/unknown error mapping,
     - reusable `apiErrorResponse(...)`,
     - no-store cache header constant.
   - Safely reduced duplicated error boilerplate across server-id route handlers while preserving endpoint payload shape.

4. **Focused tests for behavior-sensitive paths**
   - Added `tests/auth-session-timeout.test.ts` for abort-signal propagation and timeout error behavior.
   - Added `tests/azure-route-errors.test.ts` for auth/timeout/500 response mapping and fallback message handling.
   - Existing auth/session tests remain green.

**Operational notes:**
- Timeout failures now consistently surface as `AzureRequestTimeoutError` in utility layers and map to `504` in refactored server-id API routes.
- Authentication detection is now centralized and less fragile to route-by-route drift.
- Rollback remains straightforward: route helpers and ARM wrapper are additive and can be reverted file-by-file.
