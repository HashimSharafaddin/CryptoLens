# AML-Crypto Backend (NestJS 11)

Welcome to the **AML-Crypto** backend. This is a high-availability **NestJS 11** server configured as an API Gateway for the AML Graph AI system. It manages user state, forensic data, and acts as a secure bridge to the Python-based GNN inference engine.

---

## 🚀 Architecture & Core Concepts

Constructed with a **Modular Pattern**, each directory below represents a self-contained feature, ensuring the codebase scales cleanly as the platform grows.

### 📁 In-Depth Directory Structure

#### `main.ts` (The Entry Point)
- Bootstraps the application, configures **CORS** (typically allowing port 4200), and sets the global API prefix to `/api` (or a base URL).

#### `src/analyses/` (The Forensic Brain)
- **`analyses.controller.ts`**: The interface. Exposes REST endpoints for Single TXID Scan (`POST /scan`), Batch CSV Upload (`POST /upload`), and Analysis History (`GET /history`).
- **`analyses.service.ts`**: The core logic hub. It prepares metadata, coordinates with the AI proxy, and performs **Duplicate Prevention** (ensures each analyst has only the latest result for the same TXID) before saving to the DB.
- **`dto/`**: Data Transfer Objects (e.g., `ScanTxidDto`, `AnalysisResultDto`) that strictly define the incoming/outgoing JSON structure, protecting the system from malformed data.
- **`entities/`**: TypeORM models for the SQL layer:
  - `analysis-session.entity.ts`: Represents a "Scan Attempt" (e.g., Single vs Batch).
  - `analysis-result.entity.ts`: Represents a "Verdict" (Risk Score, Licit/Illicit status, AI Breakdown) linked to a session.

#### `src/aml-ai/` (The GNN Proxy)
- **`aml-ai.service.ts`**: The dedicated HTTP client. It sends highly optimized requests to the Python `aml-ai-service` (port 8000). It handles the heavy raw data mapping from the AI's internal format to our analyst-friendly UI format.

#### `src/users/` (Accounts & KPI Engine)
- **`users.controller.ts`**: Exposes the `GET /dashboard/stats` endpoint.
- **`users.service.ts`**: Computes life-critical metrics for the analyst:
  - **Pending Alerts**: Count of "Illicit" findings needing human review.
  - **Daily Scans**: Calculates the split between "Single" and "Batch" scans since midnight.
  - **System Confidence**: The mathematically weighted average of the GNN's certainty scores.

#### `src/auth/` (The Security Guard)
- Processes secure logins and registers new analysts.
- Uses **Passport.js** and **JWT Strategy**. All "Protected" routes require a valid `Bearer Token` issued at login.
- Password security is handled via **bcrypt** hashing (10 salt rounds).

#### `src/watchlists/` (The Reference Library)
- Manages whitelisted and blacklisted addresses/TXIDs. These are used as "Ground Truth" to override or augment AI predictions.

---

## 🔄 The Data Flow Engine

1.  **Incoming Request**: A request hits a NestJS Controller (e.g., `AnalysesController@scan`).
2.  **DTO Validation**: NestJS automatically validates the payload against the corresponding DTO class.
3.  **Inference Proxy**: `AnalysesService` calls `AmlAiService`, which forwards the request to the Python GNN model on a private network link.
4.  **Forensic Mapping**: The raw output from the AI (probabilities across 4+ models) is normalized into a standard forensic report.
5.  **History Persistence**: The service checks if this analyst already investigated this TXID. If so, the old record is safely updated/cleared to prevent duplicates.
6.  **SQL Commit**: The `TypeORM` repository saves the result to the database (MySQL or PostgreSQL depending on environment config).
7.  **Final JSON**: The controller returns the clean forensic report back to the Angular app.

---

## 🛠️ Security & Compliance

- **JWT Auth**: Every sensitive endpoint is guarded by an `AuthGuard('jwt')`.
- **RBAC Ready**: The user system is designed to support Role-Based Access Control (e.g., Admin vs Analyst).
- **Data Integrity**: Uses TypeORM's `In` and `QueryBuilder` operators to prevent SQL Injection.

---

## ⚙️ Developer Quick Start

1.  **Prerequisites**: Node.js 20+ and a running SQL database (MySQL or PostgreSQL).
2.  **Dependencies**: Run `npm install`.
3.  **Development**: Run `npm run start:dev` (Server restarts automatically on code changes).
4.  **Testing**: Run `npm run test` or `npm run test:e2e` for full integration testing.
5.  **Build**: Run `npm run build` to compile the app into the `dist/` folder.
