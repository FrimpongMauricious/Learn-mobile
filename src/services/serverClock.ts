/**
 * The backend's clock, as seen from this phone. Battle timers (phaseEndsAt) are server epoch ms,
 * so every countdown reads serverNow() instead of Date.now(). Stays at offset 0 until a response
 * with serverTime arrives (and always in mock mode).
 */

let clockOffsetMs = 0;

/**
 * Updates the offset from a response's serverTime: serverTime was read roughly half-way through
 * the round trip, so at receivedAt the server's clock reads serverTime + rtt / 2.
 * The latest measurement always wins.
 */
export function recordServerTime(serverTime: number, sentAt: number, receivedAt: number): void {
  if (!Number.isFinite(serverTime) || receivedAt < sentAt) {
    return;
  }
  const halfRoundTrip = (receivedAt - sentAt) / 2;
  clockOffsetMs = serverTime - receivedAt + halfRoundTrip;
}

/** Date.now() corrected to the server's clock. */
export function serverNow(): number {
  return Date.now() + clockOffsetMs;
}

export function getClockOffsetMs(): number {
  return clockOffsetMs;
}
