import { Component, inject, signal, computed } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { DashboardApiService } from '../../../core/dashboard/dashboard-api.service';
import { getErrorMessage } from '../../../core/http/http-error.helper';
import type { BatchTransactionsUploadResultDto, BatchTxRowDto } from '../../../core/dashboard/dashboard-api.models';
import { CommonModule } from '@angular/common';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { NetworkGraphComponent } from '../../../shared/network-graph/network-graph.component';
import { FeatureNamePipe } from '../../../shared/pipes/feature-name.pipe';
import { ErrorMessagePipe } from '../../../shared/pipes/error-message.pipe';

@Component({
  selector: 'app-transactions-upload-component',
  standalone: true,
  imports: [ReactiveFormsModule, TranslateModule, CommonModule, NetworkGraphComponent, FeatureNamePipe, ErrorMessagePipe],
  templateUrl: './transactions-upload-component.html',
  styleUrl: './transactions-upload-component.scss',
})
export class TransactionsUploadComponent {
  protected readonly Math = Math;
  private readonly fb = inject(FormBuilder);
  private readonly dashboardApi = inject(DashboardApiService);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);

  readonly maxFileLabel = '10 MB';

  uploadForm = this.fb.nonNullable.group({
    threshold: ['std' as Extract<'std' | 'adj', string>, [Validators.required]],
    fileToken: [0],
  });

  selectedFile = signal<File | null>(null);
  loading = signal(false);
  error = signal<string | null>(null);
  result = signal<BatchTransactionsUploadResultDto | null>(null);
  
  /** Currently expanded transaction for deep investigation */
  expandedTxid = signal<string | number | null>(null);

  /** Sort order for the triage table: 'risk' (default) or 'txid' */
  sortBy = signal<'risk' | 'txid'>('risk');

  /** Sorted results for the triage table */
  sortedResults = computed(() => {
    const res = this.result();
    if (!res?.results?.length) return [];
    const rows = [...res.results];
    if (this.sortBy() === 'risk') {
      rows.sort((a, b) => b.risk_score - a.risk_score);
    }
    return rows;
  });

  /** Risk histogram: count transactions in 10 buckets (0-10%, 10-20%, ..., 90-100%) */
  histogram = computed(() => {
    const res = this.result();
    if (!res?.results?.length) return [];
    const buckets = new Array(10).fill(0);
    for (const r of res.results) {
      const idx = Math.min(Math.floor(r.risk_score * 10), 9);
      buckets[idx]++;
    }
    const max = Math.max(...buckets, 1);
    return buckets.map((count, i) => ({
      label: `${i * 10}-${(i + 1) * 10}%`,
      count,
      pct: (count / max) * 100,
      isHighRisk: i >= 7,
      isMedRisk: i >= 4 && i < 7,
    }));
  });

  /** Summary analytics */
  analytics = computed(() => {
    const res = this.result();
    if (!res?.results?.length) return null;
    const total = res.results.length;
    const illicit = res.results.filter(r => this.getClassPred(r.classification) === 'ILLICIT').length;
    const licit = total - illicit;
    const avgRisk = res.results.reduce((s, r) => s + r.risk_score, 0) / total;
    const maxRisk = Math.max(...res.results.map(r => r.risk_score));
    const highRisk = res.results.filter(r => r.risk_score >= 0.7).length;
    return { total, illicit, licit, avgRisk, maxRisk, highRisk };
  });

  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.selectedFile.set(file);
    this.uploadForm.patchValue({ fileToken: file ? Date.now() : 0 });
    this.result.set(null);
    this.error.set(null);
  }

  submit(): void {
    this.error.set(null);
    this.result.set(null);
    const file = this.selectedFile();
    if (!file) {
      this.uploadForm.markAllAsTouched();
      this.error.set(this.translate.instant('DASHBOARD.UPLOAD.ERRORS_LOCAL.FILE_REQUIRED'));
      return;
    }
    const threshold = this.uploadForm.getRawValue().threshold;
    this.loading.set(true);
    this.dashboardApi.uploadTransactionsFile(file, threshold).subscribe({
      next: (data) => {
        this.result.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(
          getErrorMessage(err, {
            400: this.translate.instant('DASHBOARD.UPLOAD.ERRORS_LOCAL.INVALID_FILE'),
            413: this.translate.instant('DASHBOARD.UPLOAD.ERRORS_LOCAL.FILE_TOO_LARGE'),
            503: this.translate.instant('DASHBOARD.UPLOAD.ERRORS_LOCAL.SERVICE_UNAVAILABLE'),
          }),
        );
        this.loading.set(false);
      },
    });
  }

  reset(): void {
    this.selectedFile.set(null);
    this.uploadForm.reset({ threshold: 'std', fileToken: 0 });
    this.result.set(null);
    this.error.set(null);
    this.sortBy.set('risk');
  }

  getClassPred(cls: Record<string, unknown> | undefined): string {
    return String(cls?.['prediction'] ?? '').toUpperCase();
  }

  predictionLabel(cls: Record<string, unknown> | undefined): string {
    const p = this.getClassPred(cls);
    return p === 'ILLICIT' ? 'DASHBOARD.SCAN.ILLICIT_LABEL' : 'DASHBOARD.SCAN.LICIT_LABEL';
  }

  toggleSort(): void {
    this.sortBy.set(this.sortBy() === 'risk' ? 'txid' : 'risk');
  }

  riskBadgeClass(score: number): string {
    if (score >= 0.7) return 'bg-red-500/10 text-red-400 border-red-500/20';
    if (score >= 0.4) return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
    return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
  }

  exportReport(): void {
    const res = this.result();
    if (!res || !res.results.length) return;

    const illicitTxs = res.results.filter(r => this.predictionLabel(r.classification) === 'Illicit');
    if (illicitTxs.length === 0) {
      alert(this.translate.instant('DASHBOARD.UPLOAD.ERRORS_LOCAL.NO_EXPORT_DATA'));
      return;
    }

    const headers = [
      this.translate.instant('DASHBOARD.UPLOAD.EXPORT_HEADERS.TXID'),
      this.translate.instant('DASHBOARD.UPLOAD.EXPORT_HEADERS.RISK'),
      this.translate.instant('DASHBOARD.UPLOAD.EXPORT_HEADERS.PREDICTION'),
      this.translate.instant('DASHBOARD.UPLOAD.EXPORT_HEADERS.DATE')
    ];
    const rows = illicitTxs.map(r => [
      r.txid,
      (r.risk_score * 100).toFixed(2) + '%',
      this.predictionLabel(r.classification),
      new Date().toLocaleString()
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `SAR_Report_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  toggleExpand(txid: string | number): void {
    if (this.expandedTxid() === txid) {
       this.expandedTxid.set(null);
    } else {
       this.expandedTxid.set(txid);
    }
  }

  // ── Gauge helpers ──
  gaugeColor(pct: number): string {
    if (pct >= 0.7) return '#ef4444';
    if (pct >= 0.4) return '#f59e0b';
    return '#22c55e';
  }

  // ── XAI helpers (extracted from row classification) ──
  topFeatures(row: BatchTxRowDto) {
    const explainability = row.classification?.['explainability'] as any;
    return explainability?.top_features ?? [];
  }

  neighborhood(row: BatchTxRowDto) {
    return (row.classification?.['graph_data'] as any) ?? { nodes: [], edges: [] };
  }

  isApproximateMode(row: BatchTxRowDto): boolean {
    return row.classification?.['mode'] === 'real_bitcoin_approximate';
  }

  navigateToPivotedScan(txid: string): void {
    this.router.navigate(['/user/dashboard/scan'], { queryParams: { txid } });
  }
}
