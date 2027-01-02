// Что экран узнаёт о ковре по макету, а база хранит строкой JSON.

/** Цвет ковра, rugs.colors. share: доля площади ковра в тысячных. */
export type MockupColor = { hex: string; share: number };
export const WHOLE_SHARE = 1000;
export const MAX_MOCKUP_COLORS = 24;

/** Место ковра на сохранённом макете, rugs.spots: точка внутри него, доли ширины и высоты картинки, и сколько картинки оно занимает. */
export type SpotMark = { x: number; y: number; size: number };
/** Точнее точки картинки: её сторона меньше двух тысяч. */
export const WHOLE_SIDE = 100_000;
export const WHOLE_PICTURE = 1_000_000;
export const MAX_SPOTS = 100;
