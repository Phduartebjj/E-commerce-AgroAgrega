import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, Observable, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Auth } from '../auth.service';
import { TokenAuth } from '../token.service';
import { authAdminGuard } from './adminAuth.guard';
import { authGuard } from './auth.guard';
import { guestGuard } from './guest.guard';

describe('Guards de autenticação', () => {
  const redirectTree = { redirect: true } as unknown as UrlTree;

  const authMock = {
    ensureSession: vi.fn(),
  };

  const tokenMock = {
    getUser: vi.fn(),
  };

  const routerMock = {
    createUrlTree: vi.fn().mockReturnValue(redirectTree),
  };

  const route = {} as ActivatedRouteSnapshot;
  const state = { url: '/orders' } as RouterStateSnapshot;

  beforeEach(() => {
    vi.clearAllMocks();
    authMock.ensureSession.mockReturnValue(of(true));
    tokenMock.getUser.mockReturnValue({ role: 'USER' });

    TestBed.configureTestingModule({
      providers: [
        { provide: Auth, useValue: authMock },
        { provide: TokenAuth, useValue: tokenMock },
        { provide: Router, useValue: routerMock },
      ],
    });
  });

  it('libera rota protegida após restaurar a sessão', async () => {
    const decision = TestBed.runInInjectionContext(() =>
      authGuard(route, state),
    );

    expect(
      await firstValueFrom(decision as Observable<boolean | UrlTree>),
    ).toBe(true);
    expect(authMock.ensureSession).toHaveBeenCalledTimes(1);
  });

  it('redireciona usuário sem sessão preservando a rota solicitada', async () => {
    authMock.ensureSession.mockReturnValue(of(false));

    const decision = TestBed.runInInjectionContext(() =>
      authGuard(route, state),
    );

    expect(
      await firstValueFrom(decision as Observable<boolean | UrlTree>),
    ).toBe(redirectTree);
    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/orders' },
    });
  });

  it('redireciona visitante para a página inicial quando a sessão é restaurada', async () => {
    const decision = TestBed.runInInjectionContext(() => guestGuard(route, state));

    expect(
      await firstValueFrom(decision as Observable<boolean | UrlTree>),
    ).toBe(redirectTree);
    expect(routerMock.createUrlTree).toHaveBeenCalledWith(['/']);
  });

  it('permite visitante quando não existe sessão válida', async () => {
    authMock.ensureSession.mockReturnValue(of(false));

    const decision = TestBed.runInInjectionContext(() => guestGuard(route, state));

    expect(
      await firstValueFrom(decision as Observable<boolean | UrlTree>),
    ).toBe(true);
    expect(routerMock.createUrlTree).not.toHaveBeenCalled();
  });

  it('libera a área administrativa para usuário ADMIN após restaurar a sessão', async () => {
    tokenMock.getUser.mockReturnValue({ role: 'ADMIN' });

    const decision = TestBed.runInInjectionContext(() =>
      authAdminGuard(route, state),
    );

    expect(
      await firstValueFrom(decision as Observable<boolean | UrlTree>),
    ).toBe(true);
    expect(authMock.ensureSession).toHaveBeenCalledTimes(1);
  });

  it('bloqueia a área administrativa para usuário comum', async () => {
    tokenMock.getUser.mockReturnValue({ role: 'USER' });

    const decision = TestBed.runInInjectionContext(() =>
      authAdminGuard(route, state),
    );

    expect(
      await firstValueFrom(decision as Observable<boolean | UrlTree>),
    ).toBe(redirectTree);
    expect(routerMock.createUrlTree).toHaveBeenCalledWith(
      ['/admin/login'],
      { queryParams: { returnUrl: '/orders' } },
    );
  });
});
