import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../api/api-url.token';

export interface AnalysisResult {
  id: string;
  transactionId: string;
  riskScore: number;
  fraudulent: boolean;
  modelConfidence: number;
  details?: string;
}

@Injectable({
  providedIn: 'root'
})
export class TransactionService {
  private http = inject(HttpClient);
  // Using the API_BASE_URL from the token
  private baseUrl = inject(API_BASE_URL);

  uploadCsv(file: File): Observable<{ results: AnalysisResult[] }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ results: AnalysisResult[] }>(`${this.baseUrl}/transactions/upload`, formData);
  }

  analyzeTransaction(transactionId: string): Observable<AnalysisResult> {
    return this.http.post<AnalysisResult>(`${this.baseUrl}/transactions/analyze`, { transactionId });
  }
}
