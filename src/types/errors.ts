/**
 * Error body the Spring Boot backend returns, e.g.
 * {"timestamp": "...", "status": 403, "error": "Forbidden", "message": "User ... does not own deck ...", "details": null}.
 * Every field is optional because not every error path uses this shape.
 */
export interface BackendErrorBody {
  status?: number;
  error?: string;
  message?: unknown;
  details?: unknown;
}
