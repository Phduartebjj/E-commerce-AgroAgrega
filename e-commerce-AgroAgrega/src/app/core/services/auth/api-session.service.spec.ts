import { TestBed } from '@angular/core/testing';
import { describe, expect, it, beforeEach } from 'vitest';
import {
  ApiSessionService,
  type ApiAuthSession,
} from './api-session.service';

describe('ApiSessionService', () => {
  const storageKey = 'agroagrega_api_session';

  const validSession: ApiAuthSession = {
    accessToken: 'jwt-real-example',
    user: {
      id: 'user-123',
      name: 'João Silva',
      email: 'joao@example.com',
      role: 'CUSTOMER',
      avatarPreset: 'avatar-1',
    },
  };

  beforeEach(() => {
    sessionStorage.clear();

    TestBed.configureTestingModule({
      providers: [ApiSessionService],
    });
  });

  it('deve iniciar sem sessão autenticada', () => {
    const service = TestBed.inject(ApiSessionService);

    expect(service.isAuthenticated()).toBe(false);
    expect(service.getAccessToken()).toBeNull();
    expect(service.getUser()).toBeNull();
  });

  it('deve armazenar uma sessão válida', () => {
    const service = TestBed.inject(ApiSessionService);

    service.setSession(validSession);

    expect(service.isAuthenticated()).toBe(true);
    expect(service.getAccessToken()).toBe(validSession.accessToken);
    expect(service.getUser()).toEqual(validSession.user);

    expect(sessionStorage.getItem(storageKey)).toBe(
      JSON.stringify(validSession),
    );
  });

  it('deve recuperar uma sessão já armazenada', () => {
    sessionStorage.setItem(storageKey, JSON.stringify(validSession));

    const service = TestBed.inject(ApiSessionService);

    expect(service.isAuthenticated()).toBe(true);
    expect(service.getAccessToken()).toBe(validSession.accessToken);
    expect(service.getUser()).toEqual(validSession.user);
  });

  it('deve remover a sessão no logout', () => {
    const service = TestBed.inject(ApiSessionService);

    service.setSession(validSession);
    service.clearSession();

    expect(service.isAuthenticated()).toBe(false);
    expect(service.getAccessToken()).toBeNull();
    expect(service.getUser()).toBeNull();
    expect(sessionStorage.getItem(storageKey)).toBeNull();
  });

  it('deve rejeitar uma sessão inválida', () => {
    const service = TestBed.inject(ApiSessionService);

    const invalidSession = {
      accessToken: '',
      user: validSession.user,
    } as ApiAuthSession;

    expect(() => service.setSession(invalidSession)).toThrow(
      'Dados de autenticação inválidos.',
    );

    expect(service.isAuthenticated()).toBe(false);
  });

  it('deve remover uma sessão armazenada com estrutura inválida', () => {
    sessionStorage.setItem(
      storageKey,
      JSON.stringify({ accessToken: 'token-inválido' }),
    );

    const service = TestBed.inject(ApiSessionService);

    expect(service.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(storageKey)).toBeNull();
  });
});