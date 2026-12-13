import { isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';

export interface ApiSessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarPreset?: string;
}

export interface ApiAuthSession {
  accessToken: string;
  user: ApiSessionUser;
}

@Injectable({
  providedIn: 'root',
})
export class ApiSessionService {
  private readonly storageKey = 'agroagrega_api_session';

  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly sessionState = signal<ApiAuthSession | null>(this.readStoredSession());

  readonly user = computed(() => this.sessionState()?.user ?? null);

  getAccessToken(): string | null {
    return this.sessionState()?.accessToken ?? null;
  }

  getUser(): ApiSessionUser | null {
    return this.sessionState()?.user ?? null;
  }

  isAuthenticated(): boolean {
    return !!this.getAccessToken();
  }

  setSession(session: ApiAuthSession): void {
    if (!this.isValidSession(session)) {
      throw new Error('Dados de autenticação inválidos.');
    }

    if (this.isBrowser) {
      sessionStorage.setItem(this.storageKey, JSON.stringify(session));
    }

    this.sessionState.set(session);
  }

  clearSession(): void {
    if (this.isBrowser) {
      sessionStorage.removeItem(this.storageKey);
    }

    this.sessionState.set(null);
  }

  private readStoredSession(): ApiAuthSession | null {
    if (!this.isBrowser) {
      return null;
    }

    try {
      const stored = sessionStorage.getItem(this.storageKey);

      if (!stored) {
        return null;
      }

      const parsed: unknown = JSON.parse(stored);

      if (this.isValidSession(parsed)) {
        return parsed;
      }

      sessionStorage.removeItem(this.storageKey);
      return null;
    } catch {
      return null;
    }
  }

  private isValidSession(value: unknown): value is ApiAuthSession {
    if (typeof value !== 'object' || value === null) {
      return false;
    }

    const session = value as Record<string, unknown>;
    const user = session['user'];

    if (typeof user !== 'object' || user === null) {
      return false;
    }

    const userData = user as Record<string, unknown>;

    return (
      typeof session['accessToken'] === 'string' &&
      session['accessToken'].length > 0 &&
      typeof userData['id'] === 'string' &&
      typeof userData['name'] === 'string' &&
      typeof userData['email'] === 'string' &&
      typeof userData['role'] === 'string'
    );
  }
}
