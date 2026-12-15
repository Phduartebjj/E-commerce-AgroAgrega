import { Component, inject, signal } from '@angular/core';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import { RouterLink } from '@angular/router';
import { AuthApiService } from '@core/services/auth/auth-api.service';

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.html',
  styleUrl: './forgot-password.css',
  imports: [ReactiveFormsModule, RouterLink],
})
export class ForgotPassword {
  private readonly fb = inject(FormBuilder);
  private readonly authApi = inject(AuthApiService);

  readonly submitting = signal(false);
  readonly requestError = signal('');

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
    this.requestError.set('');

    if (this.submitting()) return;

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

    this.submitting.set(true);

    this.authApi.requestPasswordRecovery(email).subscribe({
      next: () => {
        this.submitting.set(false);
        this.submitted.set(true);
      },

      error: () => {
        this.submitting.set(false);
        this.requestError.set('Não foi possível processar sua solicitação agora. Tente novamente.');
      },
    });
  }
  onEmailInput(): void {
    this.emailError.set('');
    this.requestError.set('');
  }

  private sanitizeEmail(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, '');
  }

  private isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }
}
