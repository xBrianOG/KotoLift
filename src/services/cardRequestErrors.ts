/** Convert known API rejection statuses to safe, actionable UI text. Never show raw server details. */
export function isCardSessionRejected(error: unknown): boolean {
  return error instanceof Error && error.name === 'CardApiError' &&
    'status' in error && (error.status === 401 || error.status === 403);
}
