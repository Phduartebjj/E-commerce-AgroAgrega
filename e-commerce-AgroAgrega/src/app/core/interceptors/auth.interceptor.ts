import { DOCUMENT } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { environment } from '../../../environments/environment';
import { TokenAuth } from '../services/auth/token.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const document = inject(DOCUMENT);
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

  const accessToken = tokenAuth.getAccessToken();

  if (!accessToken || !tokenAuth.checkToken()) {
    return next(request);
  }

  const authenticatedRequest = request.clone({
    setHeaders: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  return next(authenticatedRequest);
};