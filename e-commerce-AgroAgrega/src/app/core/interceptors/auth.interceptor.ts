import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Auth } from '../services/auth/auth.service';
import { TokenAuth } from '../services/auth/token.service';

const AUTH_ENDPOINTS_WITHOUT_REFRESH = new Set([
  '/google',
  '/login',
  '/register',
  '/refresh',
  '/logout',
  '/forgot-password',
  '/reset-password',
]);

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const document = inject(DOCUMENT);
  const auth = inject(Auth);
  const tokenAuth = inject(TokenAuth);

  const apiBaseUrl = new URL(
    environment.apiUrl,
    document.location?.origin || 'http://localhost',
  );

  let requestUrl: URL;

  try {
    requestUrl = new URL(request.url, apiBaseUrl.origin);
  } catch {
    return next(request);
  }

  const apiPath = apiBaseUrl.pathname.replace(/\/+$/, '');
  const isApiRequest =
    requestUrl.origin === apiBaseUrl.origin &&
    (requestUrl.pathname === apiPath ||
      requestUrl.pathname.startsWith(`${apiPath}/`));

  if (!isApiRequest || request.headers.has('Authorization')) {
    return next(request);
  }

  const authPath = `${apiPath}/auth`;
  const authEndpoint = requestUrl.pathname.startsWith(`${authPath}/`)
    ? requestUrl.pathname.slice(authPath.length)
    : '';

  if (AUTH_ENDPOINTS_WITHOUT_REFRESH.has(authEndpoint)) {
    return next(request);
  }

  const accessToken = tokenAuth.getAccessToken();

  const authenticatedRequest = accessToken
    ? request.clone({
        setHeaders: {
          Authorization: `Bearer ${accessToken}`,
        },
      })
    : request;

  return next(authenticatedRequest).pipe(
    catchError((error: unknown) => {
      if (
        !(error instanceof HttpErrorResponse) ||
        error.status !== 401 ||
        !accessToken ||
        !tokenAuth.hasApiSession()
      ) {
        return throwError(() => error);
      }

      const latestAccessToken = tokenAuth.getAccessToken();

      if (latestAccessToken && latestAccessToken !== accessToken) {
        return next(
          request.clone({
            setHeaders: {
              Authorization: `Bearer ${latestAccessToken}`,
            },
          }),
        );
      }

      return auth.refreshSession().pipe(
        switchMap((refreshed) => {
          const renewedToken = tokenAuth.getAccessToken();

          if (!refreshed || !renewedToken) {
            return throwError(() => error);
          }

          const retryRequest = request.clone({
            setHeaders: {
              Authorization: `Bearer ${renewedToken}`,
            },
          });

          // O retry segue apenas pelos próximos interceptors, sem repetir este.
          return next(retryRequest);
        }),
      );
    }),
  );
};
