import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { CommonModule } from '@angular/common';
import {AuthService} from '../../../core/auth/auth.service';

@Component({
  selector: 'app-user-profile-component',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, TranslateModule],
  templateUrl: './user-profile-component.html',
  styleUrl: './user-profile-component.scss' // I'll keep this if user already created it
})
export class UserProfileComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);

  userInfo = signal<{ name: string; email: string; createdAt?: string } | null>(null);

  loading = signal(false);
  successMessage = signal<string | null>(null);
  errorMessage = signal<string | null>(null);

  passwordForm = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(6)]],
    confirmNewPassword: ['', [Validators.required]]
  });

  ngOnInit(): void {
    const user = this.authService.getStoredUser();
    if (user) {
      this.userInfo.set(user);
    }
  }

  get f() {
    return this.passwordForm.controls;
  }

  submitPasswordChange(): void {
    this.successMessage.set(null);
    this.errorMessage.set(null);

    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }

    const { currentPassword, newPassword, confirmNewPassword } = this.passwordForm.getRawValue();

    if (newPassword !== confirmNewPassword) {
      this.errorMessage.set('DASHBOARD.PROFILE.PASSWORD_MISMATCH');
      return;
    }

    this.loading.set(true);

    this.authService.changePassword({ currentPassword, newPassword }).subscribe({
      next: () => {
        this.loading.set(false);
        this.successMessage.set('DASHBOARD.PROFILE.UPDATE_SUCCESS');
        this.passwordForm.reset();
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message || 'DASHBOARD.PROFILE.UPDATE_ERROR');
      }
    });
  }

  formatDate(iso?: string): string {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleDateString();
    } catch {
      return iso;
    }
  }
}
