/** Ошибка, понятная человеку: по code экран находит текст «err.<code>» в словаре. */
export class AppError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export function must(ok: unknown, code: string): asserts ok {
  if (!ok) throw new AppError(code);
}
