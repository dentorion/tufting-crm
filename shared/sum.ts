/** Сумма по списку: of говорит, что складывать. */
export const sumOf = <T>(list: readonly T[], of: (x: T) => number) => list.reduce((sum, x) => sum + of(x), 0);
