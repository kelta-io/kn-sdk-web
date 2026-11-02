import type { ApiSession } from './client.ts';

/** A fixed PAT session: a 401 is surfaced without refreshing or retrying the token. */
export function tokenSession(token: string, onUnauthorized: () => void = () => {}): ApiSession {
  return {
    accessToken: () => token,
    refresh: async () => false,
    unauthorized: onUnauthorized,
  };
}
