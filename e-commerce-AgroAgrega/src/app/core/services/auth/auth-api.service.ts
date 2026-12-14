import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import type { ApiSuccessResponse } from '../../models/api-response.model';
import type { ApiUserModel } from '@models/user';

import { environment } from '../../../../environments/environment';

export interface AuthSessionData {
  accessToken: string;
  user: ApiUserModel;
}

export interface AuthMessageData {
  message: string;
}

@Injectable({
  providedIn: 'root',
})
export class AuthApiService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiUrl.replace(/\/+$/, '')}/auth`;

  loginWithGoogle(idToken: string): Observable<ApiSuccessResponse<AuthSessionData>> {
    return this.http.post<ApiSuccessResponse<AuthSessionData>>(`${this.apiUrl}/google`, {
      idToken,
    });
  }

    login(email: string, password: string): Observable<ApiSuccessResponse<AuthSessionData>> {
    return this.http.post<ApiSuccessResponse<AuthSessionData>>(`${this.apiUrl}/login`, {
      email,
      password,
    });
  }

  register(
    name: string,
    email: string,
    password: string,
  ): Observable<ApiSuccessResponse<AuthSessionData>> {
    return this.http.post<ApiSuccessResponse<AuthSessionData>>(`${this.apiUrl}/register`, {
      name,
      email,
      password,
    });
  }

  requestPasswordRecovery(email: string): Observable<ApiSuccessResponse<AuthMessageData>> {
    return this.http.post<ApiSuccessResponse<AuthMessageData>>(`${this.apiUrl}/forgot-password`, {
      email,
    });
  }

  resetPassword(token: string, password: string): Observable<ApiSuccessResponse<AuthMessageData>> {
    return this.http.post<ApiSuccessResponse<AuthMessageData>>(`${this.apiUrl}/reset-password`, {
      token,
      password,
    });
  }
}
