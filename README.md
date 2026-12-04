# Saad Workspace

GitHub Pages: https://zazo0man90-svg.github.io/saad-dashboard/

Select **Explore the demo workspace** to inspect the menus and edit sample projects. Demo changes stay in this browser; they never write to Firebase.

## First-time admin

Select **First time? Set up main admin**, choose your password for `zazo0man90@gmail.com`, and create the account. Verify your email using the dashboard banner, then select **I’ve verified**. Google sign-in with the same verified email also unlocks the admin UI. No password is embedded in the website. The contact-email preference does not change the fixed owner identity. Admin UI visibility does not grant access to other users’ database records.

## Required Firebase setup

Before real sign-in and private storage:

- Add `zazo0man90-svg.github.io` to Authentication → Settings → Authorized domains.
- Enable Google, Email/Password, and optionally GitHub (with its OAuth App callback matching Firebase's auth handler).
- Publish `database.rules.json` in Realtime Database → Rules. The live endpoint initially allowed anonymous reads; the supplied rules restrict data to its authenticated owner.

The public Firebase configuration and verified Europe West database URL are included. No live provider settings or database rules have been changed automatically.

## Offline database

The sidebar shows Connected, Offline, Syncing, or Needs attention. Click it for pending edits, last sync time, and retry. Project and preference writes commit to IndexedDB before entering a persistent per-user outbox. Reconnection replays writes in order, removes acknowledged writes, and refreshes cached data. Permission failures retain queued edits. Sign-out prevents another user from flushing or reading a previous account's queue.

Firebase remembers your signed-in account for offline access. GitHub tokens remain tab-scoped and matched to the Firebase UID. Open the site online once and sign in before relying on offline access. Login and uncached GitHub requests need a network. The production service worker caches the app shell; Google Fonts use a system-font fallback offline. Don't clear browser data before pending changes synchronize. For edits to the same data on several devices, the last synchronized write wins; project arrays are not collaboratively merged.

## Editing and GitHub Pages

```sh
npm ci
npm run dev
npm test
npm run pages
```

Edit `src/`, `app.html`, `public/`, and `firebaseConfig.js`. Root `index.html`, `assets/`, `sw.js`, `favicon.svg`, and `.nojekyll` are generated hosting files. Run `npm run pages` and commit them with the source to main. The existing Pages setup serves the repository root. Production uses hash routes, so Pages needs no server rewrites. A new offline app version is offered through Update & reload.

The UI includes Overview, Projects, Repositories, Activity, Analytics, Team, Integrations, Settings, and owner Administration. Team is currently a personal workspace. Tests mock external services; live OAuth and authenticated database writes need an interactive account check.


## Hotel skills library

The Skills menu catalogs all 10 workflows from [HospitalityOS hotel-ai-skills](https://github.com/hospitalityos/hotel-ai-skills). Search by task, filter by category, and star favorites. **Create brief** turns a property name, objective, and available context into an editable project with a prepared brief and a pinned link to the original skill guide. Open that project and expand **Hotel skill brief** to edit or copy it.

This is a workflow library, not an installed Claude plugin or a connected AI execution service. Original instructions remain on the upstream repository; their proprietary content is not bundled or republished here. Favorites and project briefs use the existing per-user offline cache and Firebase outbox; demo changes stay local.

## TrustYou hotel KPIs

Under **Analytics → TrustYou hotel KPIs**, paste one row per hotel from the official TrustYou CXP Insights or Report Builder figures. Set the Dubai reporting end date and verify that the selected CXP period starts January 1. The table accepts CSV or cells copied from Excel, with the header displayed in the form. Blank optional fields show as unavailable. Preview before saving. Save replaces the snapshot for that signed-in user and uses the existing Firebase/offline queue; it does not edit other workspace settings. No guest review text or TrustYou login is required. The demo cannot save these figures.

This is an import path, not automatic refresh. Do not substitute outputs from the separate unanswered-review GitHub workflow for official YTD metrics. Confirm Firebase's deployed access rules before storing non-public hotel data.

### History
**Analytics → TrustYou History → Import a dated scan** accepts the complete official KPI CSV from the TrustYou GitHub reporter (24 fixed hotel/period/source rows), or a compatible complete baseline. It rejects synthetic, partial, or inconsistent imports. Saved scans are stored individually through the signed-in user's existing Firebase queue; earlier snapshots are not overwritten. The active dashboard displays the most recent Dubai report date and never mixes snapshots. Open View older snapshots to review or export one past report. Reload saved figures reads existing Firebase data; it does not pull directly from TrustYou. Filter by hotel, period, source and metric, then download the selected rows. The history does not need the TrustYou portal to be open. Automatic ingestion is not enabled, and the deployed Firebase rules must be verified before using customer data. Exports contain aggregate figures only.

**Download Excel** exports the filters and metric columns currently shown to an .xlsx workbook, with filterable headers and separate tabs when multiple hotels are included. Download filtered CSV is still available.

TrustYou History and Excel always show review counts alongside the selected metric. When filtering to NPS, the workbook also includes the separate survey response count used for that score.
