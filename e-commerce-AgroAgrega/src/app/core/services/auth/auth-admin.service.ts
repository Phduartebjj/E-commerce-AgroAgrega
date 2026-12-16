import { Injectable } from '@angular/core';
import UserDb from '@mocks/users.json';

@Injectable({ providedIn: 'root' })
export class AuthAdminService {
  private currentUser = typeof sessionStorage === 'undefined' ? '' : sessionStorage.getItem('agroagrega-admin-user') ?? '';
  private loggedIn = UserDb.some((user) => user.name === this.currentUser);

  get isLoggedIn(): boolean { return this.loggedIn; }
  set isLoggedIn(value: boolean) {
    this.loggedIn = value;
    if (!value) {
      this.currentUser = '';
      if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem('agroagrega-admin-user');
    }
  }

  private validPassword(name: string, password: string): boolean {
    const user = UserDb.find((entry) => entry.name === name);
    return Boolean(user && user.password === password);
  }

  LoginAdmin(usuario: string, senha: string): boolean {
    this.isLoggedIn = this.validPassword(usuario, senha);
    if (this.isLoggedIn) {
      this.currentUser = usuario;
      sessionStorage.setItem('agroagrega-admin-user', usuario);
    }
    return this.isLoggedIn;
  }
}
