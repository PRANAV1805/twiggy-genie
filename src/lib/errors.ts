export type TwiggyErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "CONFLICT"
  | "RESTAURANT_CLOSED"
  | "ALLERGEN_VIOLATION"
  | "DIET_VIOLATION"
  | "CART_RESTAURANT_MISMATCH"
  | "EMPTY_CART"
  | "CONFIRMATION_REQUIRED"
  | "CONFIRMATION_INVALID"
  | "CONFIRMATION_EXPIRED"
  | "CONFIRMATION_USED"
  | "CART_CHANGED"
  | "HIGH_VALUE_CONFIRM_REQUIRED"
  | "INVALID_ORDER_STATE"
  | "LLM_UNAVAILABLE";

export class TwiggyError extends Error {
  readonly code: TwiggyErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: TwiggyErrorCode,
    message: string,
    status = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "TwiggyError";
    this.code = code;
    this.status = status;
    this.details = details;
  }

  toJSON() {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details ? { details: this.details } : {}),
      },
    };
  }
}

export function isTwiggyError(err: unknown): err is TwiggyError {
  return err instanceof TwiggyError;
}
