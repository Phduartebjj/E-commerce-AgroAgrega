import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { ApiUserModel, UserTokenModel } from '@models/user';
import * as crypt from 'crypto-js';

@Injectable({
  providedIn: 'root',
})
export class TokenAuth {
  private readonly key = 'auth_token';
  private readonly sessionKey = 'auth_session';
  private readonly apiTokenKey = 'auth_access_token';
  private readonly apiUserKey = 'auth_user';

  private readonly maxAge = 60 * 5;

  private readonly ultraSecretKey =
    '7e9c3d4a2b1f8e6d9c0b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1b0a9f8e7d';

  private readonly platformId = inject(PLATFORM_ID);
  private readonly browser = isPlatformBrowser(this.platformId);

  private getSessionData(): UserTokenModel | null {
    if (!this.browser) return null;

    const session = localStorage.getItem(this.sessionKey);
    if (!session) return null;

    try {
      return JSON.parse(session) as UserTokenModel;
    } catch {
      return null;
    }
  }

  private saveSessionData(userPayload: UserTokenModel): void {
    if (!this.browser) return;

    localStorage.setItem(this.sessionKey, JSON.stringify(userPayload));
  }

  private clearSessionData(): void {
    if (!this.browser) return;

    localStorage.removeItem(this.sessionKey);
  }

  private createToken(payload: UserTokenModel): string {
    const header = {
      alg: 'HS256',
      typ: 'JWT',
    };

    const encHeader = crypt.enc.Base64url.stringify(crypt.enc.Utf8.parse(JSON.stringify(header)));

    const encPayload = crypt.enc.Base64url.stringify(crypt.enc.Utf8.parse(JSON.stringify(payload)));

    const tokenData = `${encHeader}.${encPayload}`;

    const signature = crypt
      .HmacSHA256(tokenData, this.ultraSecretKey)
      .toString(crypt.enc.Base64url);

    return `${tokenData}.${signature}`;
  }

  private getToken(): string | null {
    if (!this.browser) return null;

    const cookie = document.cookie
      .trim()
      .split(';')
      .map((value) => value.trim())
      .find((c) => c.startsWith(`${this.key}=`));

    return cookie ? cookie.substring(`${this.key}=`.length) : null;
  }

  private isLegacyTokenValid(token: string): boolean {
    const [tokenHeader, tokenPayload, signature] = token.split('.');

    if (!tokenHeader || !tokenPayload || !signature) {
      return false;
    }

    const tokenData = `${tokenHeader}.${tokenPayload}`;

    const newSignature = crypt
      .HmacSHA256(tokenData, this.ultraSecretKey)
      .toString(crypt.enc.Base64url);

    return newSignature === signature;
  }

  private isApiTokenValid(token: string): boolean {
    const parts = token.split('.');

    if (parts.length !== 3 || !parts[1]) {
      return false;
    }

    try {
      const normalizedPayload = parts[1].replace(/-/g, '+').replace(/_/g, '/');

      const paddedPayload = normalizedPayload.padEnd(
        Math.ceil(normalizedPayload.length / 4) * 4,
        '=',
      );

      const payload = JSON.parse(atob(paddedPayload)) as {
        exp?: unknown;
      };

      return (
        typeof payload.exp === 'number' &&
        Number.isFinite(payload.exp) &&
        payload.exp > Math.floor(Date.now() / 1000)
      );
    } catch {
      return false;
    }
  }

  getAccessToken(): string | null {
    if (!this.browser) return null;

    const persistentToken = localStorage.getItem(this.apiTokenKey);

    if (persistentToken !== null) {
      return persistentToken;
    }

    return sessionStorage.getItem(this.apiTokenKey);
  }

  getUser(): ApiUserModel | null {
    if (!this.browser) return null;

    const storage =
      localStorage.getItem(this.apiTokenKey) !== null
        ? localStorage
        : sessionStorage.getItem(this.apiTokenKey) !== null
          ? sessionStorage
          : null;

    if (!storage) return null;

    const serializedUser = storage.getItem(this.apiUserKey);

    if (!serializedUser) return null;

    try {
      return JSON.parse(serializedUser) as ApiUserModel;
    } catch {
      return null;
    }
  }

  setApiSession(accessToken: string, user: ApiUserModel, rememberUser = false): void {
    if (!this.browser) return;

    this.clearApiSession();
    this.clearLegacySession();

    const storage = rememberUser ? localStorage : sessionStorage;

    storage.setItem(this.apiTokenKey, accessToken);
    storage.setItem(this.apiUserKey, JSON.stringify(user));
  }

  updateApiSession(accessToken: string, user: ApiUserModel): void {
    if (!this.browser) return;

    const storage =
      localStorage.getItem(this.apiTokenKey) !== null
        ? localStorage
        : sessionStorage;

    storage.setItem(this.apiTokenKey, accessToken);
    storage.setItem(this.apiUserKey, JSON.stringify(user));
  }

  hasApiSession(): boolean {
    return (
      this.browser &&
      this.getAccessToken() !== null &&
      this.getUser() !== null
    );
  }

  private clearApiSession(): void {
    if (!this.browser) return;

    localStorage.removeItem(this.apiTokenKey);
    localStorage.removeItem(this.apiUserKey);

    sessionStorage.removeItem(this.apiTokenKey);
    sessionStorage.removeItem(this.apiUserKey);
  }

  private clearLegacySession(): void {
    if (!this.browser) return;

    document.cookie = `${this.key}=; max-age=0; path=/; SameSite=Strict`;

    this.clearSessionData();
  }

  private tokenData(): UserTokenModel | null {
    const token = this.getToken();

    if (token && this.isLegacyTokenValid(token)) {
      const payload = token.split('.')[1];

      try {
        return JSON.parse(
          crypt.enc.Utf8.stringify(crypt.enc.Base64url.parse(payload)),
        ) as UserTokenModel;
      } catch {
        try {
          return JSON.parse(atob(payload)) as UserTokenModel;
        } catch {
          return null;
        }
      }
    }

    return this.getSessionData();
  }

  getId(): string {
    return this.getUser()?.id ?? this.tokenData()?.id ?? '';
  }

  getName(): string {
    return this.getUser()?.name ?? this.tokenData()?.name ?? '';
  }

  getEmail(): string {
    return this.getUser()?.email ?? this.tokenData()?.email ?? '';
  }

  setToken(userPayload: UserTokenModel): void {
    if (!this.browser) return;

    this.clearApiSession();

    const token = this.createToken(userPayload);

    document.cookie = `${this.key}=${token}; max-age=${this.maxAge}; path=/; SameSite=Strict`;

    this.saveSessionData(userPayload);
  }

  checkToken(): boolean {
    if (!this.browser) return false;

    const apiToken = this.getAccessToken();

    if (apiToken !== null) {
      return this.isApiTokenValid(apiToken);
    }

    const token = this.getToken();

    if (!token) {
      return !!this.getSessionData();
    }

    return this.isLegacyTokenValid(token);
  }

  deleteToken(): void {
    if (!this.browser) return;

    this.clearApiSession();
    this.clearLegacySession();
  }
}
