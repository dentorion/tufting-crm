// ZIP без сжатия: файлы экспорта небольшие, а формат от этого остаётся простым.

/** Начала трёх видов заголовков и многочлен контрольной суммы, по описанию формата ZIP. */
const FILE_HEADER = 0x04034b50;
const INDEX_HEADER = 0x02014b50;
const END_HEADER = 0x06054b50;
const CRC_POLYNOMIAL = 0xedb88320;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? (c >>> 1) ^ CRC_POLYNOMIAL : c >>> 1;
  return c;
});
export function crc32(data: Uint8Array): number {
  let c = ~0;
  for (const byte of data) c = (c >>> 8) ^ CRC_TABLE[(c ^ byte) & 255];
  return ~c >>> 0;
}

/** Числа заголовка подряд, младший байт первым: [значение, сколько байт]. */
function header(...fields: [value: number, bytes: 2 | 4][]): Uint8Array {
  return Uint8Array.from(fields.flatMap(([v, size]) => Array.from({ length: size }, (_, i) => (v >>> (8 * i)) & 255)));
}
function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

const VERSION = 20;
const UTF8_NAMES = 0x800;
/** 1 января 1980: настоящее время файла внутри архива никому не нужно. */
const DOS_DATE = 0x21;

export function zip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder(),
    body: Uint8Array[] = [],
    index: Uint8Array[] = [];
  let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path),
      data = encoder.encode(text);
    // Общая часть двух заголовков: перед самим файлом и в списке в конце архива.
    const about: [number, 2 | 4][] = [
      [VERSION, 2],
      [UTF8_NAMES, 2],
      [0, 2],
      [0, 2],
      [DOS_DATE, 2],
      [crc32(data), 4],
      [data.length, 4],
      [data.length, 4],
      [name.length, 2],
      [0, 2],
    ];
    const local = [header([FILE_HEADER, 4], ...about), name, data];
    body.push(...local);
    index.push(header([INDEX_HEADER, 4], [VERSION, 2], ...about, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), name);
    offset += local.reduce((n, p) => n + p.length, 0);
  }
  const count = Object.keys(files).length,
    indexSize = index.reduce((n, p) => n + p.length, 0);
  const end = header([END_HEADER, 4], [0, 2], [0, 2], [count, 2], [count, 2], [indexSize, 4], [offset, 4], [0, 2]);
  return join([...body, ...index, end]);
}
