import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '@core/services/auth/auth.service';

import { Login } from './login';
import { of, throwError } from 'rxjs';
import { AuthApiService } from '@core/services/auth/auth-api.service';

// Verifica a validação do formulário e o fluxo de autenticação do login.
describe('Login', () => {
  let component: Login;
  let fixture: ComponentFixture<Login>;
  const authMock = {
    setApiSession: vi.fn(),
  };

  const authApiMock = {
    loginWithGoogle: vi.fn(),
    login: vi.fn(),
  };

  const apiUser = {
    id: 'user-1',
    name: 'Cliente API',
    email: 'cliente@example.com',
    role: 'USER' as const,
    avatarPreset: 'farmer',
  };

  beforeEach(async () => {
    authMock.setApiSession.mockReset();
    authApiMock.loginWithGoogle.mockReset();
    authApiMock.login.mockReset();
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: authMock },
        { provide: AuthApiService, useValue: authApiMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Login);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('deve autenticar pelo Google utilizando a API', () => {
    const user = {
      id: 'user-1',
      name: 'Cliente API',
      email: 'cliente@example.com',
      role: 'USER' as const,
      avatarPreset: 'farmer',
    };

    authApiMock.loginWithGoogle.mockReturnValue(
      of({
        success: true,
        data: {
          accessToken: 'api-access-token',
          user,
        },
      }),
    );

    const handler = component as unknown as {
      handleGoogleLogin: (response: { credential?: string }) => void;
    };

    handler.handleGoogleLogin({
      credential: 'google-id-token',
    });

    expect(authApiMock.loginWithGoogle).toHaveBeenCalledWith('google-id-token');

    expect(authMock.setApiSession).toHaveBeenCalledWith('api-access-token', user, true);
  });

  it('deve rejeitar uma resposta Google sem credential', () => {
    const handler = component as unknown as {
      handleGoogleLogin: (response: { credential?: string }) => void;
    };

    handler.handleGoogleLogin({});

    expect(authApiMock.loginWithGoogle).not.toHaveBeenCalled();

    expect(component.loginError()).toBe('Não foi possível realizar o login com o Google.');
  });

  it('deve exibir o erro retornado pela API no login Google', () => {
    authApiMock.loginWithGoogle.mockReturnValue(
      throwError(() => ({
        error: {
          error: {
            message: 'Credencial Google inválida.',
          },
        },
      })),
    );

    const handler = component as unknown as {
      handleGoogleLogin: (response: { credential?: string }) => void;
    };

    handler.handleGoogleLogin({
      credential: 'invalid-google-token',
    });

    expect(component.loginError()).toBe('Credencial Google inválida.');

    expect(authMock.setApiSession).not.toHaveBeenCalled();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('deve validar email e senha antes de autenticar', () => {
    const event = { preventDefault: vi.fn() } as unknown as SubmitEvent;
    component.onSubmit(event);
    expect(component.emailError()).toBe('Informe seu e-mail.');

    component.loginForm.controls.email.setValue('email-invalido');
    component.onSubmit(event);
    expect(component.emailError()).toBe('Informe um e-mail válido.');

    component.loginForm.controls.email.setValue('cliente@example.com');
    component.onSubmit(event);
    expect(component.passwordError()).toBe('Informe sua senha.');
  });

  it('deve sanitizar dados e exibir o erro retornado pela API', () => {
    authApiMock.login.mockReturnValue(
      throwError(() => ({ error: { error: { message: 'Credenciais inválidas.' } } })),
    );
    const event = { preventDefault: vi.fn() } as unknown as SubmitEvent;
    component.loginForm.setValue({
      email: ' Cliente @Example.com ',
      password: ' senha ',
      remember: true,
    });

    component.onSubmit(event);
    expect(authApiMock.login).toHaveBeenCalledWith('cliente@example.com', 'senha');
    expect(component.loginError()).toBe('Credenciais inválidas.');
    expect(authMock.setApiSession).not.toHaveBeenCalled();
    component.togglePassword();
    expect(component.showPassword()).toBe(true);
    component.onPasswordInput();
    expect(component.loginError()).toBe('');
  });

  it('deve usar mensagem padrão quando a API não responde', () => {
    authApiMock.login.mockReturnValue(throwError(() => ({ status: 0 })));
    component.loginForm.setValue({
      email: 'cliente@example.com',
      password: 'senha123',
      remember: false,
    });

    component.onSubmit({ preventDefault: vi.fn() } as unknown as SubmitEvent);

    expect(component.loginError()).toBe('E-mail ou senha inválidos. Tente novamente.');
  });

  it('deve salvar a sessão da API respeitando o "lembrar de mim"', () => {
    authApiMock.login.mockReturnValue(
      of({ success: true, data: { accessToken: 'api-access-token', user: apiUser } }),
    );
    component.loginForm.setValue({
      email: 'cliente@example.com',
      password: 'senha123',
      remember: false,
    });

    component.onSubmit({ preventDefault: vi.fn() } as unknown as SubmitEvent);

    expect(authMock.setApiSession).toHaveBeenCalledWith('api-access-token', apiUser, false);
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
});
