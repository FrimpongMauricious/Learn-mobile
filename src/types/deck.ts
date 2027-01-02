export type Level = 'SECONDARY' | 'TERTIARY';

export interface Deck {
  /** UUID — a string, never coerce with Number(). */
  id: string;
  title: string;
  subject: string;
  level: Level;
  sourceFileRef: string;
  /** UUID of the owning user — a string, never coerce with Number(). */
  ownerId: string;
  /** True when the backend has the deck's stored /parse content, so its questions can be regenerated. */
  canRegenerate: boolean;
  /** Number of questions in the deck, as sent by GET /api/decks/mine. */
  questionCount: number;
  createdAt?: string;
}

export interface DeckCreatePayload {
  title: string;
  subject: string;
  level: Level;
  sourceFileRef: string;
  /** The /parse JSON, stringified; stored so the deck's questions can be regenerated later. */
  parsedContent?: string;
  /** The generation ticket this deck uses up (free-plan quota). */
  ticketId?: string;
}

/** Body of PATCH /api/decks/{id}. */
export interface DeckRenamePayload {
  title: string;
}

/** Response of GET /api/decks/{id}/parsed-content. */
export interface DeckParsedContentResponse {
  /** The /parse JSON the deck was created from, as a string. */
  parsedContent: string;
}
