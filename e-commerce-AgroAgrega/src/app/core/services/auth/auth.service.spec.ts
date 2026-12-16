import { TestBed } from '@angular/core/testing';
import { describe, it, expect, vi } from 'vitest';
import { Auth } from './auth.service';
import { AuthApiService } from './auth-api.service';
import { StorageService } from './storage.service';
import { TokenAuth } from './token.service';

// Verifica sessão da API, perfil, logout e remoção de conta.
describe('Teste de autenticação', () => {
  it('deve delegar perfil, logout e remoção da conta', () => {
    const storageMock = {
      updateEmailUser: vi.fn().mockReturnValue({ res: true, message: '' }),
      updateProfile: vi.fn().mockReturnValue({ res: true, message: '' }),
      removeUser: vi.fn().mockReturnValue(true),
    };
    const tokenMock = {
      getId: vi.fn().mockReturnValue('user-1'),
      getName: vi.fn().mockReturnValue('John'),
      getEmail: vi.fn().mockReturnValue('john@example.com'),
      checkToken: vi.fn().mockReturnValue(true),
      setToken: vi.fn(),
      deleteToken: vi.fn(),
      hasApiSession: vi.fn().mockReturnValue(false),
    };
    TestBed.configureTestingModule({
      providers: [
        Auth,
        { provide: StorageService, useValue: storageMock },
        { provide: TokenAuth, useValue: tokenMock },
        { provide: AuthApiService, useValue: { refresh: vi.fn(), logout: vi.fn() } },
        { provide: AuthApiService, useValue: { refresh: vi.fn(), logout: vi.fn() } },
      ],
    });
    const auth = TestBed.inject(Auth);

    expect(auth.isLoggedIn()).toBe(true);
    expect(auth.getId()).toBe('user-1');
    expect(auth.getName()).toBe('John');
    expect(auth.getEmail()).toBe('john@example.com');
    expect(auth.updateEmail('new@example.com').res).toBe(true);
    expect(auth.updateProfile('Johnny', 'profile@example.com').res).toBe(true);
    expect(auth.removeAccount()).toBe(true);
    expect(tokenMock.deleteToken).toHaveBeenCalled();
    auth.logout();
    expect(auth.currentUserId()).toBeNull();
  });

  it('deve retornar falso ao remover conta sem usuário', () => {
    const tokenMock = { getId: vi.fn().mockReturnValue('') };
    TestBed.configureTestingModule({
      providers: [
        Auth,
        { provide: StorageService, useValue: {} },
        { provide: TokenAuth, useValue: tokenMock },
        { provide: AuthApiService, useValue: { refresh: vi.fn(), logout: vi.fn() } },
        { provide: AuthApiService, useValue: { refresh: vi.fn(), logout: vi.fn() } },
      ],
    });

    expect(TestBed.inject(Auth).removeAccount()).toBe(false);
  });
});
it('deve registrar uma sessão autenticada pela API', () => {
  const tokenMock = {
    getId: vi.fn().mockReturnValue(''),
    checkToken: vi.fn().mockReturnValue(true),
    setApiSession: vi.fn(),
  };

  TestBed.configureTestingModule({
    providers: [
      Auth,
      { provide: StorageService, useValue: {} },
      { provide: TokenAuth, useValue: tokenMock },
        { provide: AuthApiService, useValue: { refresh: vi.fn(), logout: vi.fn() } },
    ],
  });

  const auth = TestBed.inject(Auth);

  const user = {
    id: 'api-user-1',
    name: 'Cliente API',
    email: 'cliente@example.com',
    role: 'USER' as const,
    avatarPreset: 'farmer',
  };

  auth.setApiSession('api-access-token', user, false);

  expect(tokenMock.setApiSession).toHaveBeenCalledWith('api-access-token', user, false);

  expect(auth.currentUserId()).toBe('api-user-1');
  expect(auth.isLoggedIn()).toBe(true);
});
