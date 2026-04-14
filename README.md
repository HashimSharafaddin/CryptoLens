# AML Project — Bitcoin transaction screening

Monorepo for an **anti–money laundering (AML) style demo** around **Bitcoin transactions**: users sign in, run **single-TXID** or **batch file** scans, and view **history**, **watchlists**, and **audit logs**. Risk scoring is produced by a **Python graph-neural-network (GNN) ensemble**; **NestJS** exposes authenticated APIs and persistence; **Angular** provides the UI.

---

## What the system does

1. **Classifier (`aml-ai-service`)**  
   Loads a trained ensemble (GCN, GraphSAGE variants, Graph Transformer) and supporting scalers under `aml-ai-service/AML data/`. For each transaction ID it can:
   - Use **Elliptic dataset** rows when the TXID is in the known set (exact feature match).
   - Otherwise fetch **live Bitcoin data** (e.g. Blockstream / Mempool / Blockchair), derive a **subset** of features, and fill remaining dimensions from dataset statistics — scores are then **approximate** (the classifier documents this).

2. **API & data (`aml-backend`)**  
   JWT auth, CRUD for watchlists, analysis sessions/results in **PostgreSQL**, proxy endpoints to the AI service, and audit log reads.

3. **UI (`aml-project`)**  
   Angular app: welcome, register/login, dashboard (overview, scan, batch upload, history, profile, watchlists, audit logs). Calls the backend at a configurable base URL (default `http://localhost:3000`).

```mermaid
flowchart LR
  subgraph browser [Browser]
    UI[Angular SPA]
  end
  subgraph docker [Docker Compose optional]
    FE[Frontend httpd :4200]
    BE[NestJS :3000]
    PG[(PostgreSQL :5432)]
    AI[FastAPI + PyTorch :8000]
  end
  UI --> FE
  FE --> UI
  UI --> BE
  BE --> PG
  BE --> AI
  AI --> APIs[Public Bitcoin APIs]
```

---

## Repository layout

| Path | Stack | Role |
|------|--------|------|
| `aml-project/` | Angular 21, Tailwind, Angular Material, i18n (`@ngx-translate`) | SPA; JWT interceptor; dashboard workflows |
| `aml-backend/` | NestJS 11, TypeORM, PostgreSQL, Passport JWT | Auth, analyses persistence, AI proxy, watchlists, audit logs |
| `aml-ai-service/` | Python 3.9, FastAPI, PyTorch, PyTorch Geometric | `/health`, `/analyze-transaction`, `/analyze-transactions-file` |

Root **`docker-compose.yml`** wires **db → ai-service → backend → frontend** with health checks where needed.

---

## “Microservices” in this project — what is actually deployed

The repo is organized as **several independently runnable components** (each can have its own Docker image and lifecycle). That matches a **multi-service** or **SOA-style** layout, but it is **not** a large microservice mesh: the **API layer is one NestJS application** (a **modular monolith** — `AuthModule`, `AnalysesModule`, etc. inside a single Node process). The **ML stack** is isolated in Python because of PyTorch / PyG and model artifacts.

| Deployable unit | Type | Responsibility |
|-----------------|------|----------------|
| **PostgreSQL** (`db`) | Data store | Persistent users, sessions, analysis results, watchlists, audit logs |
| **aml-ai-service** | Separate process (FastAPI) | Load GNN models, classify TXIDs, call public Bitcoin APIs when needed |
| **aml-backend** | Single NestJS app | HTTP API, JWT auth, TypeORM → Postgres, **orchestrates** calls to the AI service |
| **aml-frontend** | Static SPA + Apache | Serves built Angular assets only; **does not** call the AI service directly |

There is **no** message broker (Kafka/RabbitMQ), **no** gRPC between services, and **no** internal service-discovery product — only **Docker Compose network DNS** (`db`, `ai-service`) and configured URLs.

### How each part talks to the others

```mermaid
flowchart TB
  subgraph client [User machine]
    B[Browser]
  end
  subgraph compose [Docker network aml-net]
    FE[frontend :80]
    BE[backend NestJS :3000]
    AI[ai-service FastAPI :8000]
    PG[(PostgreSQL :5432)]
  end
  EXT[Public Bitcoin APIs e.g. Blockstream]

  B -->|"HTTP GET static files, i18n JSON"| FE
  B -->|"HTTPS/HTTP JSON REST + Bearer JWT"| BE
  BE -->|"TCP SQL TypeORM pg driver"| PG
  BE -->|"HTTP client fetch()"| AI
  AI -->|"HTTPS outbound requests"| EXT
```

1. **Browser → Frontend (optional path)**  
   In Compose, the user opens the UI on **port 4200**. The browser loads HTML/JS/CSS (and `/i18n/*.json`) from the **frontend container**. The SPA does **not** embed secrets or call Python directly.

2. **Browser → Backend**  
   All product features use **`API_BASE_URL`** (default `http://localhost:3000`). The Angular **`HttpClient`** sends JSON to NestJS routes. After login, **`jwtInterceptor`** adds the header `Authorization: Bearer` plus the JWT for protected endpoints (`/analyses/*`, `/watchlists`, etc.).

3. **Backend → PostgreSQL**  
   NestJS **TypeORM** opens a **TCP** connection to Postgres using `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`. This is **not** HTTP; it is the standard **PostgreSQL wire protocol**.

4. **Backend → AI service (service-to-service HTTP)**  
   The class **`AmlAiService`** (`aml-backend/src/aml-ai/aml-ai.service.ts`) is the integration point. It reads **`AI_SERVICE_URL`** (Compose: `http://ai-service:8000`; local dev: often `http://127.0.0.1:8000`) and uses **`fetch()`**:
   - **`GET /health`** — health check (also exposed via Nest as **`GET /aml-ai/health`** for authenticated clients).
   - **`POST /analyze-transaction`** — JSON body `{ txid, threshold }` for a single transaction.
   - **`POST /analyze-transactions-file`** — **multipart/form-data** (`file` + `threshold`) for batch files.  
   Errors from Python are translated into Nest **`ServiceUnavailableException`** / **`BadGatewayException`** / **`HttpException`** so the UI gets consistent HTTP status codes.

5. **AI service → Internet**  
   For TXIDs not in the Elliptic subset, the classifier uses **outbound HTTP** to public Bitcoin APIs (see `bitcoin_txid_classifier.py`). Nothing else in the stack calls those APIs today.

6. **Startup order (Compose)**  
   **Postgres** must be healthy before **backend** starts. **AI service** must pass its **healthcheck** (models loaded) before **backend** starts, so Nest does not proxy to a cold classifier. **Frontend** starts after **backend** is at least started (`depends_on`); it does not wait for HTTP readiness of the API.

### Summary

| From | To | Mechanism | Purpose |
|------|-----|-----------|---------|
| Browser | Frontend | HTTP | Load SPA assets |
| Browser | Backend | HTTP + JSON + JWT | All business APIs |
| Backend | PostgreSQL | TCP (TypeORM/pg) | Persistence |
| Backend | AI service | HTTP (`fetch`, JSON + multipart) | Scoring / batch analysis |
| AI service | Public APIs | HTTP | Live blockchain data when applicable |

---

## Prerequisites

- **Node.js 20+** and npm (for backend and frontend local dev).
- **Python 3.9+** (for AI service local dev; Docker image pins 3.9).
- **PostgreSQL 15** (or use Compose).
- **Docker Desktop** (optional, for one-command stack).

### Model and data bundle (required for AI)

The directory **`aml-ai-service/AML data/`** contains the classifier code plus **`data/`** and **`model/`** artifacts (weights, scalers, etc.). It is **listed in `.gitignore`** — you must obtain it from the team or internal artifact store and place it next to `aml-ai-service/main.py` as:

```text
aml-ai-service/
  main.py
  requirements.txt
  AML data/
    bitcoin_txid_classifier.py
    data/
    model/
```

Without this folder, **`main.py` fails at import** and the Docker image build/runtime will not work.

---

## Environment variables

### Docker Compose (root)

Create a **`.env`** file in the repo root (optional) to override defaults:

| Variable | Default | Used by |
|----------|---------|---------|
| `DB_USERNAME` | `root` | Postgres init |
| `DB_PASSWORD` | `root` | Postgres + backend |
| `JWT_SECRET` | `change-me-in-production` | Backend JWT signing |

Backend service also receives: `DB_HOST=db`, `DB_PORT=5432`, `DB_NAME=aml_db`, `AI_SERVICE_URL=http://ai-service:8000`.

### Backend (`aml-backend`) — local

| Variable | Typical local value |
|----------|---------------------|
| `DB_HOST` | `localhost` |
| `DB_PORT` | `5432` |
| `DB_USERNAME` | matches your Postgres user |
| `DB_PASSWORD` | your password |
| `DB_NAME` | e.g. `aml_db` |
| `AI_SERVICE_URL` | `http://127.0.0.1:8000` |
| `JWT_SECRET` | strong secret in any shared environment |
| `DB_SYNCHRONIZE` | unset or not `false` → TypeORM **auto-syncs schema** from entities (dev-friendly; **avoid in production** without migrations) |

### Frontend — API base URL

The SPA injects **`API_BASE_URL`** in `aml-project/src/app/app.config.ts` (currently `http://localhost:3000`). For a different host or HTTPS deployment, change this (or refactor to use `environment` files / build-time replacement).

---

## Run everything with Docker Compose

From the **repository root**:

```bash
docker compose build
docker compose up
```

**Published ports**

| Service | Port | Notes |
|---------|------|--------|
| Frontend | **4200** | Static production build served by Apache (`4200` → container `80`) |
| Backend | **3000** | NestJS REST API |
| AI service | **8000** | FastAPI (Uvicorn) |
| PostgreSQL | **5432** | Bound to host; data in `./postgres_data` |

**Database:** On first start with an empty `./postgres_data`, the Postgres image creates database **`aml_db`**. The backend connects and TypeORM creates tables if `DB_SYNCHRONIZE` is not disabled.

**AI startup:** The AI container can take **several minutes** on first build (PyTorch / PyG). Compose waits on `ai-service` health before starting the backend.

### Frontend build notes (Windows / Docker)

- Compose uses a **production Angular build** inside Docker (not `ng serve`) to avoid **SIGBUS** issues from bind-mounting Windows `node_modules` into Linux.
- The repo-root **`.dockerignore`** excludes `aml-project/node_modules` and heavy paths so the image does not overwrite Linux `node_modules` with Windows binaries during `COPY`.

### Reset database data

Stop Compose, delete the **`postgres_data/`** directory, then `docker compose up` again. This wipes all Postgres data.

---

## Local development (without Docker)

### 1. PostgreSQL

Create a database (e.g. `aml_db`) and a user matching your env vars.

### 2. AI service

```bash
cd aml-ai-service
python -m venv venv
# Windows: venv\Scripts\activate
source venv/bin/activate   # Linux/macOS
pip install --upgrade pip
pip install torch==2.2.2 --index-url https://download.pytorch.org/whl/cpu
pip install pyg-lib torch-scatter torch-sparse torch-cluster torch-spline-conv \
  -f https://data.pyg.org/whl/torch-2.2.0+cpu.html
pip install torch-geometric
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

Verify: `GET http://127.0.0.1:8000/health`

### 3. Backend

```bash
cd aml-backend
npm install
# Set DB_* and AI_SERVICE_URL in .env or shell
npm run start:dev
```

API listens on **http://localhost:3000**.

### 4. Frontend

```bash
cd aml-project
npm install
npm start
```

Dev server defaults to **http://localhost:4200** (see Angular CLI output).

---

## Main API surface (NestJS)

Unless noted, routes expect header **`Authorization: Bearer <JWT>`** after login.

| Area | Method | Path | Purpose |
|------|--------|------|---------|
| Auth | POST | `/auth/register` | Register |
| Auth | POST | `/auth/login` | Login (returns JWT) |
| Auth | POST | `/auth/change-password` | Change password (JWT) |
| User | GET | `/user/dashboard/stats` | Dashboard stats (includes mock chart/history data today) |
| Analyses | POST | `/analyses/scan` | Single TXID → AI → save session/result |
| Analyses | POST | `/analyses/upload` | Batch file (max **10 MB**); forwards to AI (AI caps TXID count, e.g. **500**) |
| Analyses | GET | `/analyses/history` | Paginated history for current user |
| AML AI proxy | GET | `/aml-ai/health` | AI health via backend |
| AML AI proxy | POST | `/aml-ai/analyze-transaction` | Direct proxy to Python |
| AML AI proxy | POST | `/aml-ai/upload` | File proxy to Python |
| Watchlists | CRUD | `/watchlists` | List/create; `/watchlists/:id` get/patch/delete |
| Audit logs | GET | `/audit-logs`, `/audit-logs/:id` | List / get one |

Python service (for reference when calling AI directly):

- `GET /health`
- `POST /analyze-transaction` — JSON `{ "txid", "threshold": "std" | "adj" }`
- `POST /analyze-transactions-file` — multipart `file` + form `threshold`

---

## Troubleshooting

| Symptom | Likely cause |
|---------|----------------|
| AI container unhealthy or 503 from `/analyze-*` | `AML data` missing or corrupt; classifier failed to load — check AI logs |
| Backend cannot reach AI | Wrong `AI_SERVICE_URL` (use `http://ai-service:8000` in Compose, `http://127.0.0.1:8000` locally) |
| Frontend cannot reach API | CORS is enabled with `origin: true`; ensure **`API_BASE_URL`** matches where NestJS is reachable from the browser |
| `SIGBUS` during `ng build` / `ng serve` in Docker | Do not bind-mount host `node_modules` into Linux without an anonymous volume; use the provided **Compose frontend image** or repo-root **`.dockerignore`** |
| `DeprecationWarning` from `pg` about `client.query()` | Driver warning; does not stop the app — consider async query sequencing in a future refactor |
| Port 5432 already in use | Another Postgres on host — change Compose port mapping or stop the other instance |

---

## Advanced AML Decision Support (XAI & Logic)

The platform provides high-fidelity Explainable AI (XAI) and professional decision-support tools to assist AML analysts in tracing suspicious activities.

### 1. Classification Thresholds
The `aml-ai-service` implements two distinct threshold strategies derived from the GNN ensemble performance:

| Strategy | Threshold | Mathematical Basis | Use Case |
| :--- | :--- | :--- | :--- |
| **Standard** | **0.5527** | **F1-Optimized**: Calculated to balance Precision and Recall on the Elliptic validation set. | Standard monitoring and routine assessments. |
| **Density-Adjusted** | **0.3927** | **Cost-Sensitive**: A lower threshold that prioritizes **Recall (87%+)** over precision to catch low-density illicit activity. | Deep-dive investigations of complex layering patterns. |

### 2. Explainable AI (XAI) & i18n
To ensure regulatory transparency and analytical clarity, the platform features:
- **Feature Impact Chart**: Maps raw technical keys (e.g., `max_out_btc`) to professional financial terms in **Arabic and English** via a dedicated Angular pipe.
- **Attention-Weighted Graph**: Stroke widths on the network edges dynamically reflect the attention weights (transaction volume/significance) assigned by the Graph Transformer.
- **Pivot Navigation**: Enables analysts to double-click neighbor nodes to instantly trigger a chain-tracing scan for that specific transaction ID.
- **Bilingual Safety**: Strict bilingual (AR/EN) status warnings ensure compliance and accessibility for multi-national investigative teams.

---

## Security and production

- Replace **`JWT_SECRET`** and database passwords for any shared or production deployment.
- **`DB_SYNCHRONIZE: true`** (default when `DB_SYNCHRONIZE` is not `false`) is convenient for development; use **migrations** and turn synchronization off for production.
- The bundled Apache image serves a **static SPA**; hardening (TLS, headers, rate limits) is outside this demo scope.
- The classifier calls **third-party Bitcoin APIs**; respect their terms and rate limits.

---

## License

See individual packages (`aml-backend/package.json` lists **MIT** for that subproject). Other subprojects may differ; align with your organization’s policy.

---

## Contributing / handoff checklist for teammates

1. Clone repo; install Node 20+, Python 3.9+, Docker (optional).
2. Restore **`aml-ai-service/AML data/`** (not in git).
3. Run **Compose** or start **Postgres + AI + backend + Angular** locally as above.
4. Register a user via **`POST /auth/register`** or the UI, then log in and run a scan from **Dashboard → Scan** or **Upload**.

For questions about model assumptions and Elliptic vs live Bitcoin modes, read the docstring at the top of `aml-ai-service/AML data/bitcoin_txid_classifier.py`.
