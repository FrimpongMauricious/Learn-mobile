import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { releaseGenerationTicket, requestGenerationTicket } from '../api/backendApi';
import { GenerationKind, Quota } from '../types';

/**
 * Generation tickets (free-plan quota). A ticket is requested before the parser is called, sent with
 * every parser job and the final save, and released when the flow ends without saving.
 *
 * Tickets in use are also written to storage (per user), so a ticket left behind when the app was
 * closed mid-job is released on the next launch (releaseLeftoverTickets).
 */

export interface HeldTicket {
  /** For the parser's X-Generation-Ticket header. */
  ticket: string;
  /** For ticketId when saving, and for release. */
  ticketId: string;
  /** Epoch ms; NaN when the server sent something unreadable (then it's treated as expired). */
  expiresAt: number;
}

/** Renew a ticket this long before it expires, so it doesn't lapse mid-request. */
const EXPIRY_MARGIN_MS = 30_000;

const storageKey = (userId: string) => `learn.heldTickets.${userId}`;

/** Tickets held by jobs running in this app session (never released as leftovers). */
const activeTicketIds = new Set<string>();

function log(message: string, err?: unknown) {
  if (__DEV__) {
    console.log(`[tickets] ${message}`, err instanceof Error ? err.message : '');
  }
}

async function readHeld(userId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

// Storage updates run one after another so concurrent adds/removes don't overwrite each other.
let storageQueue: Promise<void> = Promise.resolve();
function updateHeld(userId: string, change: (ids: string[]) => string[]): Promise<void> {
  storageQueue = storageQueue
    .then(async () => {
      const next = change(await readHeld(userId));
      await AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
    })
    .catch((err) => log('could not update held tickets', err));
  return storageQueue;
}

export function isTicketExpired(ticket: HeldTicket): boolean {
  return !(ticket.expiresAt - EXPIRY_MARGIN_MS > Date.now());
}

/**
 * Requests a ticket and records it as held. Rejects with the request's error: a 403 QUOTA_EXCEEDED
 * can be recognised with isQuotaExceeded / quotaExceededFrom. onQuota receives the updated quota.
 */
export async function acquireTicket(
  userId: string,
  kind: GenerationKind,
  deckId: string | undefined,
  onQuota?: (quota: Quota) => void
): Promise<HeldTicket> {
  const response = await requestGenerationTicket(kind, deckId);
  activeTicketIds.add(response.ticketId);
  await updateHeld(userId, (ids) => [...ids.filter((id) => id !== response.ticketId), response.ticketId]);
  if (response.quota) {
    onQuota?.(response.quota);
  }
  return { ticket: response.ticket, ticketId: response.ticketId, expiresAt: Date.parse(response.expiresAt) };
}

/** The ticket was used up by a successful save: stop tracking it (nothing to release). */
export function forgetTicket(userId: string, ticketId: string): void {
  activeTicketIds.delete(ticketId);
  updateHeld(userId, (ids) => ids.filter((id) => id !== ticketId));
}

/**
 * Gives a ticket back. Fire-and-forget: never throws. If the server can't be reached the ticket
 * stays in storage and is released on the next launch (or simply expires).
 */
export function releaseTicket(userId: string, ticketId: string): void {
  activeTicketIds.delete(ticketId);
  releaseGenerationTicket(ticketId)
    .then(() => updateHeld(userId, (ids) => ids.filter((id) => id !== ticketId)))
    .catch((err) => {
      // A 4xx means the server won't take it back (unknown, used, expired): nothing left to release.
      if (axios.isAxiosError(err) && err.response && err.response.status < 500) {
        updateHeld(userId, (ids) => ids.filter((id) => id !== ticketId));
      }
      log('could not release a ticket', err);
    });
}

/** On launch / sign-in: releases tickets a previous session left behind (app closed mid-job). */
export async function releaseLeftoverTickets(userId: string): Promise<void> {
  const leftovers = (await readHeld(userId)).filter((id) => !activeTicketIds.has(id));
  leftovers.forEach((id) => releaseTicket(userId, id));
}
