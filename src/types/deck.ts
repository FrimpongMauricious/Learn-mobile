export type Level = 'SECONDARY' | 'TERTIARY';

export interface Deck {
  id: number;
  title: string;
  subject: string;
  level: Level;
  sourceFileRef: string;
  /** UUID of the owning user — a string, never coerce with Number(). */
  ownerId: string;
  createdAt?: string;
}

export interface DeckCreatePayload {
  title: string;
  subject: string;
  level: Level;
  sourceFileRef: string;
  ownerId: string;
}
