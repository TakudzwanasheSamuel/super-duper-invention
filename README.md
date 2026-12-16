# myBudget - Personal Finance & Budget Tracker

myBudget is a comprehensive personal finance application designed to help you manage your money effectively. Track your spending, manage subscriptions, set savings goals, and gain insights into your financial habits with a clean, intuitive interface.

## ✨ Features

*   **Dashboard:** Get a quick overview of your finances, including your current budget, recent transactions, and savings progress.
*   **Budget Tracking:** Set monthly budgets and track your spending by category.
*   **Transaction Logging:** Easily add, edit, and categorize your daily expenses.
*   **Subscription Management:** Keep track of your recurring subscriptions and get reminders for upcoming payments.
*   **Savings Goals:** Create and monitor your savings goals to stay motivated.
*   **Grocery List:** A dedicated module to manage your grocery shopping list.
*   **Financial Insights:** Visualize your spending patterns with insightful charts and graphs, including:
    *   Monthly Spending Trends
    *   Category Breakdowns
    *   Daily Spending Heatmaps
*   **Dual Themes:** Choose between two modes:
    *   **Hachi Mode:** A personalized, branded theme.
    *   **Standard Mode:** A clean, light-themed alternative.
*   **Security:** Secure your app with PIN lock and biometric authentication.
*   **Home Screen Widgets:** Access key features like "Quick Add" directly from your home screen.

## 🛠️ Tech Stack

*   **Framework:** [React Native](https://reactnative.dev/) with [Expo](https://expo.dev/)
*   **State Management:** [Zustand](https://github.com/pmndrs/zustand)
*   **Database:** [SQLite](https://www.sqlite.org/index.html) via `expo-sqlite` for local data persistence.
*   **Navigation:** [Expo Router](https://docs.expo.dev/router/introduction/) (file-based routing).
*   **Styling:** StyleSheet with a custom Dark Luxury Utility theme.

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

*   **Subscription reminders** — `expo-notifications` is gated behind a runtime
    check; in Expo Go scheduling is silently skipped.
*   **Home-screen widgets** — `react-native-android-widget` requires a native
    build.

Create a dev build with:

```bash
npx expo prebuild
npx expo run:android
```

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
│   ├── api/            # Database connection and schemas
│   ├── assets/         # Images, fonts, and other static assets
│   ├── components/     # Reusable UI components
│   ├── constants/      # Theme colors and other constant values
│   ├── hooks/          # Custom React hooks
│   ├── store/          # Zustand stores for global state management
│   └── ...
├── README.md           # You are here!
└── package.json        # Project dependencies and scripts
```


