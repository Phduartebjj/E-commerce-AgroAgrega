import { Injectable, inject, signal } from '@angular/core';
import { StorageService } from './storage.service';
import { TokenAuth } from './token.service';
import * as crypt from 'crypto-js';
import { ServiceResponse } from '@models/serviceResponse';
import { ApiSessionService, type ApiAuthSession } from './api-session.service';

@Injectable({
  providedIn: 'root',
})
export class Auth {
  private readonly apiSession = inject(ApiSessionService);
  private readonly Storage = inject(StorageService);
  private readonly Token = inject(TokenAuth);

  readonly currentUserId = signal<string | null>(this.getInitialUserId());

  private getInitialUserId(): string | null {
    const apiUserId = this.apiSession.getUser()?.id;

    if (apiUserId) {
      return apiUserId;
    }

    const id = this.Token.getId();
    return id || null;
  }

  public isLoggedIn(): boolean {
    return this.apiSession.isAuthenticated() || this.Token.checkToken();
  }

  loginWithApiSession(session: ApiAuthSession): void {
    this.apiSession.setSession(session);

    // Remove a sessão antiga para evitar duas fontes de autenticação.
    this.Token.deleteToken();

    this.currentUserId.set(session.user.id);
  }

  login(email: string, password: string): boolean {
    const user = this.Storage.getUser(email);
    if (!user) return false;

    password = crypt.SHA256(password).toString();
    if (user.password !== password) return false;

    this.Token.setToken({
      id: user.id,
      name: user.name,
      email: user.email,
    });

    this.currentUserId.set(user.id);

    return true;
  }

  register(name: string, email: string, password: string): ServiceResponse {
    password = crypt.SHA256(password).toString();
    const id = crypto.randomUUID();

    const user = this.Storage.setUser({
      id,
      name,
      email,
      password,
    });

    if (!user.res) {
      return { res: user.res, message: user.message };
    }

    this.Token.setToken({
      id,
      name,
      email,
    });

    this.currentUserId.set(id);

    return { res: user.res, message: user.message };
  }

  resetPassword(email: string, newPassword: string): ServiceResponse {
    newPassword = crypt.SHA256(newPassword).toString();

    return this.Storage.updatePasswordUser(email, newPassword);
  }

  updateEmail(newEmail: string): ServiceResponse {
    return this.Storage.updateEmailUser(this.getId(), newEmail);
  }

  deleteAccount(id: string): void {
    this.Storage.removeUser(id);
  }

  getId(): string {
    return this.apiSession.getUser()?.id ?? this.Token.getId();
  }

  getName(): string {
    return this.apiSession.getUser()?.name ?? this.Token.getName();
  }

  getEmail(): string {
    return this.apiSession.getUser()?.email ?? this.Token.getEmail();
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
    this.apiSession.clearSession();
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
