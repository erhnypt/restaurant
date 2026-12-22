import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { ApiError } from './api';
import { errorMessage } from './queryClient';

/** API hatasını forma yazar: alan hataları alana, kalanı `errors.root`'a. */
export function applyApiError<T extends FieldValues>(
  form: UseFormReturn<T, unknown, FieldValues> | UseFormReturn<T>,
  err: unknown,
  codeFields: Partial<Record<string, Path<T>>> = {},
): void {
  const f = form as UseFormReturn<T>;
  if (err instanceof ApiError) {
    const byCode = codeFields[err.code];
    if (byCode) return f.setError(byCode, { message: err.message }, { shouldFocus: true });
    if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details)) {
      const known = Object.keys(f.getValues() as object);
      let applied = false;
      for (const d of err.details as { path: string; message: string }[]) {
        if (!known.includes(d.path.split('.')[0]!)) continue;
        f.setError(d.path as Path<T>, { message: d.message });
        applied = true;
      }
      if (applied) return;
    }
  }
  f.setError('root', { message: errorMessage(err) });
}
