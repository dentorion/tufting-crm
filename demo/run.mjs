// Запускает cli.ts: код сервера написан на TypeScript, его собирает Vite.
import { runnerImport } from "vite";

const { module } = await runnerImport("./demo/cli.ts", { configFile: false, logLevel: "error" });
await module.run(...process.argv.slice(2));
