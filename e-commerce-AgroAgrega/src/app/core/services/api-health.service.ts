import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ApiHealth {
  status: string;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ApiHealthService {
  private readonly http = inject(HttpClient);
  readonly healthUrl = `${environment.apiUrl.replace(/\/$/, '')}/health`;

  check(): Observable<ApiHealth> {
    return this.http.get<ApiHealth>(this.healthUrl);
  }
}
