import { Injectable, inject, signal } from '@angular/core';
import { StorageService } from './storage.service';
import { TokenAuth } from './token.service';
import { ServiceResponse } from '@models/serviceResponse';
import type { ApiUserModel } from '@models/user';

@Injectable({
  providedIn: 'root',
})
export class Auth {
  private Storage = inject(StorageService);
  private Token = inject(TokenAuth);

  readonly currentUserId = signal<string | null>(this.getInitialUserId());

  private getInitialUserId(): string | null {
    const id = this.Token.getId();
    return id || null;
  }

  public isLoggedIn(): boolean {
    return this.Token.checkToken();
  }

  public setApiSession(accessToken: string, user: ApiUserModel, rememberUser = false): void {
    this.Token.setApiSession(accessToken, user, rememberUser);
    this.currentUserId.set(user.id);
  }

  updateEmail(newEmail: string): ServiceResponse {
    const response = this.Storage.updateEmailUser(this.getId(), newEmail);
    return response;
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