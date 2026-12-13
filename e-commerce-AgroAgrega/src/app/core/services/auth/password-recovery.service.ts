import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import type { ApiSuccessResponse } from '../../models/api-response.model';
import { environment } from '../../../../environments/environment';

export interface PasswordRecoveryResult {
  message: string;
}

@Injectable({
  providedIn: 'root',
})
export class PasswordRecoveryService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiUrl.replace(/\/$/, '')}/auth`;

  requestPasswordReset(email: string): Observable<ApiSuccessResponse<PasswordRecoveryResult>> {
    return this.http.post<ApiSuccessResponse<PasswordRecoveryResult>>(
      `${this.apiUrl}/forgot-password`,
      { email },
    );
  }

  resetPassword(
    token: string,
    password: string,
  ): Observable<ApiSuccessResponse<PasswordRecoveryResult>> {
    return this.http.post<ApiSuccessResponse<PasswordRecoveryResult>>(
      `${this.apiUrl}/reset-password`,
      { token, password },
    );
  }
}
