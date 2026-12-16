import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Subject, of, throwError } from 'rxjs';

import type { ApiSuccessResponse } from '../../models/api-response.model';
import type { ApiUserModel } from '@models/user';
import { Auth } from './auth.service';
import { AuthApiService, AuthSessionData } from './auth-api.service';
import { StorageService } from './storage.service';
import { TokenAuth } from './token.service';

describe('Auth - renovação da sessão', () => {
  const user: ApiUserModel = {
    id: 'user-renewed',
    name: 'Cliente Renovado',
    email: 'cliente@example.com',
    role: 'USER',
    avatarPreset: 'farmer',
  };

  const response: ApiSuccessResponse<AuthSessionData> = {
    success: true,
    data: {
      accessToken: 'new-access-token',
      user,
    },
  };

  const tokenMock = {
    getId: vi.fn(),
    getName: vi.fn(),
    getEmail: vi.fn(),
    checkToken: vi.fn(),
    hasApiSession: vi.fn(),
    updateApiSession: vi.fn(),
    setApiSession: vi.fn(),
    setToken: vi.fn(),
    deleteToken: vi.fn(),
  };

  const authApiMock = {
    refresh: vi.fn(),
    logout: vi.fn(),
  };

  let auth: Auth;

  beforeEach(() => {
    vi.clearAllMocks();

    tokenMock.getId.mockReturnValue('user-old');
    tokenMock.checkToken.mockReturnValue(false);
    tokenMock.hasApiSession.mockReturnValue(true);
    authApiMock.refresh.mockReturnValue(of(response));
    authApiMock.logout.mockReturnValue(
      of({ success: true, data: { message: 'Logout realizado.' } }),
    );

    TestBed.configureTestingModule({
      providers: [
        Auth,
        { provide: StorageService, useValue: {} },
        { provide: TokenAuth, useValue: tokenMock },
        { provide: AuthApiService, useValue: authApiMock },
      ],
    });

    auth = TestBed.inject(Auth);
  });

  it('atualiza a sessão após renovar o Access Token', () => {
    let result: boolean | undefined;

    auth.refreshSession().subscribe((value) => {
      result = value;
    });

    expect(result).toBe(true);
    expect(tokenMock.updateApiSession).toHaveBeenCalledWith(
      'new-access-token',
      user,
    );
    expect(auth.currentUserId()).toBe('user-renewed');
  });

  it('compartilha uma única renovação entre chamadas simultâneas', () => {
    const subject = new Subject<ApiSuccessResponse<AuthSessionData>>();
    authApiMock.refresh.mockReturnValue(subject.asObservable());

    const first = auth.refreshSession();
    const second = auth.refreshSession();

    expect(first).toBe(second);
    expect(authApiMock.refresh).toHaveBeenCalledTimes(1);

    const results: boolean[] = [];
    first.subscribe((value) => results.push(value));
    second.subscribe((value) => results.push(value));

    subject.next(response);
    subject.complete();

    expect(results).toEqual([true, true]);
    expect(tokenMock.updateApiSession).toHaveBeenCalledTimes(1);
  });

  it('limpa a sessão quando o refresh token é inválido', () => {
    authApiMock.refresh.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 401 })),
    );

    let result: boolean | undefined;

    auth.refreshSession().subscribe((value) => {
      result = value;
    });

    expect(result).toBe(false);
    expect(tokenMock.deleteToken).toHaveBeenCalledTimes(1);
    expect(auth.currentUserId()).toBeNull();
  });

  it('preserva a sessão local quando ocorre uma falha de rede', () => {
    authApiMock.refresh.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 0 })),
    );

    let result: boolean | undefined;

    auth.refreshSession().subscribe((value) => {
      result = value;
    });

    expect(result).toBe(false);
    expect(tokenMock.deleteToken).not.toHaveBeenCalled();
    expect(auth.currentUserId()).toBe('user-old');
  });

  it('não restaura a sessão se o usuário fizer logout durante o refresh', () => {
    const subject = new Subject<ApiSuccessResponse<AuthSessionData>>();
    authApiMock.refresh.mockReturnValue(subject.asObservable());

    auth.refreshSession().subscribe();

    auth.logout();

    expect(authApiMock.logout).not.toHaveBeenCalled();
    expect(tokenMock.deleteToken).toHaveBeenCalledTimes(1);
    expect(auth.currentUserId()).toBeNull();

    subject.next(response);
    subject.complete();

    expect(tokenMock.updateApiSession).not.toHaveBeenCalled();
    expect(authApiMock.logout).toHaveBeenCalledTimes(1);
    expect(auth.currentUserId()).toBeNull();
  });

  it('não renova novamente quando a sessão ainda está válida', () => {
    tokenMock.checkToken.mockReturnValue(true);

    let result: boolean | undefined;

    auth.ensureSession().subscribe((value) => {
      result = value;
    });

    expect(result).toBe(true);
    expect(authApiMock.refresh).not.toHaveBeenCalled();
  });

  it('invalida a sessão no servidor e limpa o estado local no logout', () => {
    auth.logout();

    expect(authApiMock.logout).toHaveBeenCalledTimes(1);
    expect(tokenMock.deleteToken).toHaveBeenCalledTimes(1);
    expect(auth.currentUserId()).toBeNull();
  });
});
