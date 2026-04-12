import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { FormFieldComponent } from '../../../../shared/components/ui/form-field/form-field.component';
import { AuthButtonComponent } from '../../../../shared/components/ui/auth-button/auth-button.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { getErrorMessage } from '../../../../core/http/http-error.helper';
import { TranslateModule } from '@ngx-translate/core';

@Component({
  selector: 'app-register-form',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ReactiveFormsModule,
    FormFieldComponent,
    AuthButtonComponent,
    TranslateModule
  ],
  templateUrl: './register-form.html',
  // styleUrl: './register-form.scss',
})
export class RegisterForm {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  isLoading = false;
  errorMessage = '';

  passwordMatchValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
    const password = control.get('password');
    const confirmPassword = control.get('confirmPassword');

    if (password && confirmPassword && password.value !== confirmPassword.value) {
      confirmPassword.setErrors({ passwordMismatch: true });
      return { passwordMismatch: true };
    } else {
      // Clear error if they match (unless there are other errors)
      if (confirmPassword?.hasError('passwordMismatch')) {
        confirmPassword.setErrors(null);
      }
      return null;
    }
  };

  // Reactive Forms: FormGroup tracks the value and validity state of a group of FormControl instances.
  // We initialize it here with the controls we want to track.
  registerForm = new FormGroup({
    // FormControl: Tracks the value and validation status of an individual form control.
    // The first argument is the initial value (empty string here).
    // The second argument is an array of validators (sync).
    name: new FormControl('', [Validators.required, Validators.minLength(2)]),
    email: new FormControl('', [Validators.required, Validators.email]),
    password: new FormControl('', [Validators.required, Validators.minLength(8)]),
    confirmPassword: new FormControl('', [Validators.required])
  }, { validators: this.passwordMatchValidator }); // Cross-field validator applied to the group

  // Helper getter for easy access to form controls in the HTML template
  // e.g. instead of registerForm.get('name'), we can use f.name
  get f() { return this.registerForm.controls; }

  onSubmit() {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    const { name, email, password } = this.registerForm.getRawValue();
    if (!name || !email || !password) return;

    this.authService.register({ name, email, password }).subscribe({
      next: () => {
        this.isLoading = false;
        this.router.navigate(['/user/dashboard']);
      },
      error: (err) => {
        this.isLoading = false;
        this.errorMessage = getErrorMessage(err, {
          409: 'User with this email already exists.',
          400: 'Invalid input. Please check the form.',
        });
      },
    });
  }
}
