import 'server-only'

/**
 * Single place to report unexpected server errors.
 * Never pass personal data (emails, names, message bodies) in `context`.
 * Error monitoring (D-24) plugs in here later; for the demo phase this logs.
 */
export function reportError(
  error: unknown,
  context: { where: string; [key: string]: string | number | boolean },
) {
  const message = error instanceof Error ? error.message : String(error)
  console.error(`[error] ${context.where}: ${message}`, { ...context })
}
