/**
 * Response shape for POST /analyses/scan — aligned with Angular dashboard-api.models.
 */
export type AnalysisStatus =
  | 'pending'
  | 'retrieving'
  | 'preprocessing'
  | 'analyzing'
  | 'completed'
  | 'failed';

export interface TransactionResultDto {
  transactionHash: string;
  prediction: 'licit' | 'illicit';
  riskScore: number;
  isTargetTx: boolean;
}

export interface AnalysisResultDto {
  analysisId: number;
  txid: string;
  status: AnalysisStatus;
  createdAt: string;
  retrievedAt?: string | null;
  inferenceTimeMs?: number | null;
  results: TransactionResultDto[];
  mainResult?: TransactionResultDto;
  /** Rich AI classification details for visualization */
  aiClassification?: {
    modelProbabilities?: Record<string, number>;
    confidence?: string;
    mode?: string;
    thresholdValue?: number;
  };
}
