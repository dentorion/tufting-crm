import { defineConfig } from "vitest/config";

/** Проверка внешнего вида. Отдельно от обычных тестов: ей нужны собранные экраны и браузер. */
export default defineConfig({
  test: { include: ["visual/*.visual.ts"], testTimeout: 120_000, hookTimeout: 60_000 },
});
