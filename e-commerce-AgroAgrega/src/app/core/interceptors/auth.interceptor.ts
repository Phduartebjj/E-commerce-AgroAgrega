import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiSessionService } from '../services/auth/api-session.service';
import { Auth } from '../services/auth/auth.service';

function getApiPath(requestUrl: string, baseUri: string): string | null {
  try {
    const apiUrl = new URL(`${environment.apiUrl.replace(/\/+$/, '')}/`, baseUri);

    const targetUrl = new URL(requestUrl, apiUrl);
    const basePath = apiUrl.pathname.replace(/\/+$/, '');

    const sameOrigin = targetUrl.origin === apiUrl.origin;
    const sameApiPath =
      targetUrl.pathname === basePath || targetUrl.pathname.startsWith(`${basePath}/`);

    if (!sameOrigin || !sameApiPath) {
      return null;
    }

    return targetUrl.pathname.slice(basePath.length).replace(/^\/+/, '');
  } catch {
    return null;
  }
}

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(ApiSessionService);
  const auth = inject(Auth);
  const router = inject(Router);
  const document = inject(DOCUMENT);

  const apiPath = getApiPath(request.url, document.baseURI);

  if (apiPath === null) {
    return next(request);
  }

  const publicAuthEndpoint =
    /^auth\/(login|google|register|forgot-password|reset-password)\/?$/.test(apiPath);

  const accessToken = session.getAccessToken();

  if (publicAuthEndpoint) {
    return next(request);
  }

  const authenticatedRequest = accessToken
    ? request.clone({
        setHeaders: {
          Authorization: `Bearer ${accessToken}`,
        },
      })
    : request;

  return next(authenticatedRequest).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        auth.logout();

        if (!router.url.startsWith('/login')) {
          void router.navigate(['/login'], {
            queryParams: {
              returnUrl: router.url,
            },
          });
        }
      }

      return throwError(() => error);
    }),
  );
};
