import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { Auth } from '../auth.service';

export const guestGuard: CanActivateFn = () => {
  const authService = inject(Auth);
  const router = inject(Router);

  return authService.ensureSession().pipe(
    map((loggedIn) => (loggedIn ? router.createUrlTree(['/']) : true)),
  );
};
