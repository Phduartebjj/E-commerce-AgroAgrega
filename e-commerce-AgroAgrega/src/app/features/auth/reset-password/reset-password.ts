import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { PasswordRecoveryService } from '@core/services/auth/password-recovery.service';

@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.css',
})
export class ResetPassword {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly passwordRecovery = inject(PasswordRecoveryService);

  readonly showPassword = signal(false);
  readonly showPasswordConfirmation = signal(false);
  readonly submitted = signal(false);
  readonly isSubmitting = signal(false);

  readonly passwordError = signal('');
  readonly passwordConfirmationError = signal('');
  readonly resetError = signal('');

  readonly resetForm = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
    passwordConfirmation: ['', [Validators.required]],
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

    if (this.isSubmitting()) {
      return;
    }

    const password = this.password;
    const passwordConfirmation = this.passwordConfirmation;

    if (!password) {
      this.passwordError.set('Informe uma nova senha.');
      return;
    }

    if (password.length < 8) {
      this.passwordError.set('A senha deve ter pelo menos 8 caracteres.');
      return;
    }

    if (password.length > 72) {
      this.passwordError.set('A senha deve ter no máximo 72 caracteres.');
      return;
    }

    if (!passwordConfirmation) {
      this.passwordConfirmationError.set('Confirme sua senha.');
      return;
    }

    if (!this.passwordsMatch) {
      this.passwordConfirmationError.set('As senhas precisam ser iguais.');
      return;
    }

    const token = this.getToken();

    if (!/^[a-f0-9]{64}$/.test(token)) {
      this.resetError.set('O link de recuperação é inválido ou expirou. Solicite um novo link.');
      return;
    }

    this.isSubmitting.set(true);

    this.passwordRecovery.resetPassword(token, password).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.submitted.set(true);
      },
      error: () => {
        this.isSubmitting.set(false);
        this.resetError.set(
          'Não foi possível redefinir sua senha. O link pode ter expirado ou já ter sido utilizado. Solicite um novo link.',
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
    this.showPassword.update((value) => !value);
  }

  togglePasswordConfirmation(): void {
    this.showPasswordConfirmation.update((value) => !value);
  }

  clearErrors(): void {
    this.passwordError.set('');
    this.passwordConfirmationError.set('');
    this.resetError.set('');
  }

  private getToken(): string {
    return this.route.snapshot.queryParamMap.get('token')?.trim() ?? '';
  }
}
