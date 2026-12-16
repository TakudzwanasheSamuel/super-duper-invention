# myBudget - Personal Finance & Budget Tracker

myBudget is an offline-first money app built for life in Zimbabwe: USD and ZiG side by side, EcoCash, InnBucks, O'mari, cash and bank wallets, kombi fares and mukando. Everything stays on your phone.

## ✨ Features

**Every day**
*   **Quick Add** — log a spend in a couple of taps: numpad, USD/ZiG toggle with live conversion, wallet chips, backdating, one-tap repeats of recent spends, and a category picked from your note ("kombi" → Transport) using your own history first.
*   **Home** — real balance across wallets, safe-to-spend today, budget peek, logging streak, and an activity feed with swipe-to-delete and Undo.
*   **Wallets & transfers** — starting balances, fixing a wallet to what's really in it, and moving money between wallets with cash-out fees and the 2% IMTT worked out for you.

**Planning (Plan tab)**
*   **Monthly and category budgets** with warnings as you approach or pass them.
*   **Savings goals** with deadlines ("$12/week to make March"), top-ups and withdrawals.
*   **Lent & borrowed (IOUs)** — who owes who, partial repayments, due-date reminders, and **Split a bill**: your share is spending, everyone else's becomes an IOU.
*   **Mukando** — rotating savings groups: your rounds, missed rounds, and the day the pot comes to you, with reminders.
*   **Bills & income** — salary and bills that can log themselves on their day, with mark-paid and reminders.
*   **Grocery list with a price tracker** — tick off your usual shop, log the basket from a wallet, and see price changes, the cheapest shop and how much your basket has gone up.

**Understanding (Insights tab)**
*   Month-by-month spending, category donut, 6-month cash flow (in vs out), weekly rhythm, spending calendar and a searchable transaction browser.
*   **Monthly Wrapped** — a tap-through story of your month with a shareable summary.

**Peace of mind**
*   PIN lock with biometrics, hide-amounts privacy mode, dark ("Msasa Dusk") and light ("Daylight") themes.
*   Daily log reminder, bill, IOU and mukando reminders.
*   **Cloud backup** — sign in with Google or email; backups are encrypted on the phone with your own passphrase before upload (Firebase Firestore, Johannesburg), with daily automatic backups and restore on a new phone.
*   Backup and restore (JSON) and CSV export.
*   Android home-screen widgets: balance, today's spend, daily allowance and a quick-add button.

## 🛠️ Tech Stack

*   **Framework:** [React Native](https://reactnative.dev/) with [Expo](https://expo.dev/)
*   **State Management:** [Zustand](https://github.com/pmndrs/zustand)
*   **Database:** [SQLite](https://www.sqlite.org/index.html) via `expo-sqlite` for local data persistence.
*   **Navigation:** [Expo Router](https://docs.expo.dev/router/introduction/) (file-based routing).
*   **Styling:** StyleSheet with a token-based theme (`src/theme`), Reanimated 4 for motion.

## 🚀 Getting Started

1.  **Clone the repository.**
2.  **Install dependencies:**
    ```bash
    npm install
    ```
3.  **Run the application (Expo Go for everyday work):**
    ```bash
    npx expo start -c
    ```
    Then press `a` for Android or scan the QR with Expo Go.

### Features that require a development build (not Expo Go)

Some integrations are unsupported in Expo Go and only work in a dev build / EAS
build:

*   **Reminders** (daily nudge, bills, IOUs, mukando) — `expo-notifications` is
    gated behind a runtime check; in Expo Go scheduling is silently skipped.
*   **Home-screen widgets** — `react-native-android-widget` requires a native
    build.
*   **Google sign-in for cloud backup** — `@react-native-google-signin/google-signin`
    is native. Each signing key's SHA-1 must be added to the Android app in the
    Firebase console (`cd android; ./gradlew signingReport`).

Create a dev build with:

```bash
npx expo prebuild
npx expo run:android
```

### Signing (your own key)

Builds are signed with your own key when it's configured (see
`plugins/withReleaseSigning.js`), so APKs from GitHub releases update each
other and Google sign-in recognises the app. The key and its passwords stay
out of the repo, in `%USERPROFILE%\.gradle\gradle.properties`:

```properties
MYBUDGET_STORE_FILE=D:/keys/mybudget.jks
MYBUDGET_STORE_PASSWORD=...
MYBUDGET_KEY_ALIAS=mybudget
MYBUDGET_KEY_PASSWORD=...
```

Back up the `.jks` file. If it's lost, existing installs can't be updated.

## 🌐 Web portal

`web/` is a Next.js site deployed on Vercel. It has:

- **Download page**: serves the newest APK from the public releases repo (`TakudzwanasheSamuel/mybudget-releases`).
- **Privacy policy** at `/privacy`.
- **Account links** at `/auth/action`: Firebase password-reset, email-verification and email-recovery links land here.
- **Admin** at `/admin`: only the owner's Google account gets in, and the server checks every request. It has users (disable, enable, delete), usage stats, push messages to every phone, the in-app announcement banner, the minimum app version and releases.
- **App endpoints**: `GET /api/latest` (version and announcement check) and `POST /api/devices` (push token registration).

```bash
cd web
npm install
npm run dev          # http://localhost:3000
npm run typecheck && npm run lint && npm test && npm run build
```

Server settings are listed in `web/.env.example`. The admin area needs `FIREBASE_SERVICE_ACCOUNT_B64`, the base64 of a Firebase service-account key, set in Vercel and never committed.

## 🧪 Testing & CI

```bash
npm test            # Jest (jest-expo + React Native Testing Library)
npm run typecheck   # tsc --noEmit
npm run lint        # expo lint
npm run test:ci     # what CI runs, with coverage
```

Store and migration tests run real SQL against an in-memory SQLite (`test/fakeSqlite.ts`, backed by sql.js), so they exercise the same queries the app runs on device.

GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, lint and tests on every pull request and on `main`.

## 📂 Project Structure

The project follows a standard React Native (Expo) structure:

```
.
├── src/
│   ├── app/            # Main application screens and routing (using Expo Router)
│   ├── api/            # SQLite schema + migrations and data access (wallets, IOUs, mukando, prices...)
│   ├── components/     # UI primitives (components/ui) and feature components
│   ├── constants/      # Payment methods and other constants
│   ├── features/       # Pure logic: budgets, insights, quick add, backup, split, wrapped...
│   ├── store/          # Zustand stores and derived-data sync
│   ├── theme/          # Palette, tokens and ThemeProvider
│   └── widgets/        # Android home-screen widgets
├── test/               # Jest setup, in-memory SQLite and render helpers
├── README.md           # You are here!
└── package.json        # Project dependencies and scripts
```


