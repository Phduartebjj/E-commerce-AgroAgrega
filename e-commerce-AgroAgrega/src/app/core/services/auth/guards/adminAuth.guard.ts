import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { Auth } from '../auth.service';
import { TokenAuth } from '../token.service';

export const authAdminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(Auth);
  const tokenAuth = inject(TokenAuth);
  const router = inject(Router);

  if (auth.isLoggedIn() && tokenAuth.getUser()?.role === 'ADMIN') {
    return true;
  }

  return router.createUrlTree(['/admin/login'], {
    queryParams: { returnUrl: state.url },
  });
};
