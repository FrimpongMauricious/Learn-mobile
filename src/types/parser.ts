/**
 * Response body of POST /parse. The parser's exact field set can vary by file
 * type, so this is a permissive record rather than a strict shape — the app
 * only ever forwards it verbatim into POST /generate-questions.
 */
export type ParsedSlideFile = Record<string, unknown>;

export interface PickedFile {
  uri: string;
  name: string;
  size: number;
  mimeType: string | null;
}
