import { inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

/**
 * Guard that allows access only when the user is authenticated.
 * Redirects to /auth/login when not authenticated.
 * On the server (SSR), we allow the route so the page can render; the real check runs in the browser after hydration so reload keeps the user on the dashboard when they have a token.
 */
export const authGuard: CanActivateFn = () => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true; // SSR: no localStorage; let client run the guard after hydration
  }
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree(['/auth/login']);
};

/**
 * Guard that prevents authenticated users from accessing public/auth pages.
 * Redirects to /user/dashboard if already logged in.
 */
export const guestGuard: CanActivateFn = () => {
  const platformId = inject(PLATFORM_ID);
  if (!isPlatformBrowser(platformId)) {
    return true;
  }
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.isAuthenticated()) {
    return router.createUrlTree(['/user/dashboard']);
  }
  return true;
};
