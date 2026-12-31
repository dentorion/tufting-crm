import { ArrowRight, CircleCheck, DatabaseBackup, Download, FileUp, Plus } from "lucide-react";
import { Fragment, useRef, useState } from "react";
import { COUNTED, type ImportCheck } from "../../../shared/exchange";
import { t } from "../../i18n";
import { request, useApp } from "../../lib/api";
import { exportNow } from "../../lib/export";
import { dateTime, zl } from "../../lib/format";
import { deviceZone } from "../../lib/zones";
import { Button, Card, Confirm, ErrorText, Muted, Note } from "../../ui";

/** Проверенный файл. doc уходит на сервер без изменений. */
type Checked = { name: string; doc: object; check: ImportCheck };

async function readFile(file: File): Promise<Checked> {
  if (/\.(xlsx?|csv)$/i.test(file.name)) throw new Error(t("err.import_partial"));
  let doc: unknown;
  try {
    doc = JSON.parse(await file.text());
  } catch {
    // Не JSON или скачан не до конца.
  }
  if (!doc || typeof doc !== "object") throw new Error(t("err.import_foreign"));
  return { name: file.name, doc, check: await request<ImportCheck>("import/check", doc) };
}

/** Восстановление из файла «Экспорта»: выбрать, посмотреть, что изменится, подтвердить. */
export function Import() {
  const { importFile } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [checked, setChecked] = useState<Checked | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(""),
    [asking, setAsking] = useState(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const choose = (file?: File) => {
    if (!file) return;
    setDone("");
    setChecked(null);
    void run(async () => setChecked(await readFile(file)));
  };
  const load = async ({ doc, check }: Checked) => {
    await importFile(doc);
    setChecked(null);
    setDone(check.scope === "all" ? t("import.doneAll") : t("import.doneAdded", { n: check.added }));
  };
  return (
    <Card className="space-y-5 md:max-w-2xl">
      <Muted>{t("import.hint")}</Muted>
      <Button
        primary={!checked}
        icon={FileUp}
        disabled={busy}
        className="w-full sm:w-auto"
        onClick={() => input.current!.click()}
      >
        {t(busy ? "import.busy" : checked ? "import.other" : "import.choose")}
      </Button>
      <input
        ref={input}
        hidden
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          choose(e.target.files?.[0]);
          // Иначе тот же файл нельзя выбрать второй раз.
          e.target.value = "";
        }}
      />
      <ErrorText>{error}</ErrorText>
      {done && (
        <div role="status" className="space-y-3">
          <Note icon={CircleCheck}>{done}</Note>
          <a href="#buy" className="inline-flex min-h-11 items-center gap-1 font-medium text-accent">
            {t("import.toBuy")} <ArrowRight aria-hidden className="size-4" />
          </a>
        </div>
      )}
      {checked && (
        <div className="space-y-5 border-t border-line pt-5">
          <div className="min-w-0">
            <div className="break-words font-semibold">{checked.name}</div>
            <Muted>{t("import.from", { d: dateTime(checked.check.exportedAt) })}</Muted>
          </div>
          {checked.check.scope === "all" ? (
            <AllPreview check={checked.check} busy={busy} onReplace={() => setAsking(true)} />
          ) : (
            <PurchasesPreview check={checked.check} busy={busy} onAdd={() => run(() => load(checked))} />
          )}
        </div>
      )}
      {asking && checked && (
        <Confirm
          icon={DatabaseBackup}
          title={t("import.replaceTitle")}
          submit={t("import.replace")}
          onClose={() => setAsking(false)}
          onConfirm={() => load(checked)}
        >
          <Note danger>{t("import.replaceHint", { d: dateTime(checked.check.exportedAt) })}</Note>
          <SaveCurrent />
        </Confirm>
      )}
    </Card>
  );
}

type CheckOf<S extends ImportCheck["scope"]> = Extract<ImportCheck, { scope: S }>;
/** Файл «Всё» заменит данные: сравнение и кнопка. */
const AllPreview = ({ check, busy, onReplace }: { check: CheckOf<"all">; busy: boolean; onReplace: () => void }) => (
  <>
    <Compare check={check} />
    <Muted>{t(check.lost.mockups || check.lost.photos ? "import.lostImages" : "import.images", check.lost)}</Muted>
    <Button danger icon={DatabaseBackup} disabled={busy} className="w-full sm:w-auto" onClick={onReplace}>
      {t("import.replace")}
    </Button>
  </>
);

/** Файл «Закупки» добавит недостающие: сколько их и кнопка. */
const PurchasesPreview = ({
  check,
  busy,
  onAdd,
}: {
  check: CheckOf<"purchases">;
  busy: boolean;
  onAdd: () => void;
}) => (
  <>
    <p>
      {check.added > 0 && t("import.adds", { n: check.added, sum: zl(check.total) })}{" "}
      {check.known > 0 && t(check.added ? "import.known" : "import.allKnown", { n: check.known })}
    </p>
    {check.offStock > 0 && <Note>{t("import.offStock", { n: check.offStock })}</Note>}
    {check.added > 0 && (
      <Button primary icon={Plus} disabled={busy} className="w-full sm:w-auto" onClick={onAdd}>
        {t("import.add", { n: check.added })}
      </Button>
    )}
  </>
);

/** Сколько чего в файле и сколько сейчас. */
const Compare = ({ check }: { check: CheckOf<"all"> }) => (
  <dl className="grid grid-cols-[1fr_auto_auto] gap-x-5 gap-y-2 sm:max-w-md">
    <dt />
    <dd className="text-right text-sm text-muted">{t("import.now")}</dd>
    <dd className="text-right text-sm text-muted">{t("import.inFile")}</dd>
    {COUNTED.map((k) => {
      const show = (n: number) => (k === "total" ? zl(n) : n);
      return (
        <Fragment key={k}>
          <dt>{t(`import.count.${k}`)}</dt>
          <dd className="whitespace-nowrap text-right text-muted">{show(check.now[k])}</dd>
          <dd className="whitespace-nowrap text-right font-semibold">{show(check.file[k])}</dd>
        </Fragment>
      );
    })}
  </dl>
);

/** Обычная выгрузка «Всё» прямо из окна подтверждения. */
function SaveCurrent() {
  const { me } = useApp();
  const [error, setError] = useState("");
  const save = () =>
    exportNow("json", { scope: "all", period: "", timeZone: me.timezone ?? deviceZone() }).catch((e: Error) =>
      setError(e.message),
    );
  return (
    <>
      <Button icon={Download} className="w-full" onClick={save}>
        {t("import.saveFirst")}
      </Button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
