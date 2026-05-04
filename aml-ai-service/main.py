"""
FastAPI entrypoint for the Bitcoin AML classifier.
Run: uvicorn main:app --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import asyncio
import csv
import io
import logging
import sys
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

_ROOT = Path(__file__).resolve().parent
_AML_DATA = _ROOT / "AML data"
if not _AML_DATA.is_dir():
    raise RuntimeError(f'Expected "AML data" next to main.py, missing: {_AML_DATA}')
if str(_AML_DATA) not in sys.path:
    sys.path.insert(0, str(_AML_DATA))

from bitcoin_txid_classifier import AMLClassifier, HydrationError  # noqa: E402

_classifier: AMLClassifier | None = None
_graph_ready: bool = False


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _classifier, _graph_ready
    # Step 1: Load model weights (fast, ~seconds)
    try:
        _classifier = AMLClassifier()
    except Exception:
        logger.exception("AMLClassifier failed to load (check AML data/model artifacts)")
        _classifier = None
        yield
        return

    # Step 2: Pre-load Elliptic graph eagerly in a background thread.
    # This pays the cold-start cost (~1-3 min, 426 MB CSV -> ~2 GB tensors)
    # ONCE at boot rather than blocking the first user request and timing out.
    # Health endpoint stays 'degraded' until this completes, so Docker Compose
    # won't route traffic until the service is fully warm.
    import asyncio as _asyncio
    try:
        logger.info("Pre-loading Elliptic graph in background (this takes 1-3 min)...")
        graph_ok = await _asyncio.to_thread(_classifier._ensure_graph_loaded)
        _graph_ready = bool(graph_ok)
        if _graph_ready:
            logger.info("Elliptic graph pre-loaded successfully. Service fully ready.")
        else:
            logger.warning("Elliptic graph not available (data files missing?). Mode 1 disabled.")
    except Exception:
        logger.exception("Elliptic graph pre-load failed. Mode 1 will be unavailable.")
        _graph_ready = False

    yield


app = FastAPI(
    title="AML AI — Bitcoin transaction analyzer",
    version="1.0.0",
    lifespan=lifespan,
)


class AnalyzeTransactionRequest(BaseModel):
    txid: str = Field(..., min_length=1, description="Elliptic txId (digits) or 64-char Bitcoin hex txid")
    threshold: Literal["std", "adj"] = Field(
        default="std",
        description="std = F1-optimised threshold; adj = density-adjusted",
    )


@app.get("/health")
def health() -> dict[str, Any]:
    ready = _classifier is not None and _graph_ready
    return {
        "status": "ok" if ready else "degraded",
        "classifier_ready": _classifier is not None,
        "graph_ready": _graph_ready,
    }


@app.post("/analyze-transaction")
def analyze_transaction(body: AnalyzeTransactionRequest) -> dict[str, Any]:
    if _classifier is None:
        raise HTTPException(
            status_code=503,
            detail="Classifier not loaded. Ensure AML data/model contains weights and scalers.",
        )
    try:
        result = _classifier.classify(body.txid.strip(), threshold=body.threshold)
    except HydrationError as e:
        raise HTTPException(
            status_code=e.status_code,
            detail={
                "error_type": "LiveHydrationFailed",
                "message": e.message,
                "source": e.source,
                "action": "Ensure the TXID is correct and confirmed on the mainnet."
            }
        ) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except FileNotFoundError as e:
        raise HTTPException(status_code=503, detail=str(e)) from e

    risk = float(result["ensemble_probability"])
    payload: dict[str, Any] = {
        "risk_score": risk,
        "classification": result,
    }
    return jsonable_encoder(payload)


MAX_FILE_TXIDS = 500


def _extract_txids_from_text(text: str) -> list[str]:
    """Parse CSV or line-based file: txid column, or one txid per line, or single-column CSV."""
    txids: list[str] = []
    text = text.strip()
    if not text:
        return []

    # Try CSV (with header)
    try:
        sample = text[:4096]
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t")
    except csv.Error:
        dialect = csv.excel

    reader = csv.reader(io.StringIO(text), dialect)
    rows = list(reader)
    if not rows:
        return []

    header = [c.strip().lower() for c in rows[0]]
    start_row = 0
    txid_col = None
    for key in ("txid", "transaction", "transaction_id", "hash", "tx_hash", "tx"):
        if key in header:
            txid_col = header.index(key)
            start_row = 1
            break

    if txid_col is not None:
        for row in rows[start_row:]:
            if txid_col < len(row):
                raw = row[txid_col].strip().strip('"')
                if raw:
                    txids.append(raw)
    else:
        # No header: each non-empty cell or each line
        for row in rows:
            for cell in row:
                raw = cell.strip().strip('"')
                if raw and not raw.startswith("#"):
                    txids.append(raw)

    # Dedupe preserving order
    seen: set[str] = set()
    out: list[str] = []
    for t in txids:
        if t not in seen:
            seen.add(t)
            out.append(t)
    return out[:MAX_FILE_TXIDS]


@app.post("/analyze-transactions-file")
async def analyze_transactions_file(
    file: UploadFile = File(...),
    threshold: Literal["std", "adj"] = Form("std"),
) -> dict[str, Any]:
    """
    Upload a CSV or text file of transaction IDs (one column or txid header, or one id per line).
    Runs the classifier on each id (same rules as /analyze-transaction).
    """
    if _classifier is None:
        raise HTTPException(
            status_code=503,
            detail="Classifier not loaded. Ensure AML data/model contains weights and scalers.",
        )
    raw_bytes = await file.read()
    try:
        text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1", errors="replace")

    txids = _extract_txids_from_text(text)
    if not txids:
        raise HTTPException(
            status_code=400,
            detail="No transaction IDs found. Use a column named txid, or one TXID per line (64 hex or Elliptic id).",
        )

    # 1. Intelligent Routing: Separate into Known (Elliptic) and Unknown (Bitcoin API) batches
    known_txids, unknown_txids = _classifier.classify_batch(txids, threshold=threshold)

    # 2a. Known Elliptic TXIDs — ONE vectorized forward pass for the entire batch.
    #     Memory cost: O(graph_size), not O(graph_size × batch_size).
    known_results: list[dict] = []
    if known_txids:
        try:
            batch_dicts = await asyncio.to_thread(
                _classifier.classify_elliptic_batch, known_txids, threshold
            )
            for i, res in enumerate(batch_dicts):
                risk = float(res["ensemble_probability"])
                known_results.append({
                    "index": i,
                    "txid":  res.get("txid", known_txids[i]),
                    "risk_score":    risk,
                    "classification": res,
                    "error": None,
                })
        except Exception as e:
            logger.exception("classify_elliptic_batch failed")
            for i, tid in enumerate(known_txids):
                known_results.append({"index": i, "txid": tid, "error": str(e)})

    # 2b. Unknown real Bitcoin TXIDs — small concurrency (3) because each call
    #     hits the blockchain API (I/O-bound) and uses single-node inference only.
    #     No full-graph memory pressure, so a larger semaphore is fine, but 3 avoids
    #     hammering external APIs.
    sem = asyncio.Semaphore(3)
    offset = len(known_txids)

    async def process_unknown(idx: int, tid: str):
        async with sem:
            try:
                res = await asyncio.to_thread(_classifier.classify, tid, threshold)
                risk = float(res["ensemble_probability"])
                return {
                    "index": offset + idx,
                    "txid":  res.get("txid", tid),
                    "risk_score":    risk,
                    "classification": res,
                    "error": None,
                }
            except Exception as e:
                logger.exception("classify failed for %s", tid)
                return {"index": offset + idx, "txid": tid, "error": str(e)}

    unknown_tasks   = [process_unknown(idx, tid) for idx, tid in enumerate(unknown_txids)]
    unknown_results = await asyncio.gather(*unknown_tasks)

    # 3. Merge, sort by original order, strip index
    all_results: list[dict] = known_results + list(unknown_results)

    # Sort by index to maintain deterministic original order
    all_results.sort(key=lambda r: r["index"])
    for r in all_results:
        r.pop("index", None)

    results = [r for r in all_results if r.get("error") is None]
    errors = [r for r in all_results if r.get("error") is not None]

    # Map the "error" field to "detail" to match expected frontend structure
    for e in errors:
        e["detail"] = e.pop("error")

    return jsonable_encoder(
        {
            "summary": {
                "total_requested": len(txids),
                "succeeded": len(results),
                "failed": len(errors),
                "threshold": threshold,
            },
            "results": results,
            "errors": errors,
        }
    )
