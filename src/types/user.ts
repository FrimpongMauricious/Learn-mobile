/** How a user got Premium: bought in the app store, or granted by us (e.g. a promo). */
export type PremiumSource = 'store' | 'granted';

export interface User {
  /** UUID assigned by the backend — always a string, never coerce with Number(). */
  id: string;
  email: string;
  username: string;
  isPremium: boolean;
  /** Not sent by older backends yet: treat a missing value as unknown (null). */
  premiumSource?: PremiumSource | null;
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
