export class StravaError extends Error {
  constructor(message: string, readonly status?: number, readonly body?: unknown) {
    super(message);
    this.name = 'StravaError';
  }
}

/** The stored tokens are missing, revoked or cannot be refreshed: the user must sign in again. */
export class StravaAuthError extends StravaError {
  constructor(message: string, status?: number, body?: unknown) {
    super(message, status, body);
    this.name = 'StravaAuthError';
  }
}

/** Client ID / secret are missing or rejected. */
export class StravaCredentialsError extends StravaError {
  constructor(message: string, status?: number, body?: unknown) {
    super(message, status, body);
    this.name = 'StravaCredentialsError';
  }
}

export class RateLimitedError extends StravaError {
  constructor(readonly resumesAt: number) {
    super(`Strava rate limit reached; resumes at ${new Date(resumesAt).toISOString()}`, 429);
    this.name = 'RateLimitedError';
  }
}
