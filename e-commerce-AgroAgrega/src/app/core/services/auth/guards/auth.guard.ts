import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { Auth } from '../auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  if (typeof window === 'undefined') {
    return true;
  }

  const authService = inject(Auth);
  const router = inject(Router);

  return authService.ensureSession().pipe(
    map((loggedIn) => {
      if (loggedIn) {
        return true;
      }

      return router.createUrlTree(['/login'], {
        queryParams: {
          returnUrl: state.url,
        },
      });
    }),
  );
};
