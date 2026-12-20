// Custom application error class with HTTP status, error code, message, and optional details.
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  // Constructs a new AppError instance with the given HTTP status, error code, message, and optional details.
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
