// npm run demo:fill и npm run demo:clear. Список созданного лежит рядом с базой, в demo.json.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { getPlatformProxy } from "wrangler";
import type { Bindings } from "../worker/index";
import { clear } from "./clear";
import { fill, type Manifest } from "./fill";

const APP_URL = "http://127.0.0.1:8787/";
const isAppRunning = () =>
  fetch(APP_URL).then(
    () => true,
    () => false,
  );

/** other: папка с копией базы для проверки. Без неё работаем с настоящей. */
export async function run(command: string, other?: string) {
  const folder = other ?? join(homedir(), "tufting-data");
  const list = join(folder, "demo.json"),
    hasDemo = existsSync(list);
  if (!existsSync(join(folder, "v3"))) return fail(`Базы в папке ${folder} нет: сначала запусти приложение.`);
  if (!other && (await isAppRunning())) return fail("Приложение запущено. Останови его и повтори.");
  if (command === "fill" && hasDemo) return fail("Пробные данные уже есть. Убрать их: npm run demo:clear");
  if (command === "clear" && !hasDemo) return fail("Пробных данных нет.");

  const { env, dispose } = await getPlatformProxy<Bindings>({ persist: { path: join(folder, "v3") } });
  try {
    if (command === "fill") {
      await fill(env, (created) => writeFileSync(list, JSON.stringify(created)));
      console.log("Готово. Убрать пробные данные: npm run demo:clear");
      return;
    }
    const links = await clear(env, JSON.parse(readFileSync(list, "utf8")) as Manifest);
    if (links.length) return fail(`Ничего не удалено: настоящие записи связаны с пробными.\n- ${links.join("\n- ")}`);
    rmSync(list);
    console.log("Пробные данные убраны.");
  } finally {
    await dispose();
  }
}

function fail(message: string) {
  console.error(message);
  process.exitCode = 1;
}
