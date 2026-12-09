import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../services/auth';
import { Role } from '../models/user';

// Laat enkel ingelogde gebruikers door. Staat er in de route data.roles, dan ook enkel die rollen.
// Let op: de guard is gemak voor de gebruiker, geen beveiliging. De API controleert alles opnieuw.
export const authGuard: CanActivateFn = async (route) => {
  // Eerst alles opvragen met inject(), pas daarna await
  const auth = inject(Auth);
  const router = inject(Router);

  await auth.loadMe();   // is de cookie nog geldig?

  if (!auth.isLoggedIn()) {
    return router.createUrlTree(['/login']);
  }

  const roles = route.data['roles'] as Role[] | undefined;
  if (roles && !auth.hasRole(...roles)) {
    return router.createUrlTree(['/']);   // ingelogd, maar niet voor jou: terug naar het dashboard
  }
  return true;
};

// Voor de loginpagina: wie al ingelogd is, hoeft daar niet meer te zijn.
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(Auth);
  const router = inject(Router);

  await auth.loadMe();
  return auth.isLoggedIn() ? router.createUrlTree(['/']) : true;
};
