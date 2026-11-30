# Personal Calendar

Client-only React + Vite + TypeScript calendar backed by the Google Calendar and Google Tasks APIs.
No backend, no client secret: OAuth uses Google Identity Services' token flow in the browser.

## Features
- Month / week / day views, mini-month navigator, "now" line
- All calendars in your Google calendar list, toggle visibility (persisted)
- Create (click a slot/day, `C`, or **+ Create**), edit, delete, move between calendars
- All-day and multi-day events, overlapping-event layout
- Recurring events: edits apply to the single occurrence
- Read-only calendars (holidays, shared) open read-only
- Keys: `T` today · `D`/`W`/`M` view · `←`/`→` (or `J`/`K`) move · `C` create · `Esc` close
- **Google Tasks**: dated tasks appear on the calendar (all-day lane) with a tick to complete;
  Tasks panel (`G` or **Tasks** button) groups Overdue / Today / Upcoming / No date / Completed;
  quick-add, edit title/notes/due date, complete, delete, move between lists; toggle task lists in the sidebar;
  click any slot → switch the new-item dialog between **Event** and **Task**
- **Settings → Appearance** (⚙ in toolbar or sidebar): Default (follows OS), Light, Dark, or **Study notebook**
  (kraft-paper sidebar, ruled notebook paper with red margin and hole punches, Dymo-tape title,
  sticky-note tasks panel, handwritten + Courier fonts, classroom backdrop). Saved per browser.
- Mobile layout
- Demo mode with local sample data: no client ID set, or append `?demo`

## Google setup (once, ~5 min)
1. https://console.cloud.google.com/ → create/select a project.
2. **APIs & Services → Library** → enable **Google Calendar API** and **Google Tasks API**.
3. **APIs & Services → OAuth consent screen** (Google Auth Platform):
   - User type **External**, app name e.g. "Personal Calendar", your email as support/developer contact.
   - **Data access / Scopes**: add `https://www.googleapis.com/auth/calendar` and `https://www.googleapis.com/auth/tasks`.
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
- Scopes: full `calendar` (list calendars, write events) and `tasks`.
- Google Tasks stores due dates without a time, so tasks always show as all-day items.
- Moving a task to another list recreates it there (new ID; subtasks under it are not carried over).

## Layout
- `src/lib/google.ts` — GIS auth + Calendar and Tasks REST backend
- `src/lib/demo.ts` — localStorage demo backend (same interface)
- `src/lib/layout.ts` — view ranges, multi-day bar packing, overlap columns
- `src/theme-study.css`, `src/lib/theme.ts`, `public/classroom.jpg` — Study notebook theme
- `src/components/` — MonthView, TimeGridView (week/day), EventModal, TaskModal, TasksPanel, MiniMonth
