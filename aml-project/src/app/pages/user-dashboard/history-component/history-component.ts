import { Component, inject, signal, OnInit, PLATFORM_ID, computed } from '@angular/core';
import { isPlatformBrowser, CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { DashboardApiService } from '../../../core/dashboard/dashboard-api.service';
import type { AnalysisHistoryItemDto } from '../../../core/dashboard/dashboard-api.models';

@Component({
  selector: 'app-history-component',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink, TranslateModule],
  templateUrl: './history-component.html',
  styleUrl: './history-component.scss',
})
export class HistoryComponent implements OnInit {
  private readonly dashboardApi = inject(DashboardApiService);
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly Math = Math;

  items = signal<AnalysisHistoryItemDto[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  // Search and Pagination states
  searchQuery = signal('');
  currentPage = signal(1);
  pageSize = 10;

  // 1. Filter items based on search query
  filteredItems = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const all = this.items();
    if (!query) return all;
    return all.filter(item => 
      item.txid.toLowerCase().includes(query) || 
      item.status.toLowerCase().includes(query) ||
      (item.prediction || '').toLowerCase().includes(query)
    );
  });

  // 2. Paginate the filtered items
  paginatedItems = computed(() => {
    const start = (this.currentPage() - 1) * this.pageSize;
    return this.filteredItems().slice(start, start + this.pageSize);
  });

  // 3. Total pages calculation
  totalPages = computed(() => {
    return Math.ceil(this.filteredItems().length / this.pageSize) || 1;
  });

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId)) {
      this.loadHistory();
    } else {
      this.loading.set(false);
    }
  }

  private loadHistory(): void {
    this.loading.set(true);
    this.error.set(null);
    // Fetch a larger set to allow client-side search/pagination for now (or update backend for server-side)
    this.dashboardApi.getHistory({ page: 1, pageSize: 200 }).subscribe({
      next: (res) => {
        this.items.set(res.items ?? []);
        this.loading.set(false);
        this.currentPage.set(1);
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

  nextPage(): void {
    if (this.currentPage() < this.totalPages()) {
      this.currentPage.update(p => p + 1);
    }
  }

  prevPage(): void {
    if (this.currentPage() > 1) {
      this.currentPage.update(p => p - 1);
    }
  }

  onSearchChange(): void {
    this.currentPage.set(1);
  }

  formatDate(iso: string): string {
    try {
      const d = new Date(iso);
      return d.toLocaleString();
    } catch {
      return iso;
    }
  }
}
