import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormFieldComponent } from '../../../../shared/components/ui/form-field/form-field.component';
import { AuthButtonComponent } from '../../../../shared/components/ui/auth-button/auth-button.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { getErrorMessage } from '../../../../core/http/http-error.helper';
import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'login-form',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ReactiveFormsModule,
    FormFieldComponent,
    AuthButtonComponent,
    TranslateModule
  ],
  templateUrl: './login-form.html',
  styleUrl: './login-form.scss',
})
export class LoginForm {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  isLoading = false;
  errorMessage = '';

  loginForm = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email]),
    password: new FormControl('', [Validators.required, Validators.minLength(6)]),
  });

  // Helper to access form controls in template easily
  get f() { return this.loginForm.controls; }

  onSubmit() {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    const { email, password } = this.loginForm.getRawValue();
    if (!email || !password) return;

    this.authService.login({ email, password }).subscribe({
      next: () => {
        this.isLoading = false;
        this.router.navigate(['/user/dashboard']);
      },
      error: (err) => {
        this.isLoading = false;
        this.errorMessage = getErrorMessage(err, { 401: 'Invalid email or password.' });
      },
    });
  }
}

