import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AuthApiService } from '@core/services/auth/auth-api.service';
import { Auth } from '@core/services/auth/auth.service';
import { AdminLoginComponent } from './login';

describe('AdminLoginComponent', () => {
  const authApi = { login: vi.fn() };
  const auth = { setApiSession: vi.fn() };
  const router = { navigateByUrl: vi.fn().mockResolvedValue(true) };

  beforeEach(async () => {
    authApi.login.mockReset();
    auth.setApiSession.mockReset();
    router.navigateByUrl.mockReset();

    await TestBed.configureTestingModule({
      imports: [AdminLoginComponent],
      providers: [
        { provide: AuthApiService, useValue: authApi },
        { provide: Auth, useValue: auth },
        { provide: Router, useValue: router },
      ],
    }).compileComponents();
  });

  it('autentica somente uma conta ADMIN pela API', () => {
    const adminUser = {
      id: 'admin-1',
      name: 'Administrador',
      email: 'admin@example.com',
      role: 'ADMIN' as const,
      avatarPreset: 'farmer',
    };

    authApi.login.mockReturnValue(
      of({ success: true, data: { accessToken: 'jwt-admin', user: adminUser } }),
    );

    const component = TestBed.createComponent(AdminLoginComponent).componentInstance;
    component.email = ' ADMIN@EXAMPLE.COM ';
    component.senha = 'senha-segura';
    component.onSubmit();

    expect(authApi.login).toHaveBeenCalledWith('admin@example.com', 'senha-segura');
    expect(auth.setApiSession).toHaveBeenCalledWith('jwt-admin', adminUser, false);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/admin');
  });

  it('recusa uma conta USER sem criar sessão administrativa', () => {
    authApi.login.mockReturnValue(
      of({
        success: true,
        data: {
          accessToken: 'jwt-user',
          user: {
            id: 'user-1',
            name: 'Cliente',
            email: 'cliente@example.com',
            role: 'USER',
            avatarPreset: 'farmer',
          },
        },
      }),
    );

    const component = TestBed.createComponent(AdminLoginComponent).componentInstance;
    component.email = 'cliente@example.com';
    component.senha = 'senha';
    component.onSubmit();

    expect(auth.setApiSession).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(component.erro).toContain('permissão de administrador');
  });

  it('exibe erro quando a API rejeita as credenciais', () => {
    authApi.login.mockReturnValue(
      throwError(() => ({
        error: { error: { message: 'Credenciais inválidas.' } },
      })),
    );

    const component = TestBed.createComponent(AdminLoginComponent).componentInstance;
    component.email = 'admin@example.com';
    component.senha = 'senha-errada';
    component.onSubmit();

    expect(component.erro).toBe('Credenciais inválidas.');
    expect(auth.setApiSession).not.toHaveBeenCalled();
  });
});
