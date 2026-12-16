import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import {
  EMPTY,
  Observable,
  catchError,
  finalize,
  map,
  of,
  shareReplay,
  switchMap,
} from 'rxjs';

import { ServiceResponse } from '@models/serviceResponse';
import type { ApiUserModel } from '@models/user';

import { AuthApiService } from './auth-api.service';
import { StorageService } from './storage.service';
import { TokenAuth } from './token.service';

@Injectable({
  providedIn: 'root',
})
export class Auth {
  private readonly Storage = inject(StorageService);
  private readonly Token = inject(TokenAuth);
  private readonly AuthApi = inject(AuthApiService);

  private refreshRequest$: Observable<boolean> | null = null;
  private sessionVersion = 0;

  readonly currentUserId = signal<string | null>(this.getInitialUserId());

  private getInitialUserId(): string | null {
    const id = this.Token.getId();
    return id || null;
  }

  public isLoggedIn(): boolean {
    return this.Token.checkToken();
  }

  ensureSession(): Observable<boolean> {
    if (this.isLoggedIn()) {
      return of(true);
    }

    return this.refreshSession();
  }

  refreshSession(): Observable<boolean> {
    if (this.refreshRequest$) {
      return this.refreshRequest$;
    }

    if (!this.Token.hasApiSession()) {
      return of(false);
    }

    const requestVersion = this.sessionVersion;

    this.refreshRequest$ = this.AuthApi.refresh().pipe(
      map(({ data }) => {
        if (requestVersion !== this.sessionVersion) {
          return false;
        }

        this.Token.updateApiSession(data.accessToken, data.user);
        this.currentUserId.set(data.user.id);
        return true;
      }),
      catchError((error: unknown) => {
        if (
          requestVersion === this.sessionVersion &&
          error instanceof HttpErrorResponse &&
          (error.status === 401 || error.status === 403)
        ) {
          this.clearLocalSession();
        }

        return of(false);
      }),
      finalize(() => {
        this.refreshRequest$ = null;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    return this.refreshRequest$;
  }

  public setApiSession(
    accessToken: string,
    user: ApiUserModel,
    rememberUser = false,
  ): void {
    this.sessionVersion += 1;
    this.Token.setApiSession(accessToken, user, rememberUser);
    this.currentUserId.set(user.id);
  }

  updateEmail(newEmail: string): ServiceResponse {
    return this.Storage.updateEmailUser(this.getId(), newEmail);
  }

  deleteAccount(id: string): void {
    this.Storage.removeUser(id);
  }

  getId(): string {
    return this.Token.getId();
  }

  getName(): string {
    return this.Token.getName();
  }

  getEmail(): string {
    return this.Token.getEmail();
  }

  updateProfile(name: string, email: string): ServiceResponse {
    const id = this.getId();
    const result = this.Storage.updateProfile(id, name, email);
    if (!result.res) return result;

    this.Token.deleteToken();
    this.Token.setToken({ id, name, email });
    return result;
  }

  logout(): void {
    const pendingRefresh = this.refreshRequest$;
    const shouldLogoutRemotely =
      this.Token.hasApiSession() || pendingRefresh !== null;

    this.clearLocalSession();

    if (!shouldLogoutRemotely) {
      return;
    }

    const logoutRequest = pendingRefresh
      ? pendingRefresh.pipe(switchMap(() => this.AuthApi.logout()))
      : this.AuthApi.logout();

    logoutRequest.pipe(catchError(() => EMPTY)).subscribe();
  }

  private clearLocalSession(): void {
    this.sessionVersion += 1;
    this.Token.deleteToken();
    this.currentUserId.set(null);
  }

  removeAccount(): boolean {
    const id = this.getId();
    if (!id) {
      return false;
    }

    const removed = this.Storage.removeUser(id);
    if (removed) {
      this.logout();
    }

    return removed;
  }
}
