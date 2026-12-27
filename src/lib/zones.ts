import { plainName } from "../../shared/names";

const MINUTES_PER_HOUR = 60;

export const deviceZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Время в поясе: «21:05». */
export const timeIn = (zone: string, now = new Date()) =>
  now.toLocaleTimeString("ru", { timeZone: zone, hour: "2-digit", minute: "2-digit" });

/** Сдвиг от UTC в минутах на этот момент, с учётом летнего времени. */
export function offsetIn(zone: string, now = new Date()): number {
  const name = new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "longOffset" })
    .formatToParts(now)
    .find((p) => p.type === "timeZoneName")!.value;
  const m = /([+-])(\d\d):(\d\d)/.exec(name);
  return m ? Number(`${m[1]}1`) * (Number(m[2]) * MINUTES_PER_HOUR + Number(m[3])) : 0;
}

/** «Europe/Warsaw, UTC+1». */
export function zoneLabel(zone: string, now = new Date()): string {
  const offset = offsetIn(zone, now),
    minutes = Math.abs(offset) % MINUTES_PER_HOUR;
  const hours = `${offset < 0 ? "−" : "+"}${Math.floor(Math.abs(offset) / MINUTES_PER_HOUR)}`;
  return `${zone.replaceAll("_", " ")}, UTC${hours}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}`;
}

export function findZones(query: string): string[] {
  const readable = (zone: string) => plainName(zone.replaceAll("_", " "));
  return Intl.supportedValuesOf("timeZone").filter((z) => readable(z).includes(readable(query)));
}
