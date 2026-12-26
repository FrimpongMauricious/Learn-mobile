export interface User {
  /** UUID assigned by the backend — always a string, never coerce with Number(). */
  id: string;
  email: string;
  username: string;
  isPremium: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  username: string;
  password: string;
}

/** POST /api/auth/refresh: a new access token (15 min) and a new, rotated refresh token (30 days). */
export interface TokenPairResponse {
  accessToken: string;
  refreshToken: string;
}

/** POST /api/auth/login and /api/auth/register. */
export interface AuthResponse extends TokenPairResponse {
  user: User;
}
