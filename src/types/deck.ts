export type Level = 'SECONDARY' | 'TERTIARY';

export interface Deck {
  id: number;
  title: string;
  subject: string;
  level: Level;
  sourceFileRef: string;
  ownerId: number;
  createdAt?: string;
}

export interface DeckCreatePayload {
  title: string;
  subject: string;
  level: Level;
  sourceFileRef: string;
  ownerId: number;
}
