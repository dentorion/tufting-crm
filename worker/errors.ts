import type { ErrorCode } from "../shared/errors";

/** Ошибка, понятная человеку: по code экран находит текст «err.<code>» в словаре. subject подставляется в этот текст. */
export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    public subject?: string,
  ) {
    super(code);
  }
}

export function must(ok: unknown, code: ErrorCode, subject?: string): asserts ok {
  if (!ok) throw new AppError(code, subject);
}
