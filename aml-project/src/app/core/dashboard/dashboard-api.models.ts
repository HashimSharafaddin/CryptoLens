/**
 * Dashboard API models – DTOs aligned with the AML-Crypto PDF and typical NestJS responses.
 * Use these interfaces so the frontend stays type-safe when your backend returns
 * analysis results, history, and stats.
 */

/** Status of an analysis run (matches PDF Analysis table: Status VARCHAR(30)) */
export type AnalysisStatus = 'pending' | 'retrieving' | 'preprocessing' | 'analyzing' | 'completed' | 'failed';

/** Single analysis result for the main TXID or a neighbor (matches Transaction_Result table) */
export interface TransactionResultDto {
  transactionHash: string;
  prediction: 'licit' | 'illicit';
  riskScore: number; // 0–1, typically from model confidence
  isTargetTx: boolean;
}

/** Full result of a scan/analyze request (what the backend returns after GNN inference) */
export interface AnalysisResultDto {
  analysisId: number;
  txid: string;
  status: AnalysisStatus;
  createdAt: string; // ISO date
  retrievedAt?: string | null;
  inferenceTimeMs?: number | null;
  /** Classification for the main TXID and optionally for neighbors */
  results: TransactionResultDto[];
  /** Convenience: main TXID result when results are present */
  mainResult?: TransactionResultDto;
  /** Rich AI classification details for visualization */
  aiClassification?: {
    modelProbabilities?: Record<string, number>;
    confidence?: string;
    mode?: string;
    thresholdValue?: number;
    explainability?: {
      top_features: { name: string; value: number; abs_impact: number }[];
      attention_summary?: string;
    };
    graph_data?: {
      nodes: { id: string; label: string; type: string; risk: number }[];
      edges: { from: string; to: string; amount_btc?: number; weight: number }[];
    };
  };
}

/** Payload to start a new analysis (POST body for "Enter TXID" use case) */
export interface SubmitTxidPayload {
  txid: string;
}

/** One row in the analysis history list (matches Analysis + Transaction_Result summary) */
export interface AnalysisHistoryItemDto {
  analysisId: number;
  txid: string;
  status: AnalysisStatus;
  createdAt: string;
  /** From Transaction_Result for the target TXID */
  prediction?: 'licit' | 'illicit';
  riskScore?: number;
}

/** Response for paginated or list history endpoint */
export interface AnalysisHistoryResponseDto {
  items: AnalysisHistoryItemDto[];
  total?: number;
  page?: number;
  pageSize?: number;
}

export interface DashboardStatsDto {
  totalAnalyses?: number;
  licitCount?: number;
  illicitCount?: number;
  periodLabel?: string;
  pendingAlerts?: number;
  scannedToday?: number;
  systemConfidence?: number;
  chartData?: { date: string; licit: number; illicit: number }[];
  recentHistory?: { txid: string; prediction: string; date: string }[];
}

/** Batch file upload — aligns with Nest → Python /analyze-transactions-file */
export interface BatchTxErrorDto {
  txid: string;
  detail: string;
}

export interface BatchTxRowDto {
  txid: string | number;
  risk_score: number;
  classification: Record<string, unknown>;
  error: null;
}

export interface BatchTransactionsUploadResultDto {
  summary: {
    total_requested: number;
    succeeded: number;
    failed: number;
    threshold: string;
  };
  results: BatchTxRowDto[];
  errors: BatchTxErrorDto[];
}

export interface WatchlistDto {
  id: number;
  address: string;
  entityType: 'wallet' | 'transaction';
  status: 'blacklisted' | 'whitelisted';
  reason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWatchlistDto {
  address: string;
  entityType: 'wallet' | 'transaction';
  status: 'blacklisted' | 'whitelisted';
  reason?: string;
}

export interface AuditLogDto {
  id: number;
  action: string;
  details: string;
  ipAddress?: string;
  createdAt: string;
  user?: { id: number; name: string; email: string };
}
