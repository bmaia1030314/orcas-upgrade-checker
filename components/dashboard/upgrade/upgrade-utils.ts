export type ClassNameValue = string | false | null | undefined;

export const UPGRADE_FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#72C1F2] focus-visible:ring-offset-2';

export function cx(...classNames: ClassNameValue[]): string {
  return classNames.filter(Boolean).join(' ');
}

export function toggleSetItem<T>(current: ReadonlySet<T>, item: T): Set<T> {
  const next = new Set(current);

  if (next.has(item)) {
    next.delete(item);
  } else {
    next.add(item);
  }

  return next;
}

export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'string' && error.length > 0) {
    return error;
  }

  return fallback;
}
