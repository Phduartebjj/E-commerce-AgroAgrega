import { HttpErrorResponse } from '@angular/common/http';

function extractMessage(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }

  if (Array.isArray(value)) {
    const messages = value.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    );

    return messages.length ? messages.join(' ') : undefined;
  }

  if (typeof value === 'object' && value !== null && 'message' in value) {
    return extractMessage(value.message);
  }

  return undefined;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;

    if (typeof body === 'object' && body !== null) {
      const directMessage = extractMessage('message' in body ? body.message : undefined);
      const nestedMessage = extractMessage('error' in body ? body.error : undefined);

      return directMessage ?? nestedMessage ?? fallback;
    }

    return extractMessage(body) ?? fallback;
  }

  if (error instanceof Error && !/^Http failure response\b/i.test(error.message)) {
    return error.message.trim() || fallback;
  }

  return fallback;
}
