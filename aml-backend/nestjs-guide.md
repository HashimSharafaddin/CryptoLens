# aml-backend: NestJS Backend Guide

The central orchestration layer for the AML system, providing secure APIs and data persistence.

## Architecture Overview
Built with **NestJS 11** and **TypeORM**. It is designed as a **Modular Monolith** where different business domains (Auth, Users, Analyses, AI Proxy) are logically separated into modules.

## Core Functions
- **Identity Management**: JWT-based authentication using Passport.js.
- **Transaction Orchestration**: Receives TXIDs from the frontend, proxies them to the Python AI service, and saves the resulting risk scores to the database.
- **Data Persistence**: Manages the lifecycle of user profiles, analysis sessions, results, and watchlists in **PostgreSQL**.
- **Batch Processing**: Handles multi-part file uploads (CSV), buffering them to the AI service for bulk classification.
- **Audit Engine**: Hook-based logging of system events for traceability.

## Workflow
1. **Request Entry**: Validates JWT via `JwtAuthGuard`.
2. **Business Logic**: Controllers call Services (e.g., `AnalysesService`) to handle the request.
3. **Integration**: If an analysis is requested, `AmlAiService` makes a service-to-service HTTP call to `aml-ai-service`.
4. **Persistence**: Resulting data is saved via TypeORM entities.

## Configuration
Environment variables (`.env` or Docker env):
- `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`: Database connection.
- `JWT_SECRET`: Secret for signing tokens.
- `AI_SERVICE_URL`: URL of the FastAPI Python service (e.g., `http://ai-service:8000`).
- `DB_SYNCHRONIZE`: Set to `true` in dev for auto-schema generation (auto-sync).

## Communication Pattern (Microservices)
The backend is the **Hub** of the system.
- **Downstream**: **`aml-project` (Angular)**. Exposes REST API.
- **Upstream**: 
  - **`aml-ai-service` (Python)**: Communicates via HTTP (Fetch API). Forwards single and bulk analysis requests.
  - **PostgreSQL**: Standard SQL connection for persistent storage.

## Developer & Co-worker Notes
- **Modular Structure**: To add a new feature, create a new module, controller, and service in `src/`.
- **Error Handling**: Use the built-in `HttpException` hierarchy. When the AI service fails, the backend translates its errors into friendly 5xx/4xx codes for the frontend.
- **TypeORM**: We use the Data Mapper pattern via Repository injection. Avoid using `Raw` queries if possible; prefer the QueryBuilder.
- **Migrations**: While `synchronize: true` is enabled for local dev, production deployments should use TypeORM migrations.
