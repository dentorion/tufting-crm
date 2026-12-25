import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { APP } from "./shared/app.ts";

const THEME_COLOR = "#0f1716";

const manifest = {
  name: APP.name,
  short_name: APP.name,
  description: APP.description,
  lang: "ru",
  start_url: "/",
  display: "standalone",
  background_color: THEME_COLOR,
  theme_color: THEME_COLOR,
  icons: [
    { src: "/logo-192.png", sizes: "192x192", type: "image/png" },
    { src: "/logo-512.png", sizes: "512x512", type: "image/png" },
    { src: "/logo-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

/** Подставляет название, описание и цвет в страницу и в manifest, чтобы менять их в одном месте. */
const appInfo: Plugin = {
  name: "app-info",
  transformIndexHtml: (html) =>
    html
      .replaceAll("%APP_NAME%", APP.name)
      .replaceAll("%APP_DESCRIPTION%", APP.description)
      .replaceAll("%THEME_COLOR%", THEME_COLOR),
  generateBundle() {
    this.emitFile({ type: "asset", fileName: "manifest.webmanifest", source: JSON.stringify(manifest) });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), appInfo],
  server: {
    port: 5174,
    strictPort: true, // changeOrigin: false, иначе сервер примет страницу разработки за чужой сайт.
    proxy: { "/api": { target: "http://localhost:8787", changeOrigin: false } },
  },
});
