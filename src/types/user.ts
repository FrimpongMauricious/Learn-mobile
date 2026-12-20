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
