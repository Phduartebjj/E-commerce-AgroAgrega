import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import type { ApiSuccessResponse } from '../../models/api-response.model';
import { environment } from '../../../../environments/environment';

export interface GoogleAuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarPreset?: string;
}

export interface GoogleAuthResult {
  accessToken: string;
  user: GoogleAuthUser;
}

@Injectable({
  providedIn: 'root',
})
export class GoogleAuthService {
  private readonly http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiUrl.replace(/\/$/, '')}/auth`;

  login(idToken: string): Observable<ApiSuccessResponse<GoogleAuthResult>> {
    return this.http.post<ApiSuccessResponse<GoogleAuthResult>>(`${this.apiUrl}/google`, {
      idToken,
    });
  }
}
