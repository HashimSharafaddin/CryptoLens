import { Component, inject, signal, OnInit, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { DashboardApiService } from '../../../core/dashboard/dashboard-api.service';
import type { AnalysisHistoryItemDto } from '../../../core/dashboard/dashboard-api.models';

/**
 * HistoryComponent: "Analysis History Tracking" from the PDF – list of past TXID analyses.
 * Loads data via DashboardApiService.getHistory() (GET /analyses/history). Optional
 * Reactive Form for filters (e.g. classification) so we can add query params when backend supports them.
 * Table shows TXID, date, classification, risk score. Backend-ready for NestJS.
 */
@Component({
  selector: 'app-history-component',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslateModule],
  templateUrl: './history-component.html',
  styleUrl: './history-component.scss',
})
export class HistoryComponent implements OnInit {
  private readonly dashboardApi = inject(DashboardApiService);
  private readonly platformId = inject(PLATFORM_ID);

  /** Optional filters form – extend with classification, date range when backend supports it. */
  filterForm = inject(FormBuilder).nonNullable.group({
    classification: [''] as [''] | ['licit'] | ['illicit'],
  });

  items = signal<AnalysisHistoryItemDto[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  ngOnInit(): void {
    // Skip API calls during SSR pre-rendering (server has no access to localhost:3000)
    if (isPlatformBrowser(this.platformId)) {
      this.loadHistory();
    } else {
      this.loading.set(false);
    }
  }

  private loadHistory(): void {
    this.loading.set(true);
    this.error.set(null);
    this.dashboardApi.getHistory({ page: 1, pageSize: 50 }).subscribe({
      next: (res) => {
        this.items.set(res.items ?? []);
        this.loading.set(false);
      },
      error: (err) => {
        this.items.set([]);
        this.error.set(err?.message ?? 'Could not load history');
        this.loading.set(false);
      },
    });
  }

  refresh(): void {
    this.loadHistory();
  }

  /** Format ISO date for display. */
  formatDate(iso: string): string {
    try {
      const d = new Date(iso);
      return d.toLocaleString();
    } catch {
      return iso;
    }
  }
}
