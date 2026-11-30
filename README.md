# Personal Calendar

Client-only React + Vite + TypeScript calendar backed by the Google Calendar API.
No backend, no client secret: OAuth uses Google Identity Services' token flow in the browser.

## Features
- Month / week / day views, mini-month navigator, "now" line
- All calendars in your Google calendar list, toggle visibility (persisted)
- Create (click a slot/day, `C`, or **+ Create**), edit, delete, move between calendars
- All-day and multi-day events, overlapping-event layout
- Recurring events: edits apply to the single occurrence
- Read-only calendars (holidays, shared) open read-only
- Keys: `T` today · `D`/`W`/`M` view · `←`/`→` (or `J`/`K`) move · `C` create · `Esc` close
- Light/dark (follows OS), mobile layout
- Demo mode with local sample data: no client ID set, or append `?demo`

## Google setup (once, ~5 min)
1. https://console.cloud.google.com/ → create/select a project.
2. **APIs & Services → Library** → enable **Google Calendar API**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform):
   - User type **External**, app name e.g. "Personal Calendar", your email as support/developer contact.
   - **Data access / Scopes**: add `https://www.googleapis.com/auth/calendar`.
   - **Audience / Test users**: add your Google account. Leaving the app in *Testing* is fine for personal use
     (tokens are short-lived anyway; you just re-click Sign in).
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   - Type **Web application**
   - **Authorized JavaScript origins**: `http://localhost:5173` (plus your deployed origin if you host it, e.g. `https://cal.example.com`)
   - No redirect URIs needed.
5. Copy the client ID into `.env.local`:
   ```
   cp .env.example .env.local
   # edit VITE_GOOGLE_CLIENT_ID=...
   ```

## Run
```
npm install
npm run dev        # http://localhost:5173
npm run build      # static files in dist/ — host anywhere (Netlify, Vercel, Cloudflare Pages, GitHub Pages)
```
When hosting, set `VITE_GOOGLE_CLIENT_ID` at build time and add the site origin to the OAuth client's JavaScript origins.

## Notes
- Access token lives in `sessionStorage` (~1h). When it expires the next API call re-prompts via Google's popup.
- Scope is full `calendar` (needed to list calendars and write events).

## Layout
- `src/lib/google.ts` — GIS auth + Calendar REST backend
- `src/lib/demo.ts` — localStorage demo backend (same interface)
- `src/lib/layout.ts` — view ranges, multi-day bar packing, overlap columns
- `src/components/` — MonthView, TimeGridView (week/day), EventModal, MiniMonth
