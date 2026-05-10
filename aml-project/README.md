# 🎨 AML-Crypto Frontend Application (Angular 21)

Welcome to the **AML-Crypto** platform's frontend. This is a high-performance, single-page application (SPA) built with **Angular 21** and **Tailwind CSS**. It is designed specifically for financial compliance analysts to perform deep-dive forensics into Bitcoin transaction histories using Graph Neural Networks (GNN).

This guide is designed to help developers understand exactly how the frontend operates, integrates with APIs, and is containerized.

---

## 🏗️ UI Architecture & Core Concepts

This application utilizes **Standalone Components**—the modern standard in Angular—eliminating the need for complex internal modules (`@NgModule`). This makes the codebase lighter, highly performant, and strictly separates presentation from business logic.

```mermaid
sequenceDiagram
    participant Analyst
    participant ScannerComponent
    participant DashboardApiService
    participant BackendGateway
    
    Analyst->>ScannerComponent: Enters TXID & Clicks Scan
    ScannerComponent->>DashboardApiService: scanTxid(txid)
    DashboardApiService->>BackendGateway: POST /api/analyses/scan
    BackendGateway-->>DashboardApiService: 200 OK (Risk Score, Verdict)
    DashboardApiService-->>ScannerComponent: Observable/Signal resolves
    ScannerComponent->>Analyst: UI dynamically updates (Green/Red Badges)
```

### 1. Modern Paradigms
- **Reactive Programming**: We handle all asynchronous events (API calls, button clicks) using **RxJS Observables** and **Angular Signals**. Signals allow reactive, instant DOM updates without a page reload.
- **Utility-First Styling**: **Tailwind CSS 4** allows rapid prototyping for a "Glassmorphism" aesthetic directly within HTML templates, eliminating bloated `.scss` files.
- **Animations & Localization**: We use `@angular/animations` for staggered KPI card entries. We use `ngx-translate` for zero-refresh localization, with dynamic **RTL (Right-To-Left) Support** that flips layouts automatically for Arabic via logical Tailwind classes (`text-start`).

---

## 📁 Deep Dive: Project Structure

```text
aml-project/
├── src/
│   ├── app/
│   │   ├── core/             # Essential Singleton Services & Security
│   │   ├── pages/            # Routable Views
│   │   └── shared/           # Reusable UI Tools & Pipes
│   ├── assets/               # Images and public resources
│   └── main.ts               # Bootstraps the application globally
├── public/i18n/              # Knowledge Base (en.json, ar.json)
├── angular.json              # Angular CLI config (Build settings, Tailwind integration)
└── angular-frontend/
    └── Dockerfile            # Apache HTTPD production container configuration
```

### The Core (`src/app/core/`)
- **`auth/`**: Contains `auth.service.ts` for login, `jwt.interceptor.ts` for injecting the `Bearer <Token>`, and `auth.guard.ts` for protecting secure routes.
- **`dashboard/`**: Contains `dashboard-api.service.ts` (the primary hub for fetching stats and GNN scans) and `dashboard-api.models.ts` (strict TypeScript interfaces ensuring type-safety).

### The Views (`src/app/pages/`)
- **`welcome/`**: Landing page showcasing the "Why Graph AI?" value proposition.
- **`user-dashboard/`**: The analyst workspace containing `overview/` (KPI cards), `scan/` (Single Investigation), `upload/` (Batch CSV triage), and `history/`.

### Reusable Tools (`src/app/shared/`)
- **`network-graph/`**: Uses **D3.js** embedded in Angular to render directed transaction graphs as interactive node-link diagrams.
- **`pipes/`**: Translates technical GNN feature names into human-readable labels (`featureName.pipe.ts`).

---

## 🔄 The Data Flow Engine & API Integration

The frontend is completely isolated from the AI and Database. It communicates strictly via REST API to the **NestJS Backend Gateway** (port 3000).

1. **Request Origination**: The user clicks scan, triggering a method in `DashboardApiService`. 
2. **Authentication Middleware**: The `JwtInterceptor` intercepts the outgoing request and securely injects the `Authorization: Bearer <token>` from `localStorage`.
3. **Response Handling**: The NestJS backend returns a JSON payload. If the token expired, the `ErrorInterceptor` catches the `401 Unauthorized` and redirects to login.
4. **Reactive Update**: The component stores the clean payload in an **Angular Signal** (or subscribes via RxJS).
5. **DOM Sync (Change Detection)**: Because Signals/Observables are reactive, Angular instantly notices the variable change. It evaluates DOM directives like `*ngIf`, painting the risk gauge and D3 charts dynamically on the screen.

---

## 📦 Docker & Microservices Integration

The frontend operates purely as the presentation layer in our microservices architecture. It is containerized to serve static HTML via an Apache Web Server.

### Apache HTTPD Dockerfile
- **Stage 1 (Build)**: Uses a lightweight Node image to run `ng build --configuration=production`, generating minified HTML/JS/CSS files in the `/dist` folder.
- **Stage 2 (Serve)**: Uses `httpd:2.4-alpine`. It copies the `/dist` files into Apache's `htdocs`.
- **Routing Fix**: The Dockerfile automatically modifies `httpd.conf` to enable URL Rewriting. This ensures that if a user refreshes the page on `http://localhost:4200/dashboard`, Apache doesn't throw a 404 error but routes the request back to `index.html` for Angular's router to handle.

### Docker Compose
In the root `docker-compose.yml`, the frontend depends on the backend to start first:
```yaml
  frontend:
    build:
      context: .
      dockerfile: aml-project/angular-frontend/Dockerfile
    depends_on:
      backend:
        condition: service_started
    ports:
      - "4200:80"
```
By mapping port 4200 to Apache's internal port 80, the frontend is accessible to analysts while remaining perfectly segregated from the backend code.

---

## 🛠️ Developer Quick Start

1. **Verify Node.js**: Ensure you are on Node 18+ or 20+, and have the Angular CLI installed (`npm i -g @angular/cli`).
2. **Dependencies**: Run `npm install` inside the `aml-project` directory.
3. **Development**: Run `npm run start` or `ng serve`. The dev server will hot-reload on `http://localhost:4200`.
4. **Testing**: Run `npm run test` to execute Vitest/Jasmine tests.
5. **Production Build**: Run `npm run build` to generate the optimized `dist/` folder.
