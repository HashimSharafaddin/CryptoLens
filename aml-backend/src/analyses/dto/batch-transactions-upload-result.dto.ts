/** Mirrors Python /analyze-transactions-file JSON (jsonable). */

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
