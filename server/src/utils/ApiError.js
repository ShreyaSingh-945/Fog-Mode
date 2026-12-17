/**
 * Custom operational API error with HTTP status code and optional details.
 */
export class ApiError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
