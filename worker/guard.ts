// Приложение без пароля стоит в домашней сети, поэтому чужие сайты не должны достать до него через браузер.
import type { MiddlewareHandler } from "hono";
import { must } from "./errors";

/** Этот компьютер или частный адрес домашней сети. Чужой сайт может направить на нас своё имя (DNS rebinding),
 *  но тогда в Host будет имя, а не адрес. */
const HOME_HOST =
  /^(localhost|\[::1\]|127(\.\d+){3}|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})(:\d+)?$/i;

export const homeOnly: MiddlewareHandler = async (c, next) => {
  const host = c.req.header("host") ?? new URL(c.req.url).host;
  must(HOME_HOST.test(host), "foreign_site");
  // Браузер сам пишет в Origin, с какой страницы пришло изменение. Подделать его страница не может.
  const origin = c.req.method === "GET" ? undefined : c.req.header("origin");
  must(!origin || origin.replace(/^https?:\/\//, "") === host, "foreign_site");
  await next();
};
