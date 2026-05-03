import pytest
import io
import json
from fastapi.testclient import TestClient
from unittest.mock import patch, MagicMock
from main import app

# Initialize the TestClient
client = TestClient(app)

# ═══════════════════════════════════════════════════════════════════════════════
# PATH 1: The Historical 'Happy Path' (Elliptic Dataset)
# ═══════════════════════════════════════════════════════════════════════════════
def test_analyze_historical_txid():
    """
    Test a known Elliptic ID. 
    Verifies that the engine performs exact lookup and returns XAI data.
    """
    # Using a known Elliptic TXID (must exist in your local CSVs)
    # 230425876 is a common example from the public dataset.
    txid = "230425876" 
    
    response = client.post("/analyze-transaction", json={"txid": txid, "threshold": "std"})
    
    assert response.status_code == 200
    data = response.json()
    
    # Core assertions
    assert "risk_score" in data
    assert "classification" in data
    assert data["classification"]["mode"] == "elliptic_exact"
    
    # XAI payload assertions
    assert "explainability" in data["classification"]
    assert "graph_data" in data["classification"]
    assert len(data["classification"]["explainability"]["top_features"]) == 5
    assert len(data["classification"]["graph_data"]["nodes"]) >= 1

# ═══════════════════════════════════════════════════════════════════════════════
# PATH 2: The Live Inductive Path (Cold Start)
# ═══════════════════════════════════════════════════════════════════════════════
def test_analyze_live_txid():
    """
    Test a real-world Bitcoin transaction ID.
    Verifies live fetching and 166-feature approximation logic.
    """
    # The Genesis block coinbase or a very old well-known TX
    real_txid = "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b"
    
    response = client.post("/analyze-transaction", json={"txid": real_txid, "threshold": "adj"})
    
    assert response.status_code == 200
    data = response.json()
    
    assert data["classification"]["mode"] == "real_bitcoin_approximate"
    assert "api_features" in data["classification"]
    assert data["risk_score"] >= 0.0

# ═══════════════════════════════════════════════════════════════════════════════
# PATH 3: The Batch Upload Path (Stress Test)
# ═══════════════════════════════════════════════════════════════════════════════
def test_batch_upload_csv():
    """
    Test CSV upload with multiple IDs.
    Verifies batch processing loop and summary structures.
    """
    csv_content = "txid\n230425876\n4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b\n"
    file = io.BytesIO(csv_content.encode('utf-8'))
    
    response = client.post(
        "/analyze-transactions-file",
        files={"file": ("test.csv", file, "text/csv")},
        data={"threshold": "std"}
    )
    
    assert response.status_code == 200
    data = response.json()
    
    assert data["summary"]["total_requested"] == 2
    assert data["summary"]["succeeded"] >= 1
    assert len(data["results"]) == 2
    # Ensure nested result has XAI data
    assert "explainability" in data["results"][0]["classification"]

# ═══════════════════════════════════════════════════════════════════════════════
# PATH 4: The Resilience & Failure Path (Edge Cases)
# ═══════════════════════════════════════════════════════════════════════════════
@patch("requests.get")
def test_api_timeout_graceful_degradation(mock_get):
    """
    Simulate an external API timeout.
    Verifies that we return 503/424 with the standardized error payload.
    """
    # Mock all API attempts to fail
    mock_get.side_effect = Exception("Connection Timeout")
    
    # Use a non-elliptic ID to force Mode 2 (Live Fetching)
    unknown_txid = "f" * 64 
    
    response = client.post("/analyze-transaction", json={"txid": unknown_txid})
    
    # Should return a 503 (Hydration Error) or similar dependent on implementation
    assert response.status_code in (503, 424)
    data = response.json()
    
    assert "detail" in data
    assert data["detail"]["error_type"] == "LiveHydrationFailed"
    assert "action" in data["detail"]

def test_invalid_txid_format():
    """Test a completely malformed TXID."""
    response = client.post("/analyze-transaction", json={"txid": "too-short"})
    assert response.status_code == 400
    assert "detail" in response.json()
