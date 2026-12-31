// Правила устройства кода, за которыми иначе пришлось бы следить глазами.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { expect, test } from "vitest";
import { AD_STATUSES, AD_TYPES } from "./ads";
import { CANVAS_STAGES, MATERIAL_KINDS, RUG_KINDS, RUG_STEPS, SKEIN_STATES, USAGE_KINDS, USER_ICONS } from "./domain";

const isHelper = (f: string) => /\.test\.ts$|^worker\/testing\.ts$/.test(f);
const code = Object.fromEntries(
  ["shared", "worker", "src"]
    .flatMap((dir) => readdirSync(dir, { recursive: true }).map((f) => `${dir}/${String(f).replaceAll("\\", "/")}`))
    .filter((f) => /\.tsx?$/.test(f) && !isHelper(f))
    .map((f) => [f, readFileSync(f, "utf8")]),
);
const files = Object.keys(code);
const importsOf = (f: string) =>
  [...code[f].matchAll(/(?:from|import) "(\.[^"]+)"/g)].flatMap(([, path]) => {
    const base = posix.join(posix.dirname(f), path);
    return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((x) => code[x] !== undefined) ?? [];
  });

test("слои: общее ни от кого не зависит, экраны и сервер не видят друг друга, ui и lib не знают о страницах", () => {
  const allowed: [part: string, sees: RegExp][] = [
    ["shared/", /^shared\//],
    ["worker/", /^(shared|worker)\//],
    ["src/lib/", /^(shared|src\/(lib|i18n))\//],
    ["src/ui/", /^(shared|src\/(lib|i18n|ui))\//],
    ["src/", /^(shared|src)\//],
  ];
  const wrong = files.flatMap((f) => {
    const [, sees] = allowed.find(([part]) => f.startsWith(part))!;
    return importsOf(f)
      .filter((to) => !sees.test(to))
      .map((to) => `${f} → ${to}`);
  });
  expect(wrong).toEqual([]);
});

test("файлы не ссылаются друг на друга по кругу", () => {
  const done = new Set<string>(),
    circles: string[] = [];
  const visit = (f: string, path: string[]) => {
    if (path.includes(f)) circles.push([...path.slice(path.indexOf(f)), f].join(" → "));
    if (done.has(f) || path.includes(f)) return;
    for (const to of importsOf(f)) visit(to, [...path, f]);
    done.add(f);
  };
  for (const f of files) visit(f, []);
  expect(circles).toEqual([]);
});

test("всё, что экспортируется, кому-то нужно", () => {
  const tests = ["shared", "worker", "src", "visual"]
    .flatMap((dir) => readdirSync(dir, { recursive: true }).map((f) => `${dir}/${f}`))
    .filter((f) => /\.ts$/.test(f) && existsSync(f) && code[f.replaceAll("\\", "/")] === undefined)
    .map((f) => readFileSync(f, "utf8"));
  const unused = files.flatMap((f) =>
    [...code[f].matchAll(/^export (?:async )?(?:const|function|type|class) (\w+)/gm)]
      .map(([, name]) => name)
      .filter((name) => {
        const word = new RegExp(`\\b${name}\\b`);
        return !files.some((x) => x !== f && word.test(code[x])) && !tests.some((x) => word.test(x));
      })
      .map((name) => `${f}: ${name}`),
  );
  expect(unused).toEqual([]);
});

test("перечисления в базе те же, что в коде", () => {
  const schema = readFileSync("schema.sql", "utf8");
  /** Значения из CHECK (поле IN (…)) этой таблицы. */
  const inBase = (table: string, field: string) => {
    const [, body] = new RegExp(`CREATE TABLE IF NOT EXISTS ${table} \\(([\\s\\S]*?)\\n\\);`).exec(schema)!,
      [, list] = new RegExp(`CHECK \\(${field} IN \\(([^)]*)\\)`).exec(body)!;
    return list.replaceAll("'", "").split(",").sort();
  };
  const sorted = (list: readonly string[]) => [...list].sort();
  expect(inBase("users", "icon")).toEqual(sorted(USER_ICONS));
  expect(inBase("statuses", "stage")).toEqual(sorted(RUG_STEPS));
  expect(inBase("materials", "kind")).toEqual(sorted(MATERIAL_KINDS));
  expect(inBase("canvases", "stage")).toEqual(sorted(CANVAS_STAGES));
  // «В продаже» у ковра отдельная отметка, а «списан» не этап пути.
  expect(inBase("rugs", "stage")).toEqual(sorted([...RUG_STEPS.filter((x) => x !== "listed"), "scrapped"]));
  expect(inBase("ads", "type")).toEqual(sorted(AD_TYPES));
  expect(inBase("ads", "status")).toEqual(sorted(AD_STATUSES));
  expect(inBase("skeins", "state")).toEqual(sorted(SKEIN_STATES));
  expect(inBase("rug_norms", "id")).toEqual(sorted(RUG_KINDS));
  expect(inBase("rug_usage", "kind")).toEqual(sorted(USAGE_KINDS));
});
