# 🧠 AML-Crypto AI Service (Python & FastAPI)

Welcome to the definitive developer guide for the **AML-Crypto AI Service**. This specialized microservice operates as the **Intelligence Layer** of the platform. It handles the heavy lifting of Graph Neural Network (GNN) inference, classifying Bitcoin transactions as Licit or Illicit. 

This document explains everything from how FastAPI manages requests to how PyTorch processes blockchain graphs, designed for developers new to AI and Microservices.

---

## 1. How the Python Side Works & What It Does
This project is a standalone HTTP inference engine. 
Its sole responsibility is to receive Bitcoin Transaction IDs (TXIDs) from the NestJS backend, transform those transactions into mathematical graphs, and pass them through advanced Machine Learning models to calculate a risk score.

## 2. Project Structure & Functions
```text
aml-ai-service/
├── AML data/                 # Ignored by Git. Contains model weights and local dataset.
│   ├── model/                # .pth files for GCN, GraphSAGE, Graph Transformer
│   └── data/                 # The offline Elliptic dataset subset, scalers, and statistics
├── main.py                   # FastAPI application, routes, and core inference logic
├── test_api.py               # Test suite for validating endpoints locally
├── test_batch.csv            # Sample CSV for batch upload testing
├── requirements.txt          # Python dependencies
└── Dockerfile                # Containerization instructions
```
**Core Functions:**
- **GNN Classification**: Calculates risk scores based on graph features.
- **Data Hydration**: Fetches live blockchain data if it doesn't exist locally.
- **Ensemble Inference**: Combines results from multiple trained models.
- **Bulk Processing**: Efficiently parses uploaded CSV files.

---

## 3. How FastAPI Works
FastAPI is a modern, ultra-fast web framework for building APIs with Python, based on standard Python type hints.
- It uses **Pydantic** for automatic data validation.
- It is powered by an ASGI (Asynchronous Server Gateway Interface) server called **Uvicorn**. This means it can handle thousands of concurrent requests efficiently without blocking the main thread, which is critical during I/O-bound tasks like fetching data from external APIs.

---

## 4. Necessary Functional Files and Codes
- **`main.py`**: The heart of the service. It contains:
  - Startup events (`@app.on_event("startup")`) to load the heavy `.pth` model weights into memory just once.
  - The API endpoints (`/health`, `/analyze/single`, `/analyze/batch`).
  - The PyTorch tensor transformation and forward-pass logic.
- **`requirements.txt`**: Specifies the exact versions of the packages needed to run the app safely.

---

## 5. Used Dependencies
- **`fastapi` & `uvicorn`**: The web framework and async server.
- **`torch` & `torch-geometric`**: The core AI libraries for tensor mathematics and Graph Neural Networks.
- **`pandas`**: The premier data science library, used here to rapidly parse and filter uploaded CSV files.
- **`requests` / `httpx`**: Used for executing HTTP requests to external blockchain APIs.

---

## 6. The GNN Models Integration
The service does not rely on a single algorithm; it uses an **Ensemble** of Graph Neural Networks to maximize accuracy:
1. **GCN** (Graph Convolutional Networks)
2. **GraphSAGE**
3. **Graph Transformer**

These models are pre-trained. The weights are stored in `AML data/model/`. During startup, PyTorch loads these files into memory so inference can happen in milliseconds.

---

## 7. How it Gets Online TXID Data and Processes Them
- **Lookup Phase**: The service first checks if the queried TXID already exists in our local, pre-processed **Elliptic dataset** subset.
- **Fetching Phase**: If the transaction is unknown, the service queries external, public Bitcoin APIs (like Blockstream or Mempool.space) to gather its inputs, outputs, and fees.
- **Processing & Normalization**: It converts these raw blockchain metrics into a mathematical feature vector (a tensor). The tensor is then scaled using a pre-saved `StandardScaler` from the `AML data/` folder before being fed into the GNNs.

---

## 8. Types of Scans & Their Differences
1. **Single Scan (`/analyze/single`)**: An analyst submits one TXID. The service processes it immediately, performing live data hydration if needed, and returns a detailed breakdown.
2. **Batch Scan (`/analyze/batch`)**: An analyst uploads a `.csv` file. The service extracts the TXIDs and runs inference on them in a "batch" (up to 500 TXIDs at once) using PyTorch's vectorized operations, which is exponentially faster than processing them one by one.

---

## 9. Reading Transactions Data from CSV Files
When the `/analyze/batch` endpoint receives an `UploadFile` (Multipart HTTP request), FastAPI saves the file into memory. The service then uses `pandas.read_csv()` to parse the file, extracts the specific column containing the TXIDs, drops any empty or malformed rows, and generates a clean list of strings to be processed.

---

## 10. The Scanning Process and How Results are Returned
1. **Request Received**: `main.py` router accepts the TXID.
2. **Hydration**: Data is gathered (local or online).
3. **Inference Phase**: The normalized tensor is passed through the ensemble of GNNs.
4. **Scoring**: It computes a weighted probability of illicit activity. It supports "std" (F1-optimized) and "adj" (density-adjusted) scoring thresholds via request parameters.
5. **Response**: FastAPI automatically serializes the final Python dictionary into JSON and returns it to the caller.

---

## 11. Processing, Validation, Middleware, Exception & Error Handling
- **Validation**: Because of FastAPI's Pydantic models, if the NestJS backend sends an integer instead of a string for a TXID, FastAPI immediately blocks it with a `422 Unprocessable Entity` error.
- **Middleware/Concurrency**: Because handlers are defined as `async def`, the app frees up the CPU to process other analysts' requests while waiting for the Blockstream API to respond.
- **Exception Handling**: Custom `HTTPException` calls are heavily utilized. If an external API fails or a TXID is invalid, the service gracefully returns a `404 Not Found` or `502 Bad Gateway` JSON error instead of crashing the Python process.
- **Health Checks**: The `/health` endpoint acts as a critical middleware check. If the heavy model weights fail to load on startup, it marks the status as "degraded".

---

## 12. Integration with NestJS & Project Communication
This service perfectly demonstrates the Microservices philosophy: **Separation of Concerns**.
This Python service is strictly **Internal**.
- **Downstream (Receiving)**: It receives JSON or CSV HTTP requests exclusively from the `aml-backend` (NestJS). It has **no built-in Authentication**—it relies entirely on the NestJS API Gateway to authenticate users and protect the network.
- **Upstream (Sending)**: It sends outgoing HTTP GET requests to public blockchain APIs.

---

## 13. Dockerfile Breakdown

```dockerfile
# Uses a lightweight Python 3.10 image to keep the container small
FROM python:3.10-slim

# Prevents Python from writing .pyc files to disk, saving space
ENV PYTHONDONTWRITEBYTECODE=1
# Ensures console output is not buffered, making Docker logs appear instantly
ENV PYTHONUNBUFFERED=1

# Sets the working directory inside the container
WORKDIR /app

# Copies the requirements file first to leverage Docker layer caching
COPY requirements.txt .

# Installs the pip dependencies (PyTorch, FastAPI, etc.)
RUN pip install --no-cache-dir -r requirements.txt

# Copies the rest of the python source code (main.py, AML data, etc.)
COPY . .

# Exposes the port Uvicorn will run on
EXPOSE 8000

# Starts the FastAPI application via Uvicorn on 0.0.0.0 (all network interfaces)
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## 14. How Docker Builds the Python Project as a Sub-Project
Docker treats the `aml-ai-service` directory as its own isolated "build context". When the image is built, it only packages the Python files and the `AML data` folder. It completely ignores the Angular and NestJS code. This isolation ensures the Python container is perfectly decoupled.

---

## 15. How the Project Deals with Microservices
By isolating the CPU/GPU-heavy PyTorch inference into its own Python container:
1. The NestJS backend remains ultra-fast for standard web requests (login, DB queries).
2. The Python service can be scaled independently. If the platform needs to process millions of transactions during a spike, DevOps can spin up 10 instances of `aml-ai-service` without needing to duplicate the frontend or database.

---

## 16. How it is Mentioned in docker-compose.yml
In the root `docker-compose.yml`, the service is defined as `ai-service`:

```yaml
  ai-service:
    build:
      context: ./aml-ai-service     # Docker builds only from this folder
      dockerfile: Dockerfile
    container_name: aml-ai-service
    restart: unless-stopped
    ports:
      - "8000:8000"                 # Exposes port 8000 to the host network
    networks:
      - aml-net                     # Places it on the secure internal bridge network
    deploy:
      resources:
        limits:
          memory: 4g                # Limits memory to 4GB to prevent PyTorch from crashing the host
    healthcheck:
      # Pings the /health endpoint to ensure models loaded successfully before marking it 'healthy'
      test: [ "CMD-SHELL", "python -c \"import urllib.request, json; r=urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=5); d=json.loads(r.read()); exit(0 if d.get('status')=='ok' else 1)\"" ]
```

This configuration ensures the Python service is booted, its memory is capped (to prevent Out-Of-Memory errors from large graph tensors), and it is fully healthy before the NestJS backend is allowed to connect to it.
