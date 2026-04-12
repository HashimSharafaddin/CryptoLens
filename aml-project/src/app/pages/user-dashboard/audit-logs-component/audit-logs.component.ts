import { Component, inject, signal, OnInit } from '@angular/core';
import { DashboardApiService } from '../../../core/dashboard/dashboard-api.service';
import type { AuditLogDto } from '../../../core/dashboard/dashboard-api.models';

import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'app-audit-logs-component',
  standalone: true,
  imports: [TranslateModule],
  templateUrl: './audit-logs.component.html',
})
export class AuditLogsComponent implements OnInit {
  private readonly dashboardApi = inject(DashboardApiService);

  items = signal<AuditLogDto[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.loading.set(true);
    this.dashboardApi.getAuditLogs().subscribe({
      next: (data) => {
        this.items.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.message || 'Could not load audit logs');
        this.loading.set(false);
      }
    });
  }

  formatDate(iso: string) {
    return new Date(iso).toLocaleString();
  }
}
