# AML-Crypto Backend Documentation

Welcome to the comprehensive documentation for the **AML-Crypto Backend**. This repository powers the core business logic, database interactions, and integrations for the Anti-Money Laundering (AML) platform. It is built using **NestJS 11** and operates as a central microservice (API Gateway) within our Dockerized ecosystem.

This guide is designed to help developers—even those new to NestJS and Microservices—understand exactly how the project works, from incoming requests to AI processing and database storage.

---

## 1. How NestJS Works (A Primer)

If you are new to NestJS, it is a progressive Node.js framework for building efficient, reliable, and scalable server-side applications. It heavily relies on **TypeScript** and embraces **Object-Oriented Programming (OOP)**. 

The architecture is heavily inspired by Angular, relying on three main concepts:
- **Modules (`@Module`)**: The building blocks of a NestJS app. They group related code (like users, auth, analyses) together. Every app has a root `AppModule`.
- **Controllers (`@Controller`)**: Responsible for handling incoming HTTP requests (GET, POST, PUT, DELETE) and returning responses to the client (like an Angular frontend).
- **Providers / Services (`@Injectable`)**: Where the actual business logic lives. Controllers delegate complex tasks, database queries, and external API calls to these services via **Dependency Injection**.

---

## 2. Project Structure & Functions

The project is organized in a modular, feature-first structure located in the `src/` directory:

```text
src/
├── main.ts                   # Application entry point
├── app.module.ts             # Root module configuring DB & sub-modules
├── app.controller.ts         # Base controller
├── app.service.ts            # Base service
├── aml-ai/                   # Communicates with the Python AI microservice
├── analyses/                 # Handles TXID/Batch scanning and forensic data
├── auth/                     # JWT Authentication & Login logic
├── common/                   # Shared resources (Exception filters, Guards)
├── users/                    # User accounts & Analyst KPI dashboard logic
└── watchlists/               # Manages Whitelisted/Blacklisted entities
```

Each folder represents an independent module containing its own controller, service, module definition, DTOs, and TypeORM entities.

---

## 3. Necessary Functional Files and Code

- **`src/main.ts`**: The entry point. It bootstraps the Nest application, enables CORS (so Angular can communicate with it), applies global validation pipes (for strict payload checking), and attaches a global Exception Filter to format errors cleanly. It starts the server on port 3000.
- **`src/app.module.ts`**: The orchestrator. It imports all feature modules (`AuthModule`, `AnalysesModule`, etc.), sets up rate-limiting (`ThrottlerModule`), and establishes the PostgreSQL connection via `TypeOrmModule.forRoot()` using environment variables.
- **`src/common/filters/http-exception.filter.ts`**: Captures all unhandled exceptions and standardizes the error response sent to the frontend.

---

## 4. Used Dependencies

The backend utilizes powerful libraries listed in `package.json`:
- **Core Framework**: `@nestjs/core`, `@nestjs/common`
- **Database (ORM)**: `typeorm`, `@nestjs/typeorm`, `pg` (PostgreSQL driver)
- **Security & Auth**: `passport`, `passport-jwt`, `bcrypt`, `@nestjs/jwt` (for secure user authentication)
- **Validation**: `class-validator`, `class-transformer` (to ensure incoming request payloads are exactly what we expect)
- **Rate Limiting**: `@nestjs/throttler` (protects endpoints from brute-force/spam requests)

---

## 5. Models, Endpoints, Validation, Exception & Error Handling

### Models (TypeORM Entities)
We use TypeORM to map TypeScript classes to PostgreSQL tables. For example:
- **`AnalysisSession`**: Represents an analyst's request to scan data (single or batch).
- **`AnalysisResult`**: Holds the AI's verdict, risk scores, and illicit probability.
- **`User`**: Represents an analyst with secure, hashed passwords.
- **`Watchlist`**: A reference list of known good/bad addresses.

### Endpoints
Exposed by Controllers, key endpoints include:
- `POST /auth/login` - Authenticates and returns a JWT.
- `POST /analyses/scan` - Scans a single Transaction ID.
- `GET /analyses/history` - Fetches previous scans.
- `GET /users/dashboard/stats` - Pulls KPI metrics for the UI.

### Validation
We use **DTOs (Data Transfer Objects)**. By adding decorators like `@IsString()`, `@IsNotEmpty()` on our DTO properties, NestJS automatically intercepts bad requests. If a frontend sends a number instead of a string, `main.ts`'s `ValidationPipe` instantly blocks it and returns a `400 Bad Request`.

### Exception & Error Handling
Instead of using `try-catch` everywhere, we throw built-in exceptions like `new NotFoundException()`. Our custom `AllExceptionsFilter` catches this at the global level and formats the JSON response gracefully to avoid leaking stack traces to the client.

---

## 6. How the Project Communicates

### With Angular (Frontend)
- The backend exposes RESTful HTTP APIs over port `3000`.
- It has **CORS** enabled so Angular (running on `localhost:4200` or a remote URL) can securely fetch data.
- Communication is secured via HTTP `Authorization: Bearer <Token>` headers.

### With Python (AI Microservice)
- The backend acts as a proxy via the `AmlAiModule`.
- Using an internal HTTP client or native `fetch`/`axios`, it sends raw TXID data to the Python FastAPI microservice (reachable via the `AI_SERVICE_URL` env variable, typically `http://ai-service:8000`).

### With PostgreSQL DB
- Uses **TypeORM** over port `5432`.
- `app.module.ts` configures the connection asynchronously using credentials from environment variables (`DB_HOST`, `DB_USERNAME`, etc.). TypeORM handles creating tables (`synchronize`) and executing queries.

---

## 7. Request and Response Flow

1. **Request**: Angular sends an HTTP POST request to `/analyses/scan`.
2. **Middleware/Guards**: NestJS checks the Throttler (rate limits) and the JWT Auth Guard (is the user logged in?).
3. **Validation**: The payload is validated against `ScanDto`.
4. **Controller Routing**: `AnalysesController` receives the clean data and calls `AnalysesService.scanTxid()`.
5. **Business Logic**: `AnalysesService` calls the Python AI service, formats the AI's probability scores, and maps it to an entity.
6. **Database Save**: `AnalysesService` uses a TypeORM Repository to save the `AnalysisResult` into PostgreSQL.
7. **Response**: The Controller returns a sanitized JSON object back to Angular.

---

## 8. What Data is Saved in the DB?

The PostgreSQL database persists:
- **Analyst Details**: Usernames, hashed passwords, roles.
- **Watchlists**: Known safe/malicious blockchain addresses.
- **Forensic History**: Every scan attempt is saved as an `AnalysisSession`. The detailed AI response, including the mathematical risk score, node embeddings, and final Licit/Illicit verdict, is saved in `AnalysisResult`. This guarantees we have a forensic audit trail of all AI decisions.

---

## 9. Dockerfile Breakdown

The backend uses a **Multi-Stage Dockerfile** to ensure the final image is lightweight and secure.

```dockerfile
# Stage 1: Build Environment
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
# Installs ALL dependencies (including dev tools needed for building)
RUN npm install --include=dev --legacy-peer-deps
COPY . .
# Compiles the TypeScript NestJS code into plain JavaScript in the /dist folder
RUN ./node_modules/.bin/nest build
# Removes all Dev Dependencies to save massive amount of space
RUN npm prune --omit=dev --legacy-peer-deps

# Stage 2: Production Environment
FROM node:20-alpine AS production
WORKDIR /app
ENV NODE_ENV=production
# Copies only the essential files from the build stage
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# Exposes the API port
EXPOSE 3000
# Starts the compiled application
CMD ["node", "dist/main.js"]
```

---

## 10. Dealing with Microservices

In a Microservice architecture, an application is split into smaller, independent pieces. 
Our NestJS backend is the **API Gateway / Core Service**. 
- It handles user authentication and database persistence.
- It delegates heavy, CPU-intensive Graph Neural Network (GNN) calculations to a separate **Python AI Microservice**.
This separation of concerns means if the AI service crashes or takes a long time processing a huge graph, the NestJS backend remains responsive for user logins and fetching historical data.

---

## 11. How the Project is Mentioned in docker-compose.yml

Docker Compose links the Microservices together. In the parent directory's `docker-compose.yml`, the NestJS app is defined as `backend`:

```yaml
  backend:
    build:
      context: ./aml-backend      # Points Docker to this specific folder
      dockerfile: Dockerfile
    container_name: aml-backend
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy # Waits for PostgreSQL to be ready
      ai-service:
        condition: service_healthy # Waits for Python AI to be ready
    environment:                  # Injects config variables
      DB_HOST: db                 # Uses Docker's internal DNS to find the DB
      DB_PORT: "5432"
      DB_NAME: aml_db
      AI_SERVICE_URL: http://ai-service:8000 # URL to reach the Python microservice
    ports:
      - "3000:3000"               # Maps host port 3000 to container port 3000
    networks:
      - aml-net                   # Puts it on the same secure virtual network as the DB and AI
```

Because it sits on `aml-net`, the backend can talk to `db` and `ai-service` using just their container names as hostnames, abstracting away IP addresses entirely.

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
