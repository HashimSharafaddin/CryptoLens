import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_BASE_URL } from '../api/api-url.token';
import type {
  AnalysisResultDto,
  AnalysisHistoryResponseDto,
  BatchTransactionsUploadResultDto,
  DashboardStatsDto,
  SubmitTxidPayload,
  WatchlistDto,
  CreateWatchlistDto,
  AuditLogDto,
} from './dashboard-api.models';

/**
 * DashboardApiService – single place for all dashboard-related HTTP calls to your NestJS backend.
 *
 * Responsibility: talk to the backend for (1) overview stats, (2) submitting a TXID for analysis,
 * and (3) fetching analysis history. JWT is attached automatically by the existing auth
 * interceptor when the user is logged in.
 *
 * Backend contract (adjust paths to match your NestJS controllers):
 * - GET  /user/dashboard/stats     → DashboardStatsDto
 * - POST /analyses/scan            → AnalysisResultDto (body: SubmitTxidPayload)
 * - GET  /analyses/history         → AnalysisHistoryResponseDto (optional query: page, pageSize)
 */
@Injectable({ providedIn: 'root' })
export class DashboardApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_BASE_URL);

  /** Fetch overview statistics for the logged-in user. */
  getStats(): Observable<DashboardStatsDto> {
    return this.http.get<DashboardStatsDto>(`${this.baseUrl}/user/dashboard/stats`);
  }

  /** Submit a Bitcoin TXID for analysis; backend retrieves blockchain data, preprocesses, runs GNN, returns result. */
  submitTxid(payload: SubmitTxidPayload): Observable<AnalysisResultDto> {
    return this.http.post<AnalysisResultDto>(`${this.baseUrl}/analyses/scan`, payload);
  }

  /**
   * Upload a CSV/text file of transaction IDs (column `txid` or one ID per line).
   * Nest proxies to Python aml-ai-service. JWT is sent by the interceptor.
   */
  uploadTransactionsFile(
    file: File,
    threshold: 'std' | 'adj' = 'std',
  ): Observable<BatchTransactionsUploadResultDto> {
    const body = new FormData();
    body.append('file', file);
    return this.http.post<BatchTransactionsUploadResultDto>(
      `${this.baseUrl}/analyses/upload?threshold=${encodeURIComponent(threshold)}`,
      body,
    );
  }

  /** Fetch paginated analysis history for the current user. */
  getHistory(params?: { page?: number; pageSize?: number }): Observable<AnalysisHistoryResponseDto> {
    const query = new URLSearchParams();
    if (params?.page != null) query.set('page', String(params.page));
    if (params?.pageSize != null) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    const url = `${this.baseUrl}/analyses/history${qs ? `?${qs}` : ''}`;
    return this.http.get<AnalysisHistoryResponseDto>(url);
  }

  // Watchlists
  getWatchlists(): Observable<WatchlistDto[]> {
    return this.http.get<WatchlistDto[]>(`${this.baseUrl}/watchlists`);
  }

  createWatchlist(dto: CreateWatchlistDto): Observable<WatchlistDto> {
    return this.http.post<WatchlistDto>(`${this.baseUrl}/watchlists`, dto);
  }

  updateWatchlist(id: number, dto: Partial<CreateWatchlistDto>): Observable<WatchlistDto> {
    return this.http.patch<WatchlistDto>(`${this.baseUrl}/watchlists/${id}`, dto);
  }

  deleteWatchlist(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/watchlists/${id}`);
  }

  // Audit Logs
  getAuditLogs(): Observable<AuditLogDto[]> {
    return this.http.get<AuditLogDto[]>(`${this.baseUrl}/audit-logs`);
  }
}
