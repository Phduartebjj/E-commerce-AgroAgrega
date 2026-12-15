declare const google: any;

import {
  Component,
  inject,
  signal,
  PLATFORM_ID,
  NgZone,
  AfterViewInit,
  ViewChild,
  ElementRef,
  DestroyRef,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthApiService } from '@core/services/auth/auth-api.service';

import { Auth } from '@core/services/auth/auth.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
  styleUrl: './login.css',
  imports: [RouterLink, ReactiveFormsModule],
})
export class Login implements AfterViewInit {
  private readonly authApi = inject(AuthApiService);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  readonly googleUnavailable = signal(false);

  readonly showPassword = signal(false);

  readonly emailError = signal('');
  readonly passwordError = signal('');
  readonly loginError = signal('');

  readonly loginForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],

    password: ['', Validators.required],

    remember: [true],
  });

  get passwordValue(): string {
    return this.loginForm.controls.password.value;
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;

    const script = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    const initialize = () => this.initGoogleLogin();
    const unavailable = () => this.googleUnavailable.set(true);
    script?.addEventListener('load', initialize);
    script?.addEventListener('error', unavailable);
    const timer = setTimeout(initialize);
    const timeout = setTimeout(() => {
      if (typeof google === 'undefined' || !google.accounts?.id) unavailable();
    }, 5000);
    this.destroyRef.onDestroy(() => {
      clearTimeout(timer);
      clearTimeout(timeout);
      script?.removeEventListener('load', initialize);
      script?.removeEventListener('error', unavailable);
    });
  }

  private initGoogleLogin(): void {
    const googleButton = document.getElementById('google-btn');

    if (!googleButton) {
      console.error('#google-btn não encontrado');
      return;
    }

    if (typeof google === 'undefined' || !google.accounts?.id) {
      return;
    }
    this.googleUnavailable.set(false);

    google.accounts.id.initialize({
      client_id: '740887151146-vhcosdbujqt0iigquqecnj9b1b94pnl3.apps.googleusercontent.com',
      callback: (response: any) => {
        this.ngZone.run(() => {
          this.handleGoogleLogin(response);
        });
      },
    });

    googleButton.innerHTML = '';

    google.accounts.id.renderButton(googleButton, {
      theme: 'outline',
      size: 'large',
      text: 'signin_with',
      shape: 'rectangular',
      width: Math.min(400, googleButton.clientWidth || 320),
      locale: 'pt-BR',
    });
  }

  private handleGoogleLogin(response: { credential?: string }): void {
    const credential = response?.credential;

    if (!credential) {
      this.loginError.set('Não foi possível realizar o login com o Google.');
      return;
    }

    this.loginError.set('');

    this.authApi.loginWithGoogle(credential).subscribe({
      next: (response) => {
        const { accessToken, user } = response.data;

        if (!accessToken || !user) {
          this.loginError.set('A API retornou uma resposta de autenticação inválida.');
          return;
        }

        this.auth.setApiSession(accessToken, user, this.loginForm.controls.remember.value);

        this.router.navigateByUrl(this.lastUrl() || '/');
      },

      error: (error: unknown) => {
        const apiError = error as {
          error?: {
            error?: {
              message?: string;
            };
          };
        };

        this.loginError.set(
          apiError.error?.error?.message ||
          'Não foi possível realizar o login com o Google. Tente novamente.',
        );
      },
    });
  }

  onSubmit(event: SubmitEvent): void {
    event.preventDefault();

    this.clearErrors();

    const email = this.sanitizeEmail(this.loginForm.controls.email.value);

    const password = this.sanitizePassword(this.loginForm.controls.password.value);

    this.loginForm.controls.email.setValue(email);
    this.loginForm.controls.password.setValue(password);

    if (!email) {
      this.emailError.set('Informe seu e-mail.');
      return;
    }

    if (!this.isValidEmail(email)) {
      this.emailError.set('Informe um e-mail válido.');
      return;
    }

    if (!password) {
      this.passwordError.set('Informe sua senha.');
      return;
    }

    this.authApi.login(email, password).subscribe({
      next: (response) => {
        const { accessToken, user } = response.data;
        this.auth.setApiSession(accessToken, user, this.loginForm.controls.remember.value);
        this.router.navigateByUrl(this.lastUrl() || '/');
      },
      error: (error: unknown) => {
        const apiError = error as {
          error?: {
            error?: {
              message?: string;
            };
          };
        };

        this.loginError.set(
          apiError.error?.error?.message ||
          'E-mail ou senha inválidos. Tente novamente.',
        );
      }
    });
  }

  togglePassword(): void {
    if (!this.passwordValue.length) {
      this.showPassword.set(false);
      return;
    }

    this.showPassword.update((value) => !value);
  }

  onPasswordInput(): void {
    this.passwordError.set('');
    this.loginError.set('');

    if (!this.passwordValue.length) {
      this.showPassword.set(false);
    }
  }

  clearErrors(): void {
    this.emailError.set('');
    this.passwordError.set('');
    this.loginError.set('');
  }

  private lastUrl(): string {
    const queryString = this.router.url.split('?')[1] ?? '';

    const params = new URLSearchParams(queryString);

    return params.get('returnUrl') ?? '';
  }

  private sanitizeEmail(value: string): string {
    return value.trim().toLowerCase().replace(/\s+/g, '');
  }

  private sanitizePassword(value: string): string {
    return value.trim();
  }

  private isValidEmail(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }
}
