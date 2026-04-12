import { HttpErrorResponse } from '@angular/common/http';

/**
 * Extracts a user-friendly error message from an HTTP error, handling status codes
 * and both JSON and non-JSON error bodies.
 */
export function getErrorMessage(err: unknown, fallbacks: Partial<Record<number, string>> = {}): string {
  const defaultFallbacks: Record<number, string> = {
    400: 'Invalid request. Please check your input.',
    401: 'Invalid email or password.',
    403: 'You are not allowed to perform this action.',
    404: 'The requested resource was not found.',
    409: 'This resource already exists.',
    422: 'The request could not be processed.',
    500: 'Something went wrong. Please try again later.',
    ...fallbacks,
  };

  if (err instanceof HttpErrorResponse) {
    const status = err.status;
    const body = err.error;

    if (body != null && typeof body === 'object' && 'message' in body) {
      const msg = (body as { message: string | string[] }).message;
      if (Array.isArray(msg)) return msg.join(' ');
      if (typeof msg === 'string') return msg;
    }

    return defaultFallbacks[status] ?? err.message ?? 'An error occurred.';
  }

  if (err instanceof Error) return err.message;
  return 'An error occurred.';
}
