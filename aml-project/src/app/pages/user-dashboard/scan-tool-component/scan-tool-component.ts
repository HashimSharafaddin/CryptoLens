import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DashboardApiService } from '../../../core/dashboard/dashboard-api.service';
import { getErrorMessage } from '../../../core/http/http-error.helper';
import type { AnalysisResultDto } from '../../../core/dashboard/dashboard-api.models';
import { CommonModule } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { NetworkGraphComponent } from '../../../shared/network-graph/network-graph.component';
import { FeatureNamePipe } from '../../../shared/pipes/feature-name.pipe';
import { ModelNamePipe } from '../../../shared/pipes/model-name.pipe';

@Component({
  selector: 'app-scan-tool-component',
  standalone: true,
  imports: [ReactiveFormsModule, TranslateModule, CommonModule, NetworkGraphComponent, FeatureNamePipe, ModelNamePipe],
  templateUrl: './scan-tool-component.html',
  styleUrl: './scan-tool-component.scss',
})
export class ScanToolComponent implements OnInit {
  protected readonly Math = Math;
  private readonly fb = inject(FormBuilder);
  private readonly dashboardApi = inject(DashboardApiService);
  private readonly route = inject(ActivatedRoute);

  scanForm = this.fb.nonNullable.group({
    txid: [
      '',
      [
        Validators.required,
        Validators.minLength(64),
        Validators.maxLength(64),
        Validators.pattern(/^[a-fA-F0-9]{64}$/),
      ],
    ],
  });

  result = signal<AnalysisResultDto | null>(null);
  loading = signal(false);
  error = signal<string | null>(null);

  ngOnInit(): void {
    const txid = this.route.snapshot.queryParamMap.get('txid');
    if (txid) {
      this.scanForm.patchValue({ txid });
      this.submit();
    }
  }

  get txidControl() {
    return this.scanForm.controls.txid;
  }

  submit(): void {
    this.error.set(null);
    this.result.set(null);
    if (this.scanForm.invalid) {
      this.scanForm.markAllAsTouched();
      return;
    }
    const txid = this.scanForm.getRawValue().txid;
    this.loading.set(true);
    this.dashboardApi.submitTxid({ txid }).subscribe({
      next: (data) => {
        this.result.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(getErrorMessage(err, { 404: 'Transaction not found or could not be retrieved.' }));
        this.loading.set(false);
      },
    });
  }

  pivotAnalysis(txid: string): void {
    this.scanForm.patchValue({ txid });
    this.submit();
  }

  reset(): void {
    this.scanForm.reset({ txid: '' });
    this.result.set(null);
    this.error.set(null);
  }

  mainResult(result: AnalysisResultDto | null): AnalysisResultDto['results'][0] | null {
    if (!result) return null;
    if (result.mainResult) return result.mainResult;
    const target = result.results?.find((r) => r.isTargetTx);
    return (target ?? result.results?.[0] ?? null) as AnalysisResultDto['results'][0] | null;
  }

  // ── Gauge helpers ──
  /** SVG arc path for the risk gauge. 0 = left, 1 = right on a half circle */
  gaugePath(pct: number): string {
    const clamp = Math.max(0, Math.min(1, pct));
    const angle = Math.PI * (1 - clamp);
    const x = 100 + 80 * Math.cos(angle);
    const y = 100 - 80 * Math.sin(angle);
    const largeArc = clamp > 0.5 ? 1 : 0;
    return `M 20 100 A 80 80 0 ${largeArc} 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
  }

  gaugeColor(pct: number): string {
    if (pct >= 0.7) return '#ef4444';
    if (pct >= 0.4) return '#f59e0b';
    return '#22c55e';
  }

  // ── Model breakdown helpers ──
  modelEntries(result: AnalysisResultDto): { name: string; prob: number }[] {
    const mp = result.aiClassification?.modelProbabilities;
    if (!mp || Object.keys(mp).length === 0) return [];
    return Object.entries(mp).map(([name, prob]) => ({ name, prob }));
  }

  barColor(prob: number): string {
    if (prob >= 0.7) return 'bg-rose-500';
    if (prob >= 0.4) return 'bg-amber-500';
    return 'bg-emerald-500';
  }

  barColorHex(prob: number): string {
    if (prob >= 0.7) return '#ef4444';
    if (prob >= 0.4) return '#f59e0b';
    return '#22c55e';
  }

  // ── XAI helpers ──
  topFeatures(result: AnalysisResultDto) {
    return result.aiClassification?.explainability?.top_features ?? [];
  }

  neighborhood(result: AnalysisResultDto) {
    return result.aiClassification?.graph_data ?? { nodes: [], edges: [] };
  }
}
