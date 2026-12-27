/** Ошибка, понятная человеку: по code экран находит текст «err.<code>» в словаре. subject подставляется в этот текст. */
export class AppError extends Error {
  constructor(
    public code: string,
    public subject?: string,
  ) {
    super(code);
  }
}

export function must(ok: unknown, code: string, subject?: string): asserts ok {
  if (!ok) throw new AppError(code, subject);
}
