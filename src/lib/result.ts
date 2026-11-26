/**
 * Return type for every server action. Actions never throw to the UI;
 * expected failures come back as { ok: false } with a user-facing message.
 */
export type FieldErrors = Partial<Record<string, string[]>>

export type ActionResult<T = undefined> =
  { ok: true; data: T; message?: string } | { ok: false; error: string; fieldErrors?: FieldErrors }

/** Initial state for useActionState before the first submit. */
export type FormState<T = undefined> = ActionResult<T> | null

export function ok<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message }
}

export function fail(error: string, fieldErrors?: FieldErrors): ActionResult<never> {
  return { ok: false, error, fieldErrors }
}
