# aml-ai-service: Python AI Service Guide

Specialized microservice for Bitcoin transaction classification using Graph Neural Networks (GNN).

## Architecture Overview
Built with **FastAPI**, **PyTorch**, and **PyTorch Geometric**. It encapsulates the ensemble of GNN models (GCN, GraphSAGE, Graph Transformer) into a high-performance inference engine.

## Core Functions
- **GNN Classification**: Calculates risk scores for Bitcoin transactions based on graph features.
- **Data Hydration**: For transactions not in the offline **Elliptic dataset**, it automatically fetches live data from public Bitcoin APIs (Blockstream, etc.) to build a feature vector.
- **Ensemble Inference**: Combines results from multiple trained models to produce a weighted probability of illicit activity.
- **Bulk Processing**: Efficiently parses uploaded CSV files and runs batched inference on up to 500 TXIDs.

## Workflow
1. **Startup**: Loads model weights, scalers, and dataset statistics from the `AML data/` directory into memory.
2. **Analysis Request**: Receives a TXID.
3. **Lookup Phase**: Checks if TXID exists in the local Elliptic subset.
4. **Fetching Phase**: If missing, queries external Bitcoin block explorers for input/output data.
5. **Inference Phase**: Normalizes features and runs the GNN ensemble.
6. **Response**: Returns a probability score and detailed model diagnostics.

## Configuration
- **Model Storage**: All model artifacts must be present in `aml-ai-service/AML data/`. This folder is excluded from Git due to size.
- **Host/Port**: Default is `0.0.0.0:8000`.
- **Thresholds**: Supports "std" (F1-optimized) and "adj" (density-adjusted) scoring thresholds via request parameters.

## Communication Pattern (Microservices)
This service is the **Intelligence Layer** and is strictly **Internal**.
- **Downstream**: **`aml-backend` (NestJS)**. Accepts JSON/Multipart HTTP requests.
- **Upstream**: **Public Bitcoin APIs**. Queries external APIs like Blockstream and Mempool for live blockchain data.
- **Security Note**: This service does not have built-in Auth; it relies on network isolation (Docker network) and the NestJS backend as its gateway.

## Developer & Co-worker Notes
- **Virtual Env**: Use `requirements.txt` to install dependencies. Be careful with PyTorch versions matching your CUDA/CPU environment.
- **Model Updates**: To update the classifier, replace the files inside `AML data/model/` and `AML data/data/`.
- **Health Checks**: Always monitor `/health`. A "degraded" status usually means the model artifacts are missing or failed to load.
- **Concurrency**: Running on Uvicorn with asynchronous FastAPI handlers to handle the I/O wait during external API calls.
