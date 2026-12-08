import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';
import type { ApiErrorResponse, ApiSuccessResponse } from '../models/api-response.model';
import { environment } from '../../../environments/environment';

export interface ApiHealth {
  status: 'healthy' | 'unhealthy';
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ApiHealthService {
  private readonly http = inject(HttpClient);
  readonly healthUrl = `${environment.apiUrl.replace(/\/$/, '')}/health`;

  check(): Observable<ApiHealth> {
    return this.http.get<ApiSuccessResponse<string>>(this.healthUrl).pipe(
      map<ApiSuccessResponse<string>, ApiHealth>((response) => {
        if (response?.success !== true || typeof response.data !== 'string') {
          throw new Error('A API retornou uma resposta de saúde inválida.');
        }

        return { status: 'healthy', message: response.data };
      }),
      catchError((error: unknown) =>
        of<ApiHealth>({ status: 'unhealthy', message: this.getErrorMessage(error) }),
      ),
    );
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const response = error.error as ApiErrorResponse | null;
      const apiMessage = response?.error?.message;

      if (typeof apiMessage === 'string' && apiMessage.trim()) {
        return apiMessage;
      }
      return 'Falha ao verificar a API (HTTP ' + error.status + ').';
    }

    if (error instanceof Error && error.message.trim()) {
      return error.message;
    }
    return 'Não foi possível verificar a saúde da API.';
  }
}
