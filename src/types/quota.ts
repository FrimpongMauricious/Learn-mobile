/** GET /api/quota: the free plan's daily generation allowance. */
export interface Quota {
  premium: boolean;
  /** Free generations per day. */
  dailyLimit: number;
  /** Generations used today (tickets count once requested; released ones are given back). */
  used: number;
  /** Extra generations earned today from rewarded ads. */
  bonus: number;
  /** What's left today, bonus included. */
  remaining: number;
  /** How many more ad rewards can be earned today. */
  rewardedRemainingToday: number;
  /** ISO time the daily allowance resets. */
  resetsAt: string;
}

export type GenerationKind = 'UPLOAD' | 'REGENERATE';

/** POST /api/generations/tickets → 201. */
export interface GenerationTicketResponse {
  /** The value to send to the parser in X-Generation-Ticket. */
  ticket: string;
  /** The id to send as ticketId when saving, and to release. */
  ticketId: string;
  /** ISO time after which the ticket can't be used. */
  expiresAt: string;
  quota: Quota;
}
