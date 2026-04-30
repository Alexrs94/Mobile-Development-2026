# RootRecord Account Hub — PRD

**Status:** MVP scaffold complete (2026-04-30)
**Repo:** `Mobile-Development-2026` (pnpm monorepo)
**Path:** `rootrecord-account-hub-app/`
**Workspace package:** `rootrecord-account-hub-mobile`

---

## Original problem statement (verbatim)

> You are "Emergent", an expert product+engineering agent. Working in a monorepo that contains two existing apps — Weather Manager (`rr-weather-manager-mobile/`) and Business Manager (`rootrecord-business-manager-app/`) — you must analyse both and scaffold a third app: a central RootRecord Account Hub that handles account, subscription, security, notifications, and access/preview of every platform app. Production API base: `https://api.rootrecord.info`. Must match the existing mobile stack (React + Capacitor + Android project). Do not duplicate Weather/Business feature sets; be the home + account + subscriptions + security + connected-apps center. Deliver: findings summary, product spec, technical design, minimal but real scaffold, build verification.

## Architecture

| Layer                | Choice                                                |
|----------------------|-------------------------------------------------------|
| Framework            | React 18 + Create React App (`react-scripts` 5.0.1)   |
| Routing              | `react-router-dom@6` with `HashRouter`                |
| Styling              | Tailwind 3 + `tailwindcss-animate`                    |
| Icons                | `lucide-react`                                        |
| HTTP                 | `axios@1.7` (single instance, Bearer interceptor)     |
| Mobile shell         | Capacitor 6 Android (`com.rootrecord.accounthub`)     |
| Package manager      | pnpm workspace (hoisted node_modules)                 |
| Backend              | Shared primary Worker at `https://api.rootrecord.info` (no new backend added) |

Source of truth for auth / earn / prefs is the **existing** primary API;
this app adds zero new backend code.

## User personas

1. **RootRecord active user** — has a Pro or Lifetime plan and uses Weather
   and/or Business. Wants one place to check subscription status and switch
   between apps.
2. **New user arriving via a sibling app** — installs Weather first, then
   discovers other RootRecord apps through the Hub's "Connected apps" list.
3. **Support-conscious user** — wants to verify active sessions, change
   password, or sign out all devices from a single trusted app.

## Core requirements (static)

- Single sign-in that unlocks every RootRecord app (shared `/api/auth/*`).
- Shared `rr_earn_*` beta balance surfaced on Home.
- Android-first build (Capacitor) with a standard debug APK via gradle.
- No duplication of Weather/Business feature surfaces.
- Every interactive element carries a `data-testid`.

## MVP scope (P0) — **DONE**

- [x] Auth screen (sign-in + create-account) mirroring Business Manager's flow.
- [x] Bottom tab nav: **Home · Apps · Security · Account**.
- [x] Home: identity card, plan badge, shared earn balance, connected-apps list, manage links.
- [x] Connected Apps: Weather / Business / Hub cards with deep-link `Open`, plus Coming Soon teasers.
- [x] Security: change password, active sessions placeholder, sign-out-all — graceful 404 handling.
- [x] Subscription: plan card with entitlement refresh + billing portal link.
- [x] Notifications: three prefs toggles backed by `/api/me/prefs`.
- [x] Account: profile + settings hub + version + sign out.
- [x] About + Help nested screens.
- [x] Earn heartbeat every 25s while signed in (matches Business cadence).
- [x] Auth redirect: `/auth` bounces to `/home` when already signed in.
- [x] React build compiles clean (79.8 kB gzip).
- [x] `cap sync android` succeeds — web assets copied into native project.
- [x] No regressions in Weather or Business builds.

## Backend proposals (documented, NOT implemented)

Tracked in `rootrecord-account-hub-app/docs/API-PROPOSALS.md`:

- `POST /api/me/password` — change password
- `GET /api/me/sessions`, `POST /api/me/sessions/:id/revoke`
- `POST /api/auth/logout {all_devices: true}` semantics
- `GET /api/me/apps` (server-driven connected-apps list with per-app entitlement)
- `POST /api/me/email/request` + `POST /api/me/email/confirm`

Frontend calls them optimistically; Worker 404s degrade to a friendly
"coming soon" toast instead of a red error.

## Prioritised backlog

### P1 — after first real signed-in user

- [ ] Replace static `REGISTERED_APPS` with `GET /api/me/apps`.
- [ ] Live `/api/me/sessions` list + revoke UX.
- [ ] Change-password UI wired end-to-end once the Worker ships.
- [ ] Deep-link probing: verify `weathermanager://` scheme actually triggers
      the installed app on Android 13+ (may need the target apps to declare
      `intent-filter` with `android:autoVerify`).
- [ ] Google Play URL fallback when the target app isn't installed (right
      now the fallback opens after 900 ms — fine but unrefined).

### P2 — nice-to-have

- [ ] Biometric lock on cold start (Capacitor plugin) for users who enable it.
- [ ] Email-change flow with verification.
- [ ] 2FA opt-in (TOTP).
- [ ] Dark/light theme switch in Program Settings.
- [ ] iOS target once Capacitor iOS is generated for the other apps.

## What's implemented (grows over time)

| Date       | Delta                                                        |
|------------|--------------------------------------------------------------|
| 2026-04-30 | Initial scaffold: full MVP + Android Capacitor project + docs + APK build docs. Registered in `pnpm-workspace.yaml`. Added convenience scripts `hub:start`, `hub:build`, `hub:android:assemble` in root `package.json`. |

## Non-goals

- No new backend code.
- No refactor of Weather or Business — the Hub reuses their patterns but does not edit their files.
- No iOS target.
- No shared design-system package yet (see compatibility report for rationale).
- No guest mode (Hub deliberately requires sign-in; it is the account app).

## Next action items

1. Ship the P0 `POST /api/me/password` endpoint on the primary Worker — Hub already calls it.
2. Ship `GET /api/me/sessions` + `POST /api/me/sessions/:id/revoke`.
3. Decide whether deep-link custom schemes should be hardened with Android
   `intent-filter`s in Weather and Business (currently only the Hub attempts
   to launch them — requires target apps to declare the scheme).
4. (Optional) Extract `api.js` + `AuthContext.js` into a `packages/rr-api`
   workspace entry once a fourth app is proposed.
5. Build and smoke-test the debug APK on a physical device (commands in
   `rootrecord-account-hub-app/README.md`).

## How to build the debug APK

From `rootrecord-account-hub-app/frontend/` on a Windows dev machine with
JDK 17 + Android SDK (same prerequisites the other two apps already
require):

```powershell
pnpm run android:assemble:debug
```

Output:

```
rootrecord-account-hub-app/frontend/android/app/build/outputs/apk/debug/app-debug.apk
```

Equivalent (explicit):

```powershell
pnpm install                          # once, from workspace root
pnpm --filter rootrecord-account-hub-mobile run build
pnpm --filter rootrecord-account-hub-mobile exec cap sync android
cd rootrecord-account-hub-app/frontend/android
.\gradlew.bat assembleDebug
```

The APK environment at `/app` in this Emergent pod does not ship JDK or
Android SDK — this mirrors the user's existing workflow (dev machine does
native builds; APKs ship via the public GitHub Releases page for each app).

## Credentials / secrets

- Nothing new committed. `frontend/.env.example` is the only env file in
  git; real `.env.local` / `.env.production` are gitignored.
- `android/local.properties`, keystores, and `google-services.json` remain
  gitignored per the workspace root `.gitignore`.
- No Stripe, Firebase, or third-party keys introduced.
