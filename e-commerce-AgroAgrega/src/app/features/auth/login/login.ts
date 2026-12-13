import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  Component,
  DestroyRef,
  inject,
  NgZone,
  PLATFORM_ID,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { Auth } from '@core/services/auth/auth.service';
import { GoogleAuthService } from '@core/services/auth/google-auth.service';

import { environment } from '../../../../environments/environment';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleRenderButtonOptions {
  theme: 'outline';
  size: 'large';
  text: 'signin_with';
  shape: 'rectangular';
  width: number;
  locale: string;
}

interface GoogleIdentityApi {
  initialize(options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
  }): void;

  renderButton(element: HTMLElement, options: GoogleRenderButtonOptions): void;
}

interface GoogleIdentityServices {
  accounts?: {
    id?: GoogleIdentityApi;
  };
}

declare const google: GoogleIdentityServices | undefined;

@Component({
  selector: 'app-login',
  templateUrl: './login.html',
  styleUrl: './login.css',
  imports: [RouterLink, ReactiveFormsModule],
})
export class Login implements AfterViewInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(Auth);
  private readonly googleAuth = inject(GoogleAuthService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private googleInitialized = false;

  readonly googleLoading = signal(false);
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
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const script = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );

    const initialize = () => this.initGoogleLogin();
    const unavailable = () => this.googleUnavailable.set(true);

    script?.addEventListener('load', initialize);
    script?.addEventListener('error', unavailable);

    const timer = setTimeout(initialize);

    const timeout = setTimeout(() => {
      if (typeof google === 'undefined' || !google.accounts?.id) {
        unavailable();
      }
    }, 5000);

    this.destroyRef.onDestroy(() => {
      clearTimeout(timer);
      clearTimeout(timeout);

      script?.removeEventListener('load', initialize);
      script?.removeEventListener('error', unavailable);
    });
  }

  private initGoogleLogin(): void {
    if (this.googleInitialized) {
      return;
    }

    const googleButton = document.getElementById('google-btn');

    if (!googleButton) {
      console.error('#google-btn não encontrado.');
      return;
    }

    const googleIdentity = typeof google === 'undefined' ? undefined : google.accounts?.id;

    if (!googleIdentity) {
      return;
    }

    this.googleUnavailable.set(false);

    googleIdentity.initialize({
      client_id: environment.googleClientId,
      callback: (response: GoogleCredentialResponse) => {
        this.ngZone.run(() => {
          this.handleGoogleLogin(response);
        });
      },
    });

    googleButton.innerHTML = '';

    googleIdentity.renderButton(googleButton, {
      theme: 'outline',
      size: 'large',
      text: 'signin_with',
      shape: 'rectangular',
      width: Math.min(400, googleButton.clientWidth || 320),
      locale: 'pt-BR',
    });

    this.googleInitialized = true;
  }

  private handleGoogleLogin(response: GoogleCredentialResponse): void {
    const credential = response?.credential;

    if (!credential) {
      console.error('Google não retornou o credential.');

      this.loginError.set('Não foi possível realizar o login com o Google.');

      return;
    }

    if (this.googleLoading()) {
      return;
    }

    this.clearErrors();
    this.googleLoading.set(true);

    this.googleAuth
      .login(credential)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.googleLoading.set(false)),
      )
      .subscribe({
        next: ({ data }) => {
          try {
            this.auth.loginWithApiSession(data);

            void this.router.navigateByUrl(this.lastUrl() || '/');
          } catch (error) {
            console.error('Erro ao armazenar a sessão do Google:', error);

            this.loginError.set('Não foi possível concluir sua autenticação.');
          }
        },
        error: (error: unknown) => {
          console.error('Erro ao autenticar com Google:', error);

          this.loginError.set(
            'Não foi possível entrar com o Google. Verifique sua conexão e tente novamente.',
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

    const authenticated = this.auth.login(email, password);

    if (!authenticated) {
      this.loginError.set('E-mail ou senha inválidos.');
      return;
    }

    void this.router.navigateByUrl(this.lastUrl() || '/');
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
