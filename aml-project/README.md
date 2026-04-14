# AML-Crypto Frontend (Angular 21)

Welcome to the **AML-Crypto** platform's frontend. This is a high-performance, single-page application (SPA) built with **Angular 21**. It is designed specifically for financial compliance analysts to perform deep-dive forensics into Bitcoin transaction histories using Graph Neural Networks (GNN).

---

## 🚀 Architecture & Core Concepts

This application utilizes **Standalone Components**—the modern standard in Angular—eliminating the need for complex internal modules. This makes the project highly performant and easier to navigate for developers new to the ecosystem.

### 📁 In-Depth Directory Structure

#### `src/app/core/` (The Application Heart)
- **`auth/`**: 
  - `auth.service.ts`: Manages user login, registration, and session persistence in `localStorage`.
  - `jwt.interceptor.ts`: Automatically attaches the `Bearer <Token>` header to every outgoing HTTP request, ensuring secure communication with the backend.
  - `auth.guard.ts`: Protects the `/user/dashboard` routes, redirecting unauthenticated users to the login page.
- **`dashboard/`**:
  - `dashboard-api.service.ts`: The primary hub for all data fetching. It communicates with the NestJS API for stats, history, and GNN scan results.
  - `dashboard-api.models.ts`: Defines the strict TypeScript **interfaces** (DTOs) for all backend responses, ensuring type-safety throughout the UI.
- **`api/`**: 
  - `api-url.token.ts`: Provides a global injection token for the backend URL (e.g., `http://localhost:3000`), making it easy to swap between local dev and production servers.

#### `src/app/pages/` (The View Layers)
- **`welcome/`**: The public-facing landing page. It showcases the "Why Graph AI?" value proposition with rich metrics and a simulation teaser.
- **`auth/`**: Contains the Login and Register pages.
- **`user-dashboard/`**: The internal analyst workspace.
  - `overview/`: Features the main "Analytics Dashboard" with trend charts, KPI cards (Pending Alerts, Scans Today), and a Recent Scans feed.
  - `scan/`: The "Single Investigation" tool. Uses a reactive form to submit a Bitcoin TXID and renders the AI verdict.
  - `upload/`: The "Batch Investigation" tool. Allows analysts to drop CSV files for large-scale transaction triage.
  - `history/`: A full audit-ready registry of all past scans, supporting client-side search and pagination.

#### `src/app/shared/` (Reusable UI Tools)
- **`network-graph/`**: One of the most complex pieces of the app. It uses **D3.js** logic embedded in an Angular component to render directed transaction graphs as interactive node-link diagrams.
- **`pipes/`**: 
  - `featureName.pipe.ts`: Maps technical GNN feature names (like `MAX_OUT_BTC`) into human-readable labels in the analyst's language.
  - `error-message.pipe.ts`: Translates backend HTTP error codes into friendly UI notifications.

#### `public/i18n/` (The Knowledge Base)
- Contains `en.json` (English) and `ar.json` (Arabic). This project uses **`ngx-translate`** to achieve zero-refresh localization.

---

## 🔄 The Data Flow Engine

1.  **Request Origination**: A component calls a method in the `DashboardApiService`. 
2.  **Authentication**: The `JwtInterceptor` intercepts the request and injects the `Authorisation` header from the browser's storage.
3.  **Response Handling**: The backend returns a JSON payload (e.g., a `TransactionResultDto`).
4.  **Reactive Update (Signals)**: The component stores this result in an **Angular Signal**. 
5.  **DOM Sync**: Because Signals are reactive, the HTML template instantly updates. If an illicit transaction is found, the `ScanToolComponent` immediately paints the risk gauge and risk breakdown chart without a page reload.

---

## 🎨 Professional Styling & Design

- **Tailwind CSS 4**: We use the latest utility-first CSS framework for a "Glassmorphism" aesthetic—sleek dark backgrounds, subtle borders, and translucent overlays.
- **Animations**: Defined in `overview-component.ts` and `dashboard-layout.ts`, we use `@angular/animations` for "Staggered Entry" where KPI cards slide into view one-by-one, creating a premium feel.
- **RTL Support**: The app dynamically swaps its entire layout. For Arabic, it sets `dir="rtl"`, flipping sidebars and aligning text automatically using logical Tailwind classes (`text-start` instead of `text-left`).

---

## 🛠️ Developer Quick Start

1.  **Verify Node.js**: Ensure you are on Node 18+ or 20+.
2.  **Dependencies**: Run `npm install`.
3.  **Development**: Run `npm run start` (Dev server on http://localhost:4200).
4.  **Production**: Run `npm run build` to generate the optimized `dist/` folder.
