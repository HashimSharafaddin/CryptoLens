import { Component, inject, signal, OnInit } from '@angular/core';
import { trigger, transition, style, animate, query, stagger } from '@angular/animations';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DashboardApiService } from '../../../core/dashboard/dashboard-api.service';
import type { DashboardStatsDto } from '../../../core/dashboard/dashboard-api.models';
import { CommonModule } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'app-overview-component',
  standalone: true,
  imports: [TranslateModule, CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './overview-component.html',
  styleUrl: './overview-component.scss',
  animations: [
    trigger('pageEnter', [
      transition(':enter', [
        style({ opacity: 0 }),
        animate('350ms ease-out', style({ opacity: 1 })),
      ]),
    ]),
    trigger('cardStagger', [
      transition(':enter', [
        query('.stat-card', [
          style({ opacity: 0, transform: 'translateY(12px)' }),
          stagger(80, [
            animate('350ms cubic-bezier(0.22, 1, 0.36, 1)', style({ opacity: 1, transform: 'translateY(0)' })),
          ]),
        ], { optional: true }),
      ]),
    ]),
  ],
})
export class OverviewComponent implements OnInit {
  private readonly dashboardApi = inject(DashboardApiService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  stats = signal<DashboardStatsDto | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);

  quickScanForm = this.fb.group({
    txid: ['', [Validators.required, Validators.minLength(64), Validators.maxLength(64), Validators.pattern(/^[a-fA-F0-9]+$/)]]
  });

  private readonly fallbackStats: DashboardStatsDto = {
    totalAnalyses: 0,
    licitCount: 0,
    illicitCount: 0,
    pendingAlerts: 0,
    scannedSingleToday: 0,
    scannedBatchToday: 0,
    systemConfidence: 0,
    chartData: [],
    recentHistory: []
  };

  ngOnInit(): void {
    this.loadStats();
  }

  private loadStats(): void {
    this.loading.set(true);
    this.error.set(null);
    this.dashboardApi.getStats().subscribe({
      next: (data) => {
        this.stats.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.stats.set(this.fallbackStats);
        this.error.set(err?.message ?? 'Could not load stats');
        this.loading.set(false);
      },
    });
  }

  currentStats(): DashboardStatsDto {
    return this.stats() ?? this.fallbackStats;
  }

  doQuickScan() {
    if (this.quickScanForm.invalid) return;
    const val = this.quickScanForm.getRawValue().txid;
    if (val) {
      // route to scan tool and optionally pass it via query params
      this.router.navigate(['/user/dashboard/scan'], { queryParams: { txid: val } });
    }
  }

  formatDate(iso: string) {
    if(!iso) return '';
    const d = new Date(iso);
    return `${d.getHours()}:${d.getMinutes().toString().padStart(2, '0')}`;
  }

  // Calculate highest volume in chartData to scale CSS bars appropriately
  get maxChartVolume(): number {
    const data = this.currentStats().chartData;
    if (!data || data.length === 0) return 1;
    let max = 0;
    for (const d of data) {
      if (d.licit + d.illicit > max) max = d.licit + d.illicit;
    }
    return max;
  }
}
