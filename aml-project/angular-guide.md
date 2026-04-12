# aml-project: Angular Frontend Guide

Modern Angular 21 SPA for the Bitcoin Transaction Screening platform.

## Architecture Overview
The frontend is a **Single Page Application (SPA)** built with **Angular 21**, **Angular Material**, and **Tailwind CSS**. It follows a modular structure using **standalone components** (no modules) as per modern Angular best practices.

## Core Functions
- **Authentication**: User registration, login, and secure session management using JWT.
- **Transaction Scanning**: A real-time interface to input Bitcoin TXIDs and get risk scores (GNN classification).
- **Batch Analysis**: Drag-and-drop file upload (CSV/Text) for processing up to 500 transactions at once.
- **Analysis History**: A paginated dashboard to view previous scan results, historical risk trends, and detailed classification data.
- **Watchlists**: A management interface for flag-listed addresses or entities.
- **Audit Logs**: Visibility into system activity and user actions for compliance.
- **Internationalization (i18n)**: Full support for English and Arabic via `@ngx-translate`.

## Workflow
1. **Bootstrap**: Loads `app.config.ts` and injects the `API_BASE_URL`.
2. **Auth Flow**: User logs in -> Receives JWT -> `AuthService` stores token in `localStorage`.
3. **Data Fetching**: Every outgoing HTTP request passes through `jwtInterceptor`, which attaches the `Authorization: Bearer <token>` header.
4. **State Management**: Uses basic services for shared state (e.g., `AuthService` for user state).

## Configuration
- **API URL**: Set in `src/app/app.config.ts` via the `API_BASE_URL` InjectionToken.
  - Default: `http://localhost:3000`
- **Build**: Uses Angular CLI. Production builds are optimized and served via Apache in the Docker setup.

## Communication Pattern (Microservices)
The frontend acts as the **client-side orchestrator**. It does **not** communicate with the Database or the Python AI service directly.
- **Downstream**: None.
- **Upstream**: **`aml-backend` (NestJS)**. 
  - All feature-driven data (analyses, history, users) is fetched from the NestJS REST API.
  - Authentication tokens are issued by the backend and valid for all subsequent requests.

## Developer & Co-worker Notes
- **Styling**: Uses Tailwind CSS for utility classes and Angular Material for heavy UI components (tables, dialogs).
- **i18n**: Translation files are located in `public/i18n/`. When adding new UI text, update both `en.json` and `ar.json`.
- **Interceptors**: Do not manually add JWT headers; the `jwtInterceptor` handles this globally for all `HttpClient` calls.
- **SSR**: The project includes Angular SSR (Server Side Rendering) configuration for better SEO and initial load performance.
