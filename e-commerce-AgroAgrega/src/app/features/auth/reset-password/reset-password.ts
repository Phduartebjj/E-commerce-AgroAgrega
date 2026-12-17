import { Location } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { AuthApiService } from '@core/services/auth/auth-api.service';
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  STRONG_PASSWORD_ERROR,
  STRONG_PASSWORD_PATTERN,
} from '@core/utils/password-validation';

@Component({
  selector: 'app-reset-password',
  imports: [
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.css',
})
export class ResetPassword {
  private readonly fb = inject(FormBuilder);
  private readonly authApi = inject(AuthApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly resetToken = this.consumeTokenFromFragment();

  readonly showPassword = signal(false);
  readonly showPasswordConfirmation = signal(false);
  readonly submitted = signal(false);
  readonly submitting = signal(false);

  readonly passwordError = signal('');
  readonly passwordConfirmationError = signal('');
  readonly resetError = signal('');

  readonly resetForm = this.fb.nonNullable.group({
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(PASSWORD_MIN_LENGTH),
        Validators.maxLength(PASSWORD_MAX_LENGTH),
        Validators.pattern(STRONG_PASSWORD_PATTERN),
      ],
    ],

    passwordConfirmation: [
      '',
      [
        Validators.required,
      ],
    ],
  });

  get password(): string {
    return this.resetForm.controls.password.value;
  }

  get passwordConfirmation(): string {
    return this.resetForm.controls.passwordConfirmation.value;
  }

  get passwordsMatch(): boolean {
    return this.password === this.passwordConfirmation;
  }

  onSubmit(event: SubmitEvent): void {
    event.preventDefault();
    this.clearErrors();

    if (this.submitting()) {
      return;
    }

    const password = this.password;
    const passwordConfirmation = this.passwordConfirmation;

    if (!password) {
      this.passwordError.set('Informe uma nova senha.');
      return;
    }

    if (password.length < 8) {
      this.passwordError.set(
        'A senha deve ter pelo menos 8 caracteres.',
      );
      return;
    }

    if (password.length > 72) {
      this.passwordError.set(
        'A senha deve ter no máximo 72 caracteres.',
      );
      return;
    }

    if (this.resetForm.controls.password.hasError('pattern')) {
      this.passwordError.set(STRONG_PASSWORD_ERROR);
      return;
    }

    if (!passwordConfirmation) {
      this.passwordConfirmationError.set('Confirme sua senha.');
      return;
    }

    if (!this.passwordsMatch) {
      this.passwordConfirmationError.set(
        'As senhas precisam ser iguais.',
      );
      return;
    }

    const token = this.resetToken;

    if (!/^[a-f0-9]{64}$/.test(token)) {
      this.resetError.set(
        'Link de recuperação inválido ou incompleto. Solicite uma nova recuperação de senha.',
      );
      return;
    }

    this.submitting.set(true);

    this.authApi.resetPassword(token, password).subscribe({
      next: () => {
        this.submitting.set(false);
        this.submitted.set(true);
      },
      error: () => {
        this.submitting.set(false);
        this.resetError.set(
          'Não foi possível redefinir a senha. O link pode ter expirado ou já ter sido utilizado. Solicite uma nova recuperação.',
        );
      },
    });
  }

  onPasswordInput(): void {
    this.passwordError.set('');
    this.resetError.set('');
  }

  onPasswordConfirmationInput(): void {
    this.passwordConfirmationError.set('');
    this.resetError.set('');
  }

  togglePassword(): void {
    this.showPassword.update(value => !value);
  }

  togglePasswordConfirmation(): void {
    this.showPasswordConfirmation.update(value => !value);
  }

  clearErrors(): void {
    this.passwordError.set('');
    this.passwordConfirmationError.set('');
    this.resetError.set('');
  }

  private consumeTokenFromFragment(): string {
    const fragment = this.route.snapshot.fragment ?? '';
    const params = new URLSearchParams(fragment);
    const token = params.get('token') ?? '';

    if (params.has('token')) {
      this.location.replaceState(this.location.path(false));
    }

    return token;
  }
}
