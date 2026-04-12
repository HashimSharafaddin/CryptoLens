import { Component, inject, signal, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DashboardApiService } from '../../../core/dashboard/dashboard-api.service';
import type { WatchlistDto } from '../../../core/dashboard/dashboard-api.models';

import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'app-watchlists-component',
  standalone: true,
  imports: [ReactiveFormsModule, TranslateModule],
  templateUrl: './watchlists.component.html',
})
export class WatchlistsComponent implements OnInit {
  private readonly dashboardApi = inject(DashboardApiService);
  private readonly fb = inject(FormBuilder);

  items = signal<WatchlistDto[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  form = this.fb.nonNullable.group({
    address: ['', [Validators.required]],
    entityType: ['wallet' as 'wallet' | 'transaction', [Validators.required]],
    status: ['blacklisted' as 'blacklisted' | 'whitelisted', [Validators.required]],
    reason: [''],
  });

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.loading.set(true);
    this.dashboardApi.getWatchlists().subscribe({
      next: (data) => {
        this.items.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.message || 'Could not load watchlists');
        this.loading.set(false);
      }
    });
  }

  submit() {
    if (this.form.invalid) return;
    this.dashboardApi.createWatchlist(this.form.getRawValue()).subscribe({
      next: () => {
        this.form.reset({ entityType: 'wallet', status: 'blacklisted' });
        this.loadData();
      },
      error: (err) => alert('Error: ' + err.message),
    });
  }

  remove(id: number) {
    if (confirm('Are you sure you want to remove this from the watchlist?')) {
      this.dashboardApi.deleteWatchlist(id).subscribe({
        next: () => this.loadData(),
        error: (err) => alert('Error: ' + err.message),
      });
    }
  }

  formatDate(iso: string) {
    return new Date(iso).toLocaleString();
  }
}
