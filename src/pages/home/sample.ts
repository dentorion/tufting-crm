import type { MaterialKind } from "../../../shared/domain";

// «Рыба»: числа из таблицы заказчика, пока нет настоящих расчётов. На экране не помечены: так попросил заказчик.
// Суммы в грошах. Появился расчёт — удаляем строку отсюда.
export const sample = {
  onCanvasCost: 7200,
  inStockSum: 0,
  cost: [
    { kind: "backing", unit: 1985, canvas: 1985 },
    { kind: "canvas", unit: 1825, canvas: 1825 },
    { kind: "glue", unit: 5738, canvas: 1913 },
    { kind: "spray", unit: 1100, canvas: 1100 },
    { kind: "stick", unit: 3000, canvas: 375 },
  ] satisfies { kind: MaterialKind; unit: number; canvas: number }[],
};
