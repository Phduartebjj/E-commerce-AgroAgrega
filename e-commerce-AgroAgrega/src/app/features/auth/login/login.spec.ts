import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Auth } from '@core/services/auth/auth.service';
import { GoogleAuthService } from '@core/services/auth/google-auth.service';

import { Login } from './login';

// Verifica a validação do formulário e os fluxos de autenticação.
describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;

  const authMock = {
    login: vi.fn(),
    loginWithApiSession: vi.fn(),
  };

  const googleAuthMock = {
    login: vi.fn(),
  };

  beforeEach(async () => {
    authMock.login.mockReset();
    authMock.loginWithApiSession.mockReset();
    googleAuthMock.login.mockReset();

    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: authMock },
        { provide: GoogleAuthService, useValue: googleAuthMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;

    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('deve validar email e senha antes de autenticar', () => {
    const event = {
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent;

    component.onSubmit(event);

    expect(component.emailError()).toBe('Informe seu e-mail.');

    component.loginForm.controls.email.setValue('email-invalido');
    component.onSubmit(event);

    expect(component.emailError()).toBe('Informe um e-mail válido.');

    component.loginForm.controls.email.setValue('cliente@example.com');
    component.onSubmit(event);

    expect(component.passwordError()).toBe('Informe sua senha.');
  });

  it('deve sanitizar dados e exibir erro quando o login tradicional falhar', () => {
    authMock.login.mockReturnValue(false);

    const event = {
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent;

    component.loginForm.setValue({
      email: ' Cliente @Example.com ',
      password: ' senha ',
      remember: true,
    });

    component.onSubmit(event);

    expect(authMock.login).toHaveBeenCalledWith('cliente@example.com', 'senha');

    expect(component.loginError()).toBe('E-mail ou senha inválidos.');

    component.togglePassword();

    expect(component.showPassword()).toBe(true);

    component.onPasswordInput();

    expect(component.loginError()).toBe('');
  });

  it('deve alternar senha somente quando houver valor e limpar erros', () => {
    component.togglePassword();

    expect(component.showPassword()).toBe(false);

    component.loginError.set('erro');
    component.passwordError.set('erro');

    component.clearErrors();

    expect(component.loginError()).toBe('');
    expect(component.passwordError()).toBe('');
  });

  it('deve autenticar pelo Google e armazenar a sessão retornada pela API', () => {
    const session = {
      accessToken: 'backend-jwt-example',
      user: {
        id: 'google-user-1',
        name: 'Ana Silva',
        email: 'ana@example.com',
        role: 'CUSTOMER',
      },
    };

    googleAuthMock.login.mockReturnValue(
      of({
        success: true as const,
        data: session,
      }),
    );

    const router = TestBed.inject(Router);

    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const handler = (
      component as unknown as {
        handleGoogleLogin: (response: { credential?: string }) => void;
      }
    ).handleGoogleLogin;

    handler.call(component, {
      credential: 'google-original-id-token',
    });

    expect(googleAuthMock.login).toHaveBeenCalledWith('google-original-id-token');

    expect(authMock.loginWithApiSession).toHaveBeenCalledWith(session);

    expect(navigateSpy).toHaveBeenCalledWith('/');

    expect(component.googleLoading()).toBe(false);
  });

  it('deve exibir erro quando o backend rejeitar a autenticação Google', () => {
    googleAuthMock.login.mockReturnValue(throwError(() => new Error('Credencial inválida')));

    const handler = (
      component as unknown as {
        handleGoogleLogin: (response: { credential?: string }) => void;
      }
    ).handleGoogleLogin;

    handler.call(component, {
      credential: 'invalid-google-token',
    });

    expect(googleAuthMock.login).toHaveBeenCalledWith('invalid-google-token');

    expect(authMock.loginWithApiSession).not.toHaveBeenCalled();

    expect(component.loginError()).toContain('Não foi possível entrar com o Google');

    expect(component.googleLoading()).toBe(false);
  });
});
