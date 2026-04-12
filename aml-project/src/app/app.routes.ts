import { Routes } from '@angular/router';
import { LoginPage } from './pages/auth/login/login';
import { Welcome } from './pages/welcome/welcome';
import { RegisterPage } from './pages/auth/register/register-page';
import { DashboardLayout } from './pages/user-dashboard/dashboard-layout/dashboard-layout';
import { OverviewComponent } from './pages/user-dashboard/overview-component/overview-component';
import { ScanToolComponent } from './pages/user-dashboard/scan-tool-component/scan-tool-component';
import { HistoryComponent } from './pages/user-dashboard/history-component/history-component';
import { TransactionsUploadComponent } from './pages/user-dashboard/transactions-upload-component/transactions-upload-component';
import { authGuard } from './core/auth/auth.guard';
import { UserProfileComponent } from './pages/user-dashboard/user-profile-component/user-profile-component';
import { WatchlistsComponent } from './pages/user-dashboard/watchlists-component/watchlists.component';
import { AuditLogsComponent } from './pages/user-dashboard/audit-logs-component/audit-logs.component';

export const routes: Routes = [
  { path: '', component: Welcome },
  { path: 'auth/login', component: LoginPage },
  { path: 'auth/register', component: RegisterPage },
  {
    path: 'user/dashboard',
    component: DashboardLayout,
    canActivate: [authGuard],
    children: [
      { path: 'overview', component: OverviewComponent },
      { path: 'scan', component: ScanToolComponent },
      { path: 'upload', component: TransactionsUploadComponent },
      { path: 'history', component: HistoryComponent },
      { path: 'profile', component: UserProfileComponent },
      { path: 'watchlists', component: WatchlistsComponent },
      { path: 'audit-logs', component: AuditLogsComponent },
      { path: '', redirectTo: 'overview', pathMatch: 'full' }
    ]
  }



];
