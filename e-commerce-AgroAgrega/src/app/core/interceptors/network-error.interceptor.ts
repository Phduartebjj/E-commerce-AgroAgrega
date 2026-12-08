import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';

export const NETWORK_ERROR_MESSAGE =
  'Não foi possível conectar à API. Verifique sua conexão e tente novamente.';

/** Reports a stable message for network failures; authentication headers belong to a separate interceptor. */
export const networkErrorInterceptor: HttpInterceptorFn = (request, next) =>
  next(request).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 0) {
        return throwError(() => new Error(NETWORK_ERROR_MESSAGE));
      }
      return throwError(() => error);
    }),
  );
