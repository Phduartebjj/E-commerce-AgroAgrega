import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { ApiSuccessResponse } from '../../models/api-response.model';

export interface AgroPlusStatus {
  active: boolean;
  activatedAt?: string;
}

@Injectable({ providedIn: 'root' })
export class AgroPlusApi {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  /** Reads the membership saved on the user (GET /auth/me). */
  status(): Observable<boolean> {
    return this.http
      .get<ApiSuccessResponse<{ agroPlus?: AgroPlusStatus | null }>>(`${this.apiUrl}/auth/me`)
      .pipe(map(({ data }) => Boolean(data.agroPlus?.active)));
  }

  activate(): Observable<AgroPlusStatus> {
    return this.http
      .post<ApiSuccessResponse<AgroPlusStatus>>(`${this.apiUrl}/users/me/agro-plus`, {})
      .pipe(map(({ data }) => data));
  }
}
