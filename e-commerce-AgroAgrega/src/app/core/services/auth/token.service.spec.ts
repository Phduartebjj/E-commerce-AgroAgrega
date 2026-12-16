import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { TokenAuth } from './token.service';
import type { ApiUserModel } from '@models/user';

function createAccessToken(exp: number): string {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const header = encode({ alg: 'HS256', typ: 'JWT' });

  const payload = encode({
    sub: 'user-1',
    email: 'cliente@example.com',
    role: 'USER',
    exp,
  });

  return `${header}.${payload}.signature`;
}

const apiUser: ApiUserModel = {
  id: 'user-1',
  name: 'Cliente API',
  email: 'cliente@example.com',
  role: 'USER',
  avatarPreset: 'farmer',
};

// Verifica a criação, leitura e rejeição de tokens de autenticação.
describe('TokenAuth', () => {
  let service: TokenAuth;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    document.cookie = 'auth_token=; max-age=0; path=/';
    TestBed.configureTestingModule({});
    service = TestBed.inject(TokenAuth);
  });

  it('deve criar um token válido e recuperar seus dados', () => {
    service.setToken({ id: '1', name: 'Cliente', email: 'cliente@example.com' });

    expect(service.checkToken()).toBe(true);
    expect(service.getId()).toBe('1');
    expect(service.getName()).toBe('Cliente');
    expect(service.getEmail()).toBe('cliente@example.com');
  });

  it('deve rejeitar token ausente, incompleto ou adulterado', () => {
    expect(service.checkToken()).toBe(false);
    document.cookie = 'auth_token=invalid; path=/';
    expect(service.checkToken()).toBe(false);

    service.setToken({ id: '1', name: 'Cliente', email: 'cliente@example.com' });
    const token = document.cookie.split('auth_token=')[1].split(';')[0];
    document.cookie = `auth_token=${token.slice(0, -1)}x; path=/`;
    expect(service.checkToken()).toBe(false);
  });

  it('deve usar a sessão quando o cookie não existe', () => {
    service.setToken({ id: '2', name: 'Sessão', email: 'sessao@example.com' });
    document.cookie = 'auth_token=; max-age=0; path=/';

    expect(service.checkToken()).toBe(true);
    expect(service.getId()).toBe('2');
    expect(service.getName()).toBe('Sessão');
  });

  it('deve excluir cookie e sessão ao apagar o token', () => {
    service.setToken({ id: '3', name: 'Cliente', email: 'cliente@example.com' });
    service.deleteToken();

    expect(service.checkToken()).toBe(false);
    expect(service.getId()).toBe('');
    expect(service.getName()).toBe('');
    expect(service.getEmail()).toBe('');
  });

  it('preserva nomes Unicode e lê o token depois de outros cookies', () => {
    document.cookie = 'preferencia=verde; path=/';
    service.setToken({ id: 'unicode', name: 'Ana 🌱 李', email: 'ana@example.test' });
    localStorage.removeItem('auth_session');
    expect(service.getName()).toBe('Ana 🌱 李');
    expect(service.checkToken()).toBe(true);
    document.cookie = 'preferencia=; max-age=0; path=/';
  });

  it('deve armazenar a sessão temporariamente quando lembrar usuário estiver desativado', () => {
    const token = createAccessToken(Math.floor(Date.now() / 1000) + 3600);

    service.setApiSession(token, apiUser, false);

    expect(sessionStorage.getItem('auth_access_token')).toBe(token);
    expect(sessionStorage.getItem('auth_user')).toBe(JSON.stringify(apiUser));

    expect(localStorage.getItem('auth_access_token')).toBeNull();
    expect(service.getAccessToken()).toBe(token);
    expect(service.getUser()).toEqual(apiUser);
    expect(service.checkToken()).toBe(true);
  });

  it('deve persistir a sessão quando lembrar usuário estiver ativado', () => {
    const token = createAccessToken(Math.floor(Date.now() / 1000) + 3600);

    service.setApiSession(token, apiUser, true);

    expect(localStorage.getItem('auth_access_token')).toBe(token);
    expect(localStorage.getItem('auth_user')).toBe(JSON.stringify(apiUser));

    expect(sessionStorage.getItem('auth_access_token')).toBeNull();
    expect(service.getAccessToken()).toBe(token);
    expect(service.getUser()).toEqual(apiUser);
  });

  it('atualiza o Access Token sem alterar o armazenamento temporário', () => {
    const expiredToken = createAccessToken(Math.floor(Date.now() / 1000) - 10);
    const renewedToken = createAccessToken(Math.floor(Date.now() / 1000) + 3600);
    const updatedUser = { ...apiUser, name: 'Cliente Atualizado' };

    service.setApiSession(expiredToken, apiUser, false);
    service.updateApiSession(renewedToken, updatedUser);

    expect(sessionStorage.getItem('auth_access_token')).toBe(renewedToken);
    expect(sessionStorage.getItem('auth_user')).toBe(JSON.stringify(updatedUser));
    expect(localStorage.getItem('auth_access_token')).toBeNull();
    expect(service.checkToken()).toBe(true);
  });

  it('atualiza o Access Token sem alterar o armazenamento persistente', () => {
    const expiredToken = createAccessToken(Math.floor(Date.now() / 1000) - 10);
    const renewedToken = createAccessToken(Math.floor(Date.now() / 1000) + 3600);

    service.setApiSession(expiredToken, apiUser, true);
    service.updateApiSession(renewedToken, apiUser);

    expect(localStorage.getItem('auth_access_token')).toBe(renewedToken);
    expect(sessionStorage.getItem('auth_access_token')).toBeNull();
    expect(service.checkToken()).toBe(true);
  });

  it('deve rejeitar uma sessão com JWT expirado', () => {
    const expiredToken = createAccessToken(Math.floor(Date.now() / 1000) - 3600);

    service.setApiSession(expiredToken, apiUser, false);

    expect(service.checkToken()).toBe(false);
  });

  it('deve remover completamente a sessão da API ao fazer logout', () => {
    const token = createAccessToken(Math.floor(Date.now() / 1000) + 3600);

    service.setApiSession(token, apiUser, true);

    service.deleteToken();

    expect(localStorage.getItem('auth_access_token')).toBeNull();
    expect(localStorage.getItem('auth_user')).toBeNull();
    expect(sessionStorage.getItem('auth_access_token')).toBeNull();
    expect(sessionStorage.getItem('auth_user')).toBeNull();
    expect(service.getAccessToken()).toBeNull();
    expect(service.getUser()).toBeNull();
    expect(service.checkToken()).toBe(false);
  });
});
