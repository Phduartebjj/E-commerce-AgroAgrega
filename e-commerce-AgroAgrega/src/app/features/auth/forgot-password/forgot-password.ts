import { Component, inject, signal } from '@angular/core';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { RouterLink } from '@angular/router';

import { PasswordRecoveryService } from '@core/services/auth/password-recovery.service';

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
  imports: [ReactiveFormsModule, RouterLink],
})
export class ForgotPassword {
  private readonly passwordRecovery = inject(PasswordRecoveryService);

  readonly isSubmitting = signal(false);
  readonly submitError = signal('');

  private readonly fb = inject(FormBuilder);

  readonly submitted = signal(false);
  readonly emailError = signal('');

  readonly forgotPasswordForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  get email(): string {
    return this.forgotPasswordForm.controls.email.value;
  }

  onSubmit(event: SubmitEvent): void {
    event.preventDefault();

    this.emailError.set('');
    this.submitError.set('');

    const email = this.sanitizeEmail(this.email);

    this.forgotPasswordForm.controls.email.setValue(email);

    if (!email) {
      this.emailError.set('Informe seu e-mail.');
      return;
    }

    if (!this.isValidEmail(email)) {
      this.emailError.set('Informe um e-mail válido.');
      return;
    }

    if (this.isSubmitting()) {
      return;
    }

    this.isSubmitting.set(true);

    this.passwordRecovery.requestPasswordReset(email).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.submitted.set(true);
      },
      error: () => {
        this.isSubmitting.set(false);
        this.submitError.set('Não foi possível solicitar a recuperação agora. Tente novamente.');
      },
    });
  }

  onEmailInput(): void {
    this.emailError.set('');
    this.submitError.set('');
  }

  private sanitizeEmail(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, '');
  }

  private isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }
}
