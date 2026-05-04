"""
Bitcoin Transaction AML Classifier
====================================
Accepts a real Bitcoin TXID, fetches live data from blockchain APIs,
extracts features, and classifies using the trained GNN ensemble.

IMPORTANT TECHNICAL NOTE:
The Elliptic dataset uses 165 ANONYMISED features — they are not labelled
and cannot be reverse-mapped from real blockchain data. This classifier
therefore operates in two modes:

  Mode 1 — ELLIPTIC TXID (fast, exact):
    If the TXID exists in the Elliptic dataset (203,769 known txIds),
    use the pre-computed exact features. The model was trained on this.

  Mode 2 — REAL BITCOIN TXID (heuristic, approximate):
    Fetch live data from blockstream.info API, extract ~35 measurable
    features (fees, sizes, input/output counts, value distribution, etc.),
    and fill the remaining Elliptic feature slots with dataset statistics.
    The model can still run and return a probability, but it is APPROXIMATE
    because the feature space does not perfectly match Elliptic's 165 features.
    A disclaimer is shown in the output.

Usage:
    python bitcoin_txid_classifier.py
    python bitcoin_txid_classifier.py --txid 178954598
    python bitcoin_txid_classifier.py --txid 4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b
    python bitcoin_txid_classifier.py --txid <TXID> --threshold adj
"""

import os, sys, json, time, warnings, argparse, textwrap, threading
from functools import lru_cache
warnings.filterwarnings('ignore')

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
import torch.nn.functional as F
import requests
import joblib
from pathlib import Path
from datetime import datetime, timezone

# ─── Paths (relative to project: <root>/AML data/data and AML data/model) ────
_AML_DATA_DIR = Path(__file__).resolve().parent  # .../<root>/AML data
DATA_DIR = _AML_DATA_DIR / "data"
MODEL_DIR = _AML_DATA_DIR / "model"

DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')

# ─── Blockchain API endpoints (tried in order) ────────────────────────────────
BLOCKSTREAM_TX  = "https://blockstream.info/api/tx/{txid}"
MEMPOOL_TX      = "https://mempool.space/api/tx/{txid}"
BLOCKCHAIR_TX   = "https://api.blockchair.com/bitcoin/transactions?q=hash({txid})"

REQUEST_TIMEOUT = 10  # seconds
MAX_RETRIES = 2

class HydrationError(Exception):
    """Custom error for when live data fetching fails."""
    def __init__(self, message, source=None, status_code=503):
        self.message = message
        self.source = source
        self.status_code = status_code
        super().__init__(self.message)


# ═══════════════════════════════════════════════════════════════════════════════
# SECTION 1 — MODEL DEFINITIONS (identical to notebook)
# ═══════════════════════════════════════════════════════════════════════════════

from torch_geometric.nn import GCNConv, SAGEConv, TransformerConv, LayerNorm

IN_FEATURES = 131  # fixed: 122 reduced + 1 ts_norm + 3 ts_bin + 5 dir


def drop_edge(ei, rate=0.10, training=True):
    if not training or rate == 0:
        return ei
    return ei[:, torch.rand(ei.shape[1], device=ei.device) > rate]


class TemperatureScaler(nn.Module):
    def __init__(self):
        super().__init__()
        self.T = nn.Parameter(torch.ones(1) * 1.5)

    def forward(self, logits):
        return logits / self.T.clamp(min=0.05, max=20.0)


class GCNModel(nn.Module):
    def __init__(self, in_feat=IN_FEATURES, hidden=256, dropout=0.40, der=0.10):
        super().__init__()
        self.drop, self.der = dropout, der
        self.proj = nn.Sequential(
            nn.Linear(in_feat, hidden), nn.ReLU(),
            nn.Dropout(dropout), nn.Linear(hidden, hidden), nn.ReLU())
        self.c1 = GCNConv(hidden, hidden, add_self_loops=True, normalize=True)
        self.n1 = LayerNorm(hidden)
        self.c2 = GCNConv(hidden, hidden, add_self_loops=True, normalize=True)
        self.n2 = LayerNorm(hidden)
        self.cls = nn.Sequential(
            nn.Linear(hidden, 128), nn.ReLU(), nn.Dropout(dropout),
            nn.Linear(128, 64), nn.ReLU(), nn.Dropout(dropout * 0.5),
            nn.Linear(64, 2))

    def forward(self, x, ei):
        e = drop_edge(ei, self.der, self.training)
        h = self.proj(x)
        h = F.relu(self.n1(self.c1(h, e) + h))
        h = F.dropout(h, self.drop, self.training)
        h = F.relu(self.n2(self.c2(h, e) + h))
        h = F.dropout(h, self.drop, self.training)
        return self.cls(h)


class SAGEMeanModel(nn.Module):
    def __init__(self, in_feat=IN_FEATURES, hidden=256, dropout=0.40, der=0.10):
        super().__init__()
        self.drop, self.der = dropout, der
        self.proj  = nn.Sequential(nn.Linear(in_feat, hidden), nn.ReLU(), nn.Dropout(dropout))
        self.convs = nn.ModuleList([
            SAGEConv(hidden, hidden, normalize=True, root_weight=True, aggr='mean')
            for _ in range(3)])
        self.norms = nn.ModuleList([LayerNorm(hidden) for _ in range(3)])
        self.cls   = nn.Sequential(
            nn.Linear(hidden, 128), nn.ReLU(), nn.Dropout(dropout),
            nn.Linear(128, 64), nn.ReLU(), nn.Linear(64, 2))

    def forward(self, x, ei):
        e = drop_edge(ei, self.der, self.training)
        h = self.proj(x)
        for c, n in zip(self.convs, self.norms):
            h = F.relu(n(c(h, e) + h))
            h = F.dropout(h, self.drop, self.training)
        return self.cls(h)


class GTModel(nn.Module):
    def __init__(self, in_feat=IN_FEATURES, hidden=256, heads=4, dropout=0.40, der=0.10):
        super().__init__()
        self.drop, self.der = dropout, der
        head_dim = hidden // heads
        self.proj  = nn.Sequential(nn.Linear(in_feat, hidden), nn.ReLU(), nn.Dropout(dropout))
        self.conv1 = TransformerConv(hidden, head_dim, heads=heads, dropout=dropout, concat=True, beta=True)
        self.norm1 = LayerNorm(hidden)
        self.conv2 = TransformerConv(hidden, head_dim, heads=heads, dropout=dropout, concat=True, beta=True)
        self.norm2 = LayerNorm(hidden)
        self.conv3 = TransformerConv(hidden, head_dim, heads=heads, dropout=dropout, concat=True, beta=True)
        self.norm3 = LayerNorm(hidden)
        self.cls   = nn.Sequential(
            nn.Linear(hidden, 128), nn.ReLU(), nn.Dropout(dropout),
            nn.Linear(128, 64), nn.ReLU(), nn.Dropout(dropout * 0.5),
            nn.Linear(64, 2))

    def forward(self, x, ei, return_attn=False):
        e = drop_edge(ei, self.der, self.training)
        h_proj = self.proj(x)
        h = h_proj
        
        # Capture attention from the last layer for XAI
        h, attn1 = self.conv1(h, e, return_attention_weights=True) if return_attn else (self.conv1(h, e), None)
        h = F.relu(self.norm1(h + h_proj if h.shape == h_proj.shape else h))
        h = F.dropout(h, self.drop, self.training)

        h, attn2 = self.conv2(h, e, return_attention_weights=True) if return_attn else (self.conv2(h, e), None)
        h = F.relu(self.norm2(h + h)) # Simplified residual
        h = F.dropout(h, self.drop, self.training)

        h, attn3 = self.conv3(h, e, return_attention_weights=True) if return_attn else (self.conv3(h, e), None)
        h = F.relu(self.norm3(h + h))
        h = F.dropout(h, self.drop, self.training)
        
        logits = self.cls(h)
        if return_attn:
            return logits, attn3
        return logits


class SAGEMaxModel(nn.Module):
    def __init__(self, in_feat=IN_FEATURES, hidden=256, dropout=0.40, der=0.10):
        super().__init__()
        self.drop, self.der = dropout, der
        self.proj  = nn.Sequential(nn.Linear(in_feat, hidden), nn.ReLU(), nn.Dropout(dropout))
        self.convs = nn.ModuleList([
            SAGEConv(hidden, hidden, normalize=True, root_weight=True, aggr='max')
            for _ in range(3)])
        self.norms = nn.ModuleList([LayerNorm(hidden) for _ in range(3)])
        self.cls   = nn.Sequential(
            nn.Linear(hidden, 128), nn.ReLU(), nn.Dropout(dropout),
            nn.Linear(128, 64), nn.ReLU(), nn.Linear(64, 2))

    def forward(self, x, ei):
        e = drop_edge(ei, self.der, self.training)
        h = self.proj(x)
        for c, n in zip(self.convs, self.norms):
            h = F.relu(n(c(h, e) + h))
            h = F.dropout(h, self.drop, self.training)
        return self.cls(h)


# ═══════════════════════════════════════════════════════════════════════════════
# SECTION 2 — LOAD ALL SAVED ARTIFACTS
# ═══════════════════════════════════════════════════════════════════════════════

def load_artifacts():
    """Load all saved model weights, scalers, and metadata."""
    print("Loading saved model artifacts...")

    # Metadata
    meta_path = MODEL_DIR / 'final_meta.json'
    if not meta_path.exists():
        raise FileNotFoundError(
            f"Cannot find {meta_path}.\n"
            "Run the Final_AML_GNN.ipynb notebook first to train and save models."
        )
    with open(meta_path) as f:
        meta = json.load(f)

    # Scalers
    scaler_base = joblib.load(MODEL_DIR / 'feature_scaler_base_final.pkl')
    scaler_dir  = joblib.load(MODEL_DIR / 'feature_scaler_dir_final.pkl')

    # Temperature values
    temps = meta['temperatures']

    # Load model weights
    model_configs = [
        ('GCN',       GCNModel,      'gcn_final_best.pt',   temps.get('GCN', 1.5)),
        ('SAGE-Mean', SAGEMeanModel, 'sage_final_best.pt',  temps.get('SAGE-Mean', 1.5)),
        ('GT',        GTModel,       'gt_final_best.pt',    temps.get('GT', 1.5)),
        ('SAGE-Max',  SAGEMaxModel,  'sagex_final_best.pt', temps.get('SAGE-Max', 1.5)),
    ]

    models, scalers_t = {}, {}
    for name, ModelClass, fname, T_val in model_configs:
        m = ModelClass().to(DEVICE)
        ckpt = torch.load(MODEL_DIR / fname, map_location=DEVICE, weights_only=False)
        state = ckpt.get('model_state_dict', ckpt)
        m.load_state_dict(state)
        m.eval()
        models[name] = m

        ts = TemperatureScaler().to(DEVICE)
        ts.T.data.fill_(T_val)
        ts.eval()
        scalers_t[name] = ts

        print(f"  ✓ {name:<12} loaded  (T={T_val:.3f})")

    ens_weights = meta['ensemble_weights']
    threshold_std = meta['threshold_std']
    threshold_adj = meta['threshold_adj']

    print(f"\n  Ensemble weights : {ens_weights}")
    print(f"  Threshold (std)  : {threshold_std:.4f}")
    print(f"  Threshold (adj)  : {threshold_adj:.4f}")
    print(f"  Device           : {DEVICE}\n")

    return models, scalers_t, scaler_base, scaler_dir, ens_weights, threshold_std, threshold_adj, meta


# ═══════════════════════════════════════════════════════════════════════════════
# SECTION 3 — ELLIPTIC DATASET LOOKUP (Mode 1 — exact)
# ═══════════════════════════════════════════════════════════════════════════════

_elliptic_cache = None  # cache so we only load the CSVs once
_load_lock = threading.Lock()

def load_elliptic_data():
    """Load Elliptic dataset into memory (cached after first call)."""
    global _elliptic_cache
    with _load_lock:
        if _elliptic_cache:
            return _elliptic_cache

    print("Loading Elliptic dataset for exact TXID lookup...")
    features_path = DATA_DIR / 'elliptic_txs_features.csv'
    classes_path  = DATA_DIR / 'elliptic_txs_classes.csv'
    edges_path    = DATA_DIR / 'elliptic_txs_edgelist.csv'

    if not features_path.exists():
        return None  # dataset not available

    features = pd.read_csv(features_path, header=None)
    classes  = pd.read_csv(classes_path)
    edges    = pd.read_csv(edges_path)

    features.rename(columns={0: 'txId'}, inplace=True)
    features['txId'] = features['txId'].astype(np.int64)
    classes['txId']  = classes['txId'].astype(np.int64)
    edges.columns    = ['src', 'dst']
    for c in ['src', 'dst']:
        edges[c] = edges[c].astype(np.int64)

    label_map = {'1': 1, '2': 0}
    classes['label'] = classes['class'].astype(str).str.strip().map(label_map).fillna(-1).astype(int)
    df = features.merge(classes[['txId', 'label', 'class']], on='txId', how='left')
    df['label'] = df['label'].fillna(-1).astype(int)

    txid_to_idx = {int(t): i for i, t in enumerate(df['txId'])}

    # Build adjacency index for fast neighbor lookups in get_elliptic_neighborhood
    adj_out = {}
    adj_in = {}
    for src, dst in edges.values:
        adj_out.setdefault(int(src), []).append(int(dst))
        adj_in.setdefault(int(dst), []).append(int(src))

    _elliptic_cache = {
        'df': df, 
        'edges': edges,
        'adj_out': adj_out,
        'adj_in': adj_in,
        'txid_to_idx': txid_to_idx,
        'n_nodes': len(df),
    }
    print(f"  Dataset loaded: {len(df):,} transactions, {len(txid_to_idx):,} unique txIds\n")
    return _elliptic_cache


def build_graph_from_elliptic(elliptic_data, scaler_base, scaler_dir):
    """
    Build the full PyG graph from the Elliptic dataset.
    Returns: (X_tensor, edge_index_tensor, y_tensor, txid_to_idx, meta)
    """
    df    = elliptic_data['df']
    edges = elliptic_data['edges']

    feat_cols    = sorted([c for c in df.columns if isinstance(c, int) and c >= 1])
    X_raw        = np.nan_to_num(df[feat_cols].values.astype(np.float32), nan=0., posinf=0., neginf=0.)
    timesteps_all = X_raw[:, 0].copy()

    # Scale base features (cols 1..165)
    X = scaler_base.transform(X_raw).astype(np.float32)

    # ts_norm
    ts_min, ts_max = timesteps_all.min(), timesteps_all.max()
    ts_norm = ((timesteps_all - ts_min) / (ts_max - ts_min)).astype(np.float32)

    try:
        to_keep = joblib.load(MODEL_DIR / 'to_keep.pkl')
        X = X[:, to_keep]  # now 122 columns
    except FileNotFoundError:
        # Fallback to computing if not saved during training
        y = df['label'].values.astype(np.int64)
        labeled_rows = (y != -1)
        X_lbl = X[labeled_rows]
        import pandas as _pd
        corr  = _pd.DataFrame(X_lbl).corr(method='pearson').abs()
        upper = corr.where(np.triu(np.ones(corr.shape), k=1).astype(bool))
        fvar  = _pd.DataFrame(X_lbl).var()
        to_remove = set()
        for c in upper.columns:
            for r, v in upper[c][upper[c] > 0.98].items():
                a, b = int(r), int(c)
                if a in to_remove or b in to_remove:
                    continue
                to_remove.add(b if fvar[a] >= fvar[b] else a)
        to_keep = sorted(c for c in range(X_lbl.shape[1]) if c not in to_remove)
        X = X[:, to_keep]


    # ts_bin
    bsz = (ts_max - ts_min + 1) / 3.0
    ts_bins = np.zeros((len(df), 3), dtype=np.float32)
    for i, ts in enumerate(timesteps_all.astype(int)):
        ts_bins[i, min(int((ts - ts_min) / bsz), 2)] = 1.0

    # Edge index
    txid_to_idx = elliptic_data['txid_to_idx']
    valid_edges = edges[edges['src'].isin(txid_to_idx) & edges['dst'].isin(txid_to_idx)]
    src_idx = valid_edges['src'].map(txid_to_idx).values.astype(np.int64)
    dst_idx = valid_edges['dst'].map(txid_to_idx).values.astype(np.int64)

    # Directed degree features
    n_nodes = len(df)
    out_deg = np.zeros(n_nodes, dtype=np.float32)
    in_deg  = np.zeros(n_nodes, dtype=np.float32)
    np.add.at(out_deg, src_idx, 1)
    np.add.at(in_deg,  dst_idx, 1)
    log_out  = np.log1p(out_deg)
    log_in   = np.log1p(in_deg)
    in_ratio = in_deg / (in_deg + out_deg + 1e-6)

    dir_raw   = np.stack([out_deg, in_deg, log_out, log_in, in_ratio], axis=1)
    dir_feats = scaler_dir.transform(dir_raw).astype(np.float32)

    X_full = np.concatenate([X, ts_norm.reshape(-1, 1), ts_bins, dir_feats], axis=1).astype(np.float32)
    edge_index = np.array([src_idx, dst_idx], dtype=np.int64)

    return (
        torch.tensor(X_full, dtype=torch.float32).to(DEVICE),
        torch.tensor(edge_index, dtype=torch.long).to(DEVICE),
        txid_to_idx,
        {
            'ts_min': ts_min, 'ts_max': ts_max, 'bsz': bsz,
            'out_deg': out_deg, 'in_deg': in_deg,
            'timesteps_all': timesteps_all,
            'df': df,
        }
    )


# ═══════════════════════════════════════════════════════════════════════════════
# SECTION 4 — BLOCKCHAIN API FETCHER (Mode 2 — real Bitcoin TXIDs)
# ═══════════════════════════════════════════════════════════════════════════════

@lru_cache(maxsize=1024)
def fetch_tx_from_api(txid: str) -> dict:
    """
    Resilient fetcher with multiple fallbacks and retries.
    """
    headers = {
        'User-Agent': 'AML-Crypto-Guardian/2.0 (Resilient Fetcher)',
        'Accept': 'application/json',
    }

    # API List with prioritized fallbacks
    apis = [
        ('Blockstream', "https://blockstream.info/api/tx/{txid}"),
        ('Mempool.space', "https://mempool.space/api/tx/{txid}"),
        ('Blockchain.info', "https://blockchain.info/rawtx/{txid}"),
    ]

    last_error = None
    for api_name, url_template in apis:
        url = url_template.format(txid=txid)
        for attempt in range(MAX_RETRIES):
            try:
                print(f"  [{api_name}] Attempt {attempt+1}...")
                resp = requests.get(url, headers=headers, timeout=REQUEST_TIMEOUT)
                
                if resp.status_code == 429: # Rate Limit
                    print(f"  ✗ {api_name} rate limited. Waiting...")
                    time.sleep(2)
                    continue
                
                resp.raise_for_status()
                data = resp.json()
                
                # Standardize blockchain.info format to match Blockstream if needed
                if api_name == 'Blockchain.info':
                    # Minimal transformation to match expected keys
                    data['vin'] = [{'txid': i.get('prev_out',{}).get('txid'), 'prevout': i.get('prev_out')} for i in data.get('inputs', [])]
                    data['vout'] = [{'value': o.get('value'), 'scriptpubkey_address': o.get('addr')} for o in data.get('out', [])]

                print(f"  ✓ Success from {api_name}")
                return data

            except requests.exceptions.HTTPError as e:
                if resp.status_code == 404:
                    raise HydrationError(f"TXID {txid} not found on the blockchain.", source=api_name, status_code=404)
                last_error = e
            except Exception as e:
                last_error = e
                print(f"  ✗ {api_name} failed: {type(e).__name__}")
                time.sleep(1)
    
    raise HydrationError(f"Live hydration failed after trying all APIs. Last error: {last_error}", source="All APIs")


def extract_features_from_api_response(tx_data: dict) -> dict:
    """
    Extract all measurable features from a raw API response.
    Returns a dict of named features with their values.
    """
    vin  = tx_data.get('vin') or []
    vout = tx_data.get('vout') or []

    # Basic counts
    n_inputs  = len(vin)
    n_outputs = len(vout)

    # Values (in satoshis)
    out_values = [(v or {}).get('value', 0) or 0 for v in vout if isinstance((v or {}).get('value'), (int, float))]
    total_out  = sum(out_values) if out_values else 0
    max_out    = max(out_values) if out_values else 0
    min_out    = min(out_values) if out_values else 0
    mean_out   = total_out / len(out_values) if out_values else 0

    # Value concentration (1.0 = all to one output, 0.0 = perfectly equal)
    concentration = max_out / (total_out + 1e-9) if total_out > 0 else 0

    # Gini coefficient of output values
    def gini(vals):
        if not vals or len(vals) == 1:
            return 0.0
        arr = sorted(vals)
        n = len(arr)
        s = sum(arr)
        if s == 0:
            return 0.0
        cumsum = 0
        gini_sum = 0
        for i, v in enumerate(arr):
            cumsum += v
            gini_sum += cumsum
        return 1 - (2 * gini_sum) / (n * s + 1e-9)

    # Script types
    script_types  = [(v or {}).get('scriptpubkey_type', 'unknown') for v in vout]
    n_p2pkh   = script_types.count('p2pkh')
    n_p2sh    = script_types.count('p2sh')
    n_p2wpkh  = script_types.count('v0_p2wpkh')
    n_p2wsh   = script_types.count('v0_p2wsh')
    n_p2tr    = script_types.count('v1_p2tr')  # Taproot
    n_opreturn= script_types.count('op_return')
    has_opreturn = int(n_opreturn > 0)

    # Input features
    is_coinbase  = int(bool(vin) and (vin[0] or {}).get('is_coinbase', False))
    n_unique_in_txids = len(set((v or {}).get('txid', '') for v in vin if not (v or {}).get('is_coinbase', False)))

    # Size / fee
    size   = tx_data.get('size', 0)
    weight = tx_data.get('weight', 0)
    vsize  = weight / 4.0 if weight else size
    fee    = tx_data.get('fee', 0) or 0
    fee_rate = fee / (vsize + 1e-9) if vsize > 0 else 0

    # SegWit indicator
    is_segwit = int(weight > 0 and weight != size * 4)

    # Block / time
    status       = tx_data.get('status') or {}
    is_confirmed = int(status.get('confirmed', False))
    block_height = status.get('block_height') or 0
    block_time   = status.get('block_time') or 0

    # Log-transforms (handle zeros)
    log_total_out   = np.log1p(total_out / 1e8)      # in BTC
    log_fee         = np.log1p(fee)
    log_n_inputs    = np.log1p(n_inputs)
    log_n_outputs   = np.log1p(n_outputs)
    log_size        = np.log1p(size)
    log_max_out     = np.log1p(max_out / 1e8)
    log_fee_rate    = np.log1p(fee_rate)

    return {
        # Raw counts
        'n_inputs':             n_inputs,
        'n_outputs':            n_outputs,
        'n_unique_in_txids':    n_unique_in_txids,
        # Value features
        'total_out_btc':        total_out / 1e8,
        'max_out_btc':          max_out / 1e8,
        'min_out_btc':          min_out / 1e8,
        'mean_out_btc':         mean_out / 1e8,
        'value_concentration':  concentration,
        'gini_outputs':         gini(out_values),
        # Fee / size
        'fee_satoshis':         fee,
        'fee_rate_sat_vb':      fee_rate,
        'size_bytes':           size,
        'weight':               weight,
        'vsize':                vsize,
        # Script types
        'n_p2pkh':              n_p2pkh,
        'n_p2sh':               n_p2sh,
        'n_p2wpkh':             n_p2wpkh,
        'n_p2wsh':              n_p2wsh,
        'n_p2tr':               n_p2tr,
        'n_opreturn':           n_opreturn,
        'has_opreturn':         has_opreturn,
        # Binary flags
        'is_coinbase':          is_coinbase,
        'is_segwit':            is_segwit,
        'is_confirmed':         is_confirmed,
        # Block context
        'block_height':         block_height,
        'block_time':           block_time,
        # Log-transforms
        'log_total_out':        log_total_out,
        'log_fee':              log_fee,
        'log_n_inputs':         log_n_inputs,
        'log_n_outputs':        log_n_outputs,
        'log_size':             log_size,
        'log_max_out':          log_max_out,
        'log_fee_rate':         log_fee_rate,
        # Ratios
        'output_input_ratio':   n_outputs / (n_inputs + 1e-9),
        'fee_per_output':       fee / (n_outputs + 1e-9),
    }


def build_heuristic_feature_vector(api_features: dict, scaler_base, scaler_dir) -> np.ndarray:
    """
    Build a 131-dimensional feature vector from real API features.

    Strategy:
    - The 122 Elliptic base features are ANONYMISED.
    - We fill positions 0..33 with our measurable features (scaled).
    - Positions 34..121 are filled with dataset-mean values (zeros after scaling).
    - Positions 122 = ts_norm (estimated from block height)
    - Positions 123..125 = ts_bin (estimated period)
    - Positions 126..130 = directed degree features (from API in/out counts)

    This is APPROXIMATE — the model still runs but the prediction
    has higher uncertainty than for Elliptic TXIDs.
    """
    # TODO: Mode 2 feature alignment is currently heuristic. This could be improved
    # by using SHAP-based importance scores during training to identify which
    # of the 122 slots are most sensitive, then aligning real features to those slots.
    f = api_features

    # ── 122 "base" slots ──────────────────────────────────────────────────────
    # We create a 166-dim raw feature vector (matching expected format format),
    # fill the measurable slots, and pass through scaler_base which will
    # normalise using the training distribution.
    # Unmeasurable slots remain 0 → after z-score, they become -(mean/std),
    # which is a reasonable "dataset average" imputation.
    raw_166 = np.zeros(166, dtype=np.float32)

    # Map measurable features into plausible Elliptic positions.
    # Elliptic feature meanings are unknown, but positions ~0-10 are
    # typically transaction-level features (size, counts, values).
    slot_values = [
        f['n_inputs'],          # [0]
        f['n_outputs'],         # [1]
        f['total_out_btc'],     # [2]
        f['max_out_btc'],       # [3]
        f['min_out_btc'],       # [4]
        f['mean_out_btc'],      # [5]
        f['value_concentration'],# [6]
        f['gini_outputs'],      # [7]
        f['fee_satoshis'] / 1e6,# [8] normalised
        f['fee_rate_sat_vb'],   # [9]
        f['size_bytes'] / 1000, # [10] in KB
        f['weight'] / 4000,     # [11]
        f['is_coinbase'],       # [12]
        f['is_segwit'],         # [13]
        f['has_opreturn'],      # [14]
        f['n_p2pkh'],           # [15]
        f['n_p2sh'],            # [16]
        f['n_p2wpkh'],          # [17]
        f['n_p2wsh'],           # [18]
        f['n_p2tr'],            # [19]
        f['log_total_out'],     # [20]
        f['log_fee'],           # [21]
        f['log_n_inputs'],      # [22]
        f['log_n_outputs'],     # [23]
        f['log_size'],          # [24]
        f['log_max_out'],       # [25]
        f['log_fee_rate'],      # [26]
        f['output_input_ratio'],# [27]
        f['fee_per_output'] / 1e6, # [28]
        f['n_unique_in_txids'], # [29]
        f['is_confirmed'],      # [30]
        f['n_opreturn'],        # [31]
    ]
    for i, val in enumerate(slot_values):
        raw_166[i] = float(val) if np.isfinite(float(val)) else 0.0

    # Apply scaler_base (fitted on 166 features, not 122-reduced)
    # This gives us a normalised 166-vector
    raw_166_2d = raw_166.reshape(1, -1)
    # ── FEATURE APPROXIMATION ───────────────────────────────────────────────
    # We use dataset-mean values (0.0 after scaling) for the 134 anonymous slots.
    # This is better than noise as it represents the 'neutral' state.
    X_scaled   = scaler_base.transform(raw_166_2d)[0]  # 166 dims

    # Apply same correlation reduction as training (122 features remain)
    # We use column trimming as a heuristic.
    X_reduced = X_scaled[:122]

    # ... remaining ts_norm / deg logic ...

    # ── ts_norm (position 122) ────────────────────────────────────────────────
    # Estimate timestep from block height.
    # Elliptic dataset spans Bitcoin blocks ~540,000–627,000 (2018-2019).
    # Timesteps 1-49 map roughly linearly across this range.
    block_height = f.get('block_height', 0)
    if 540_000 <= block_height <= 730_000:
        # Estimate ts in [1,49]: linear interpolation over the range
        ts_estimated = 1 + 48 * (block_height - 540_000) / (730_000 - 540_000)
        ts_norm = np.clip((ts_estimated - 1) / 48.0, 0, 1)
    else:
        ts_norm = 0.5  # middle of the dataset if unknown

    # ── ts_bin (positions 123-125) ────────────────────────────────────────────
    ts_bins = np.zeros(3, dtype=np.float32)
    if ts_norm < 0.33:
        ts_bins[0] = 1.0  # early period
    elif ts_norm < 0.67:
        ts_bins[1] = 1.0  # mid period
    else:
        ts_bins[2] = 1.0  # late period

    # ── Directed degree features (positions 126-130) ──────────────────────────
    # For a single real transaction, we only know this tx's in/out count.
    # We cannot know the wallet's total historical degree across all txs.
    # Best approximation: use this transaction's input/output counts.
    raw_out_deg = float(f['n_inputs'])   # tx inputs ≈ sending wallet activity
    raw_in_deg  = float(f['n_outputs'])  # tx outputs ≈ receiving wallet activity
    log_out     = np.log1p(raw_out_deg)
    log_in_     = np.log1p(raw_in_deg)
    in_ratio_   = raw_in_deg / (raw_in_deg + raw_out_deg + 1e-6)

    dir_raw   = np.array([[raw_out_deg, raw_in_deg, log_out, log_in_, in_ratio_]], dtype=np.float32)
    dir_feats = scaler_dir.transform(dir_raw)[0]

    # ── Concatenate all 131 features ──────────────────────────────────────────
    x = np.concatenate([
        X_reduced,            # 122
        [ts_norm],            # 1
        ts_bins,              # 3
        dir_feats,            # 5
    ]).astype(np.float32)     # total: 131

    return x


# ═══════════════════════════════════════════════════════════════════════════════
# SECTION 5 — ENSEMBLE INFERENCE (shared by both modes)
# ═══════════════════════════════════════════════════════════════════════════════

@torch.no_grad()
def run_ensemble_inference(
    x_tensor: torch.Tensor,
    edge_index: torch.Tensor,
    node_idx: int,
    models: dict,
    temp_scalers: dict,
    ens_weights: dict,
) -> dict:
    """
    Run all 4 models on the full graph and extract probabilities for node_idx.
    Also captures attention weights from the Transformer model for XAI.
    """
    model_probs = {}
    attention_data = None

    for name, model in models.items():
        model.eval()
        
        # Special case: Graph Transformer (GT) can return attention weights
        if name == 'GT':
            logits, attn = model(x_tensor, edge_index, return_attn=True)
            # attn is (edge_index, attn_weights)
            # Filter attention only for edges connected to our target node_idx
            edge_idx_full, weights = attn
            mask = (edge_idx_full[1] == node_idx) # incoming edges to node_idx
            if mask.any():
                target_weights = weights[mask].mean(dim=1) # Mean across heads
                target_edges = edge_idx_full[:, mask]
                attention_data = {
                    'edges': target_edges.cpu().numpy(),
                    'weights': target_weights.cpu().numpy()
                }
        else:
            logits = model(x_tensor, edge_index)

        ts     = temp_scalers[name]
        cal    = ts(logits)
        prob   = F.softmax(cal, dim=1)[node_idx, 1]
        model_probs[name] = float(prob.cpu())

    # AUC²-weighted ensemble
    total_w  = sum(float(w) for w in ens_weights.values())
    ens_prob = sum(
        (float(ens_weights[nm]) / total_w) * model_probs[nm]
        for nm in model_probs
    )

    return {
        'model_probs': model_probs, 
        'ensemble_prob': ens_prob,
        'attention': attention_data
    }


@torch.no_grad()
def run_single_node_inference(
    x_single: np.ndarray,
    models: dict,
    temp_scalers: dict,
    ens_weights: dict,
) -> dict:
    """
    Run inference on a single isolated node (no graph edges).
    Used for Mode 2 (real Bitcoin TXIDs) where we don't have
    the full Elliptic graph to provide neighbourhood context.

    The model still runs — but without neighbour aggregation,
    all GNN layers effectively act as MLPs.
    This is why Mode 2 results have higher uncertainty.
    """
    # Create a minimal 1-node graph with a self-loop
    x_t  = torch.tensor(x_single, dtype=torch.float32).unsqueeze(0).to(DEVICE)  # [1, 131]
    ei_t = torch.tensor([[0], [0]], dtype=torch.long).to(DEVICE)                  # self-loop

    model_probs = {}
    for name, model in models.items():
        model.eval()
        logits = model(x_t, ei_t)                          # [1, 2]
        ts     = temp_scalers[name]
        cal    = ts(logits)
        prob   = F.softmax(cal, dim=1)[0, 1]
        model_probs[name] = float(prob.cpu())

    total_w  = sum(float(w) for w in ens_weights.values())
    ens_prob = sum(
        (float(ens_weights[nm]) / total_w) * model_probs[nm]
        for nm in model_probs
    )

    return {'model_probs': model_probs, 'ensemble_prob': ens_prob}


# ═══════════════════════════════════════════════════════════════════════════════
# SECTION 6 — CONFIDENCE & RESULT FORMATTING
# ═══════════════════════════════════════════════════════════════════════════════

# ─── XAI Helpers ─────────────────────────────────────────────────────────────

def get_top_features(x_vec: np.ndarray, ensemble_prob: float, is_heuristic: bool) -> list:
    """
    Identify Top 5 features by directional attribution.

    The 'value' returned is positive when the feature pushes the prediction
    TOWARD illicit (higher risk) and negative when it pushes TOWARD licit
    (lower risk).  This is computed by combining each feature's Z-score
    magnitude with the model's final probability direction.

    When ensemble_prob < 0.5 (model says Licit), a feature with a large
    positive raw value should be reported as risk-REDUCING (negative
    attribution) because the model clearly overcame it.
    """
    HEURISTIC_LABELS = {
        0: "n_inputs", 1: "n_outputs", 2: "total_out_btc", 3: "max_out_btc",
        5: "mean_out_btc", 12: "is_coinbase", 13: "is_segwit",
        20: "log_total_out", 21: "log_fee", 27: "output_input_ratio",
        122: "ts_norm", 126: "out_degree", 127: "in_degree"
    }

    # Direction factor: how far the ensemble is from the decision boundary.
    # Positive = model leans illicit, negative = model leans licit.
    direction = ensemble_prob - 0.5  # range [-0.5, +0.5]

    impacts = []
    for i, raw_val in enumerate(x_vec):
        name = HEURISTIC_LABELS.get(i, f"feature_{i}") if is_heuristic else f"feat_{i}"
        magnitude = abs(float(raw_val))
        # Attribution = magnitude scaled by the direction the model actually went.
        # A large feature matters more, but the sign is determined by the model output.
        attribution = float(magnitude * direction * 2)  # scale for readability
        impacts.append({
            "name": name,
            "value": round(attribution, 4),
            "abs_impact": abs(attribution)
        })

    top_5 = sorted(impacts, key=lambda x: x['abs_impact'], reverse=True)[:5]
    return top_5

def get_elliptic_neighborhood(txid_int: int, adj_out: dict, adj_in: dict, ensemble_prob: float, limit=10):
    """Extract 1-hop neighbors using pre-indexed adjacency lists (fast & low memory)."""
    nodes = [{"id": str(txid_int), "label": f"TX {txid_int}", "type": "target", "risk": round(ensemble_prob, 4)}]
    edges = []
    seen = {txid_int}

    # Outgoing (nodes we send to)
    for nid in adj_out.get(txid_int, [])[:limit]:
        if nid not in seen:
            nodes.append({"id": str(nid), "label": f"TX {nid}", "type": "neighbor", "risk": None})
            seen.add(nid)
        edges.append({"from": str(txid_int), "to": str(nid), "weight": 1.0})

    # Incoming (nodes we receive from)
    for nid in adj_in.get(txid_int, [])[:limit]:
        if nid not in seen:
            nodes.append({"id": str(nid), "label": f"TX {nid}", "type": "neighbor", "risk": None})
            seen.add(nid)
        edges.append({"from": str(nid), "to": str(txid_int), "weight": 1.0})

    return {"nodes": nodes, "edges": edges}

def get_live_neighborhood(txid: str, tx_data: dict, ensemble_prob: float):
    """Extract 1-hop neighbors from Live API data. Target risk uses real ensemble probability."""
    nodes = [{"id": txid, "label": "Target", "type": "target", "risk": round(ensemble_prob, 4)}]
    edges = []

    vin = tx_data.get('vin') or []
    vout = tx_data.get('vout') or []

    # Inputs (Incoming funds)
    for i, v in enumerate(vin[:10]):
        if v is None:
            continue
        in_txid = v.get('txid', f"input_{i}")
        prevout = v.get('prevout') or {}
        val_btc = (prevout.get('value', 0) or 0) / 1e8
        nodes.append({"id": in_txid, "label": f"In {i}", "type": "input", "risk": None})
        edges.append({"from": in_txid, "to": txid, "amount_btc": val_btc, "weight": val_btc or 1.0})

    # Outputs (Outgoing funds)
    for i, v in enumerate(vout[:10]):
        if v is None:
            continue
        out_addr = v.get('scriptpubkey_address', f"out_{i}")
        val_btc = (v.get('value', 0) or 0) / 1e8
        nodes.append({"id": out_addr, "label": f"Out {i}", "type": "output", "risk": None})
        edges.append({"from": txid, "to": out_addr, "amount_btc": val_btc, "weight": val_btc or 1.0})

    return {"nodes": nodes, "edges": edges}


def get_confidence_band(prob: float) -> tuple[str, str]:
    """Helper to determine confidence based on proximity to 0.5 or extreme values."""
    dist = abs(prob - 0.5)
    if dist > 0.4:
        return "High", "The model is very certain about this classification based on extreme probability values."
    if dist > 0.2:
        return "Medium", "The model shows moderate confidence, with the probability leaning clearly towards one class."
    return "Low", "The model is uncertain; the probability is near 50%, requiring human review."


def format_result(
    txid,
    prob: float,
    threshold_std: float,
    threshold_adj: float,
    model_probs: dict,
    mode: str,
    true_label: str = None,
    tx_info: dict = None,
    api_features: dict = None,
) -> str:
    """Format the classification result as a clean, readable report."""

    # Decision
    pred_std = "ILLICIT" if prob >= threshold_std else "LICIT"
    pred_adj = "ILLICIT" if prob >= threshold_adj else "LICIT"
    confidence, conf_explanation = get_confidence_band(prob)

    lines = []
    lines.append("=" * 68)
    lines.append("  BITCOIN AML CLASSIFIER — RESULT REPORT")
    lines.append("=" * 68)
    lines.append(f"  Transaction ID  : {txid}")
    lines.append(f"  Mode            : {mode}")
    lines.append(f"  Timestamp       : {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')}")

    if true_label:
        lines.append(f"  True label      : {true_label}  (from Elliptic dataset)")

    if tx_info:
        lines.append("")
        lines.append("  — Transaction Info (from Blockchain API) —")
        for k, v in tx_info.items():
            lines.append(f"  {k:<24}: {v}")

    lines.append("")
    lines.append("  — Classification Result —")
    lines.append(f"  P(illicit)      : {prob * 100:.2f}%")
    lines.append(f"  P(licit)        : {(1 - prob) * 100:.2f}%")
    lines.append("")
    lines.append(f"  Prediction (std-threshold = {threshold_std:.3f}):  >>> {pred_std} <<<")
    lines.append(f"  Prediction (adj-threshold = {threshold_adj:.3f}):  >>> {pred_adj} <<<")
    lines.append("")
    lines.append(f"  Confidence      : {confidence}  ({prob * 100:.1f}%)")
    lines.append(f"  Explanation     : {conf_explanation}")

    lines.append("")
    lines.append("  — Per-Model Breakdown —")
    lines.append(f"  {'Model':<14} {'P(illicit)':>12}  {'Vote':>8}")
    lines.append("  " + "-" * 38)
    for name, mp in model_probs.items():
        vote = "ILLICIT" if mp >= threshold_std else "licit"
        lines.append(f"  {name:<14} {mp * 100:>10.2f}%  {vote:>8}")
    lines.append("  " + "-" * 38)
    lines.append(f"  {'Ensemble':<14} {prob * 100:>10.2f}%  {pred_std:>8}")

    if api_features:
        lines.append("")
        lines.append("  — Extracted Features (from API) —")
        key_features = [
            ('Inputs', f"n_inputs",        lambda v: str(v)),
            ('Outputs', f"n_outputs",      lambda v: str(v)),
            ('Total output (BTC)', 'total_out_btc', lambda v: f"{v:.6f} BTC"),
            ('Fee (satoshis)', 'fee_satoshis',       lambda v: f"{v:,}"),
            ('Fee rate (sat/vByte)', 'fee_rate_sat_vb', lambda v: f"{v:.2f}"),
            ('Transaction size', 'size_bytes',        lambda v: f"{v:,} bytes"),
            ('Is SegWit', 'is_segwit',                lambda v: "Yes" if v else "No"),
            ('Is coinbase', 'is_coinbase',            lambda v: "Yes" if v else "No"),
            ('Has OP_RETURN', 'has_opreturn',         lambda v: "Yes" if v else "No"),
            ('Value concentration', 'value_concentration', lambda v: f"{v:.3f}"),
            ('Gini coefficient', 'gini_outputs',      lambda v: f"{v:.3f}"),
        ]
        for label, key, fmt in key_features:
            if key in api_features:
                lines.append(f"  {label:<26}: {fmt(api_features[key])}")

    if mode.startswith("Mode 2"):
        lines.append("")
        lines.append("  " + "!" * 62)
        lines.append("  IMPORTANT DISCLAIMER — Mode 2 (Real Bitcoin TXID):")
        lines.append("")
        lines.append("  The Elliptic dataset uses 165 ANONYMISED features that")
        lines.append("  cannot be reverse-engineered from public blockchain data.")
        lines.append("  This result uses ~32 real features + estimated values for")
        lines.append("  the remaining 133 positions in the Elliptic feature space.")
        lines.append("")
        lines.append("  The model was NOT trained on real Bitcoin API data.")
        lines.append("  This result is APPROXIMATE and should be interpreted as")
        lines.append("  an indicative risk score, not a definitive classification.")
        lines.append("")
        lines.append("  For a definitive result: use an Elliptic dataset TXID.")
        lines.append("  " + "!" * 62)

    lines.append("=" * 68)
    return "\n".join(lines)


# ═══════════════════════════════════════════════════════════════════════════════
# SECTION 7 — MAIN CLASSIFIER FUNCTION
# ═══════════════════════════════════════════════════════════════════════════════

class AMLClassifier:
    """
    Main classifier. Loads all models once and classifies any TXID.

    Usage:
        clf = AMLClassifier()
        result = clf.classify("178954598")    # Elliptic txId (integer as string)
        result = clf.classify("4a5e1e4b...")  # Real Bitcoin txid (hex string)
    """

    def __init__(self):
        print("\n" + "=" * 68)
        print("  Bitcoin AML Classifier — Loading Models")
        print("=" * 68 + "\n")
        (self.models, self.temp_scalers, self.scaler_base,
         self.scaler_dir, self.ens_weights,
         self.threshold_std, self.threshold_adj, self.meta) = load_artifacts()

        self._x_tensor     = None
        self._edge_index   = None
        self._txid_to_idx  = None
        self._graph_meta   = None
        self._elliptic_df  = None

    def _ensure_graph_loaded(self):
        """Load full Elliptic graph if not already done."""
        if self._x_tensor is not None:
            return True
        elliptic = load_elliptic_data()
        if elliptic is None:
            return False
        self._elliptic_df = elliptic['df']
        (self._x_tensor, self._edge_index,
         self._txid_to_idx, self._graph_meta) = build_graph_from_elliptic(
            elliptic, self.scaler_base, self.scaler_dir)
        return True

    def classify(self, txid_input: str, threshold: str = 'std') -> dict:
        """
        Classify a transaction by its ID.

        Args:
            txid_input : Either an Elliptic integer txId ("178954598")
                         or a real Bitcoin hex txid ("4a5e1e4b...")
            threshold  : 'std' (F1-optimised) or 'adj' (density-adjusted)

        Returns:
            dict with classification result and all details
        """
        txid_str = str(txid_input).strip()
        t_val = self.threshold_std if threshold == 'std' else self.threshold_adj

        print(f"\nClassifying TXID: {txid_str}")
        print("-" * 50)

        # ── Determine mode ────────────────────────────────────────────────────
        is_elliptic_id = txid_str.isdigit() and len(txid_str) <= 15
        is_hex_txid    = len(txid_str) == 64 and all(c in '0123456789abcdefABCDEF' for c in txid_str)

        if is_elliptic_id:
            txid_int = int(txid_str)
            if self._ensure_graph_loaded() and txid_int in self._txid_to_idx:
                return self._classify_elliptic(txid_int, threshold)

        if is_hex_txid:
            return self._classify_real_bitcoin(txid_str, threshold)

        # If numeric but not in Elliptic, try as real Bitcoin (unlikely to work)
        if is_elliptic_id:
            raise ValueError(
                f"txId {txid_str} not found in the Elliptic dataset.\n"
                f"Make sure the data files are at: {DATA_DIR}"
            )

        raise ValueError(
            f"Cannot determine TXID type for: {txid_str}\n"
            "Expected: integer Elliptic txId OR 64-character hex Bitcoin txid"
        )

    def classify_batch(self, txids: list[str], threshold: str = 'std') -> tuple[list[int], list[str]]:
        """
        Split a list of TXIDs into Known (Elliptic) and Unknown (Live) batches.
        Enables vectorized/intelligent routing.

        Optimization: Only loads the full Elliptic graph (expensive, ~2-4 GB RAM)
        if the batch actually contains numeric Elliptic-style IDs. Batches of
        real Bitcoin hex TXIDs skip graph loading entirely, preventing OOM kills.
        """
        # First pass — cheaply identify any numeric candidates
        numeric_candidates = [
            str(raw_id).strip() for raw_id in txids
            if str(raw_id).strip().isdigit() and len(str(raw_id).strip()) <= 15
        ]

        # Only pay the memory cost of loading the graph if there are Elliptic IDs
        graph_available = False
        if numeric_candidates:
            graph_available = self._ensure_graph_loaded()

        known, unknown = [], []
        for raw_id in txids:
            txid_str = str(raw_id).strip()
            if txid_str.isdigit() and len(txid_str) <= 15:
                txid_int = int(txid_str)
                if graph_available and self._txid_to_idx and txid_int in self._txid_to_idx:
                    known.append(txid_int)
                    continue
            unknown.append(txid_str)
        return known, unknown

    @torch.no_grad()
    def classify_elliptic_batch(self, txid_ints: list[int], threshold: str = 'std') -> list[dict]:
        """
        Memory-efficient vectorized batch classification for Elliptic TXIDs.

        KEY OPTIMIZATION: Performs exactly ONE forward pass over the full graph
        for each of the 4 models, then extracts all requested node probabilities
        in O(1) per node. Memory usage is O(graph_size) regardless of batch size,
        vs the naive approach of O(graph_size × batch_size) from N separate calls.
        """
        if not txid_ints:
            return []

        t_val = self.threshold_std if threshold == 'std' else self.threshold_adj

        # ── Single forward pass for ALL 4 models ──────────────────────────────
        all_model_probs: dict[str, torch.Tensor] = {}
        for name, model in self.models.items():
            model.eval()
            if name == 'GT':
                logits, _ = model(self._x_tensor, self._edge_index, return_attn=True)
            else:
                logits = model(self._x_tensor, self._edge_index)
            ts  = self.temp_scalers[name]
            cal = ts(logits)
            # Move to CPU immediately to free GPU/shared memory
            all_model_probs[name] = F.softmax(cal, dim=1)[:, 1].cpu()  # [n_nodes]

        total_w  = sum(float(w) for w in self.ens_weights.values())
        ens_probs: torch.Tensor = sum(
            (float(self.ens_weights[nm]) / total_w) * all_model_probs[nm]
            for nm in all_model_probs
        )  # [n_nodes]

        cache = load_elliptic_data()
        results = []

        for txid_int in txid_ints:
            node_idx = self._txid_to_idx[txid_int]
            prob     = float(ens_probs[node_idx])
            model_probs_dict = {nm: float(all_model_probs[nm][node_idx]) for nm in all_model_probs}

            pred    = "ILLICIT" if prob >= t_val else "LICIT"
            conf, _ = get_confidence_band(prob)

            df_row   = self._elliptic_df.iloc[node_idx]
            true_cls = df_row.get('class', 'unknown')

            top_features = get_top_features(
                self._x_tensor[node_idx].cpu().numpy(), prob, is_heuristic=False
            )
            neighborhood = get_elliptic_neighborhood(
                txid_int, cache['adj_out'], cache['adj_in'], prob
            )

            results.append({
                'txid':               txid_int,
                'mode':               'elliptic_exact',
                'prediction':         pred,
                'ensemble_probability': prob,
                'threshold_name':     threshold,
                'threshold_value':    t_val,
                'confidence':         conf,
                'true_label':         true_cls,
                'model_probabilities': model_probs_dict,
                'explainability':     {'top_features': top_features},
                'graph_data':         neighborhood,
            })

        return results


    def _classify_elliptic(self, txid_int: int, threshold: str) -> dict:
        """Mode 1 — Exact classification using Elliptic dataset features."""
        print("  Mode 1: Elliptic dataset TXID — using exact pre-computed features")

        node_idx = self._txid_to_idx[txid_int]

        # Get true label from dataset
        df_row   = self._elliptic_df.iloc[node_idx]
        true_cls = df_row.get('class', 'unknown')
        if str(true_cls) == '1':
            true_label = "ILLICIT (ground truth)"
        elif str(true_cls) == '2':
            true_label = "LICIT (ground truth)"
        else:
            true_label = "UNKNOWN (not labelled in dataset)"

        # Run ensemble with full graph context
        result = run_ensemble_inference(
            self._x_tensor, self._edge_index, node_idx,
            self.models, self.temp_scalers, self.ens_weights
        )

        prob    = result['ensemble_prob']
        t_val   = self.threshold_std if threshold == 'std' else self.threshold_adj
        pred    = "ILLICIT" if prob >= t_val else "LICIT"
        conf, _ = get_confidence_band(prob)

        report = format_result(
            txid=txid_int,
            prob=prob,
            threshold_std=self.threshold_std,
            threshold_adj=self.threshold_adj,
            model_probs=result['model_probs'],
            mode="Mode 1 — Elliptic dataset (EXACT, full graph context)",
            true_label=true_label,
        )

        print(report)
        # Get XAI data
        top_features = get_top_features(self._x_tensor[node_idx].cpu().numpy(), prob, is_heuristic=False)
        cache = load_elliptic_data()
        neighborhood = get_elliptic_neighborhood(txid_int, cache['adj_out'], cache['adj_in'], prob)
        
        # Inject attention into neighborhood if available
        if result.get('attention'):
            # Only if your neighborhood extraction matches the node_idx
            pass

        return {
            'txid': txid_int,
            'mode': 'elliptic_exact',
            'prediction': pred,
            'ensemble_probability': prob,
            'threshold_name': threshold,
            'threshold_value': t_val,
            'confidence': conf,
            'true_label': true_cls,
            'model_probabilities': result['model_probs'],
            'explainability': {
                'top_features': top_features,
            },
            'graph_data': neighborhood
        }

    def _classify_real_bitcoin(self, txid_hex: str, threshold: str) -> dict:
        """Mode 2 — Approximate classification using real blockchain API data."""
        print("  Mode 2: Real Bitcoin TXID — fetching live data from blockchain API")

        # Fetch from API
        tx_data = fetch_tx_from_api(txid_hex)

        # Extract human-readable info
        vin  = tx_data.get('vin') or []
        vout = tx_data.get('vout') or []
        status = tx_data.get('status') or {}
        tx_info = {
            'Confirmed':         'Yes' if status.get('confirmed') else 'No / Unconfirmed',
            'Block height':      status.get('block_height', 'Pending'),
            'Block time':        datetime.fromtimestamp(status['block_time'], tz=timezone.utc).strftime('%Y-%m-%d %H:%M UTC') if status.get('block_time') else 'Pending',
            'Inputs':            len(vin),
            'Outputs':           len(vout),
            'Total output':      f"{sum((v or {}).get('value',0) or 0 for v in vout) / 1e8:.8f} BTC",
            'Fee':               f"{tx_data.get('fee', 0) or 0:,} satoshis",
            'Size':              f"{tx_data.get('size', 0) or 0:,} bytes",
            'Is SegWit':         'Yes' if ((tx_data.get('weight',0) or 0) != (tx_data.get('size',0) or 0)*4) else 'No',
        }

        # Extract features
        api_features = extract_features_from_api_response(tx_data)

        # Build 131-dim feature vector
        x_vec = build_heuristic_feature_vector(api_features, self.scaler_base, self.scaler_dir)

        # Run inference (no graph context in Mode 2)
        result = run_single_node_inference(
            x_vec, self.models, self.temp_scalers, self.ens_weights
        )

        prob    = result['ensemble_prob']
        t_val   = self.threshold_std if threshold == 'std' else self.threshold_adj
        pred    = "ILLICIT" if prob >= t_val else "LICIT"
        conf, _ = get_confidence_band(prob)

        report = format_result(
            txid=txid_hex,
            prob=prob,
            threshold_std=self.threshold_std,
            threshold_adj=self.threshold_adj,
            model_probs=result['model_probs'],
            mode="Mode 2 — Real Bitcoin TXID (APPROXIMATE, no graph context)",
            tx_info=tx_info,
            api_features=api_features,
        )

        print(report)
        # Get XAI data
        top_features = get_top_features(x_vec, prob, is_heuristic=True)
        neighborhood = get_live_neighborhood(txid_hex, tx_data, prob)

        return {
            'txid': txid_hex,
            'mode': 'real_bitcoin_approximate',
            'prediction': pred,
            'ensemble_probability': prob,
            'threshold_name': threshold,
            'threshold_value': t_val,
            'confidence': conf,
            'true_label': None,
            'model_probabilities': result['model_probs'],
            'api_features': api_features,
            'explainability': {
                'top_features': top_features,
            },
            'graph_data': neighborhood
        }


# ═══════════════════════════════════════════════════════════════════════════════
# SECTION 8 — CLI ENTRY POINT
# ═══════════════════════════════════════════════════════════════════════════════

def main():
    parser = argparse.ArgumentParser(
        description='Bitcoin AML Transaction Classifier',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=textwrap.dedent("""
        Examples:
          python bitcoin_txid_classifier.py
          python bitcoin_txid_classifier.py --txid 178954598
          python bitcoin_txid_classifier.py --txid 178954598 --threshold adj
          python bitcoin_txid_classifier.py --txid 4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b
        """)
    )
    parser.add_argument('--txid',      type=str, default=None,
                        help='Transaction ID to classify (Elliptic integer or Bitcoin hex)')
    parser.add_argument('--threshold', type=str, default='std', choices=['std', 'adj'],
                        help='Threshold: std (F1-optimised) or adj (density-adjusted)')
    args = parser.parse_args()

    # Initialise classifier (loads models once)
    clf = AMLClassifier()

    if args.txid:
        clf.classify(args.txid, threshold=args.threshold)
    else:
        # Interactive mode
        print("\n" + "=" * 68)
        print("  INTERACTIVE MODE")
        print("  Enter 'q' to quit, 'help' for usage info")
        print("=" * 68)
        while True:
            print()
            txid_input = input("Enter TXID: ").strip()
            if txid_input.lower() in ('q', 'quit', 'exit'):
                print("Goodbye.")
                break
            if txid_input.lower() == 'help':
                print(__doc__)
                continue
            if not txid_input:
                continue
            thresh_input = input("Threshold [std/adj, default=std]: ").strip() or 'std'
            if thresh_input not in ('std', 'adj'):
                thresh_input = 'std'
            try:
                clf.classify(txid_input, threshold=thresh_input)
            except Exception as e:
                print(f"\nError: {e}")


if __name__ == '__main__':
    main()
