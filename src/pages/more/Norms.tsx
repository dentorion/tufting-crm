import { Check, Save } from "lucide-react";
import { type FormEvent, useState } from "react";
import { RUG_KINDS, type RugKind, UNIT } from "../../../shared/domain";
import { fullSum, usageCost, yearPrice } from "../../../shared/norms";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { decimal, exact, num, today, zl } from "../../lib/format";
import { Button, ErrorText, Field, KindIcon, NotCounted } from "../../ui";

/** Подсказки в пустых полях, в единицах поля. Это не расход: в расчёт они не идут. */
const EXAMPLES: Partial<Record<RugKind, string>> = {
  canvas: "1",
  backing: "0,64",
  glue: "1333",
  spray: "1",
  stick: "21",
};
/** Пустое поле: undefined, расход не задан. Неверное число: NaN. */
const parse = (kind: RugKind, v: string) => (v.trim() ? (kind === "stick" ? exact : num)(v, UNIT[kind]) : undefined);

/** Примерный расход материалов на один ковёр и сколько он стоит. */
export function Norms() {
  const { s } = useApp();
  // Сохранили или отменили: поля начинают с того, что теперь в базе.
  return <NormsForm key={s.rug_norms.map((n) => `${n.id}=${n.qty}`).join()} />;
}

function NormsForm() {
  const { s, act } = useApp();
  const saved = (kind: RugKind) => s.rug_norms.find((n) => n.id === kind)?.qty;
  const [fields, setFields] = useState(
      () =>
        Object.fromEntries(
          RUG_KINDS.map((kind) => {
            const qty = saved(kind);
            return [kind, qty === undefined ? "" : decimal(qty / UNIT[kind])];
          }),
        ) as Record<RugKind, string>,
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const to = today();
  const lines = RUG_KINDS.map((kind) => {
    const qty = parse(kind, fields[kind]),
      { price, isOld } = yearPrice(s, kind, to),
      isWrong = Number.isNaN(qty);
    return { kind, qty, price, isOld, isWrong, cost: isWrong ? null : usageCost(kind, qty, price) };
  });
  const total = fullSum(lines.map((l) => l.cost)),
    isChanged = lines.some((l) => l.qty !== saved(l.kind));

  const save = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    act("norms.save", Object.fromEntries(lines.map((l) => [l.kind, l.qty])))
      .catch((x: Error) => setError(x.message))
      .finally(() => setBusy(false));
  };
  return (
    <form onSubmit={save} className="space-y-4">
      {lines.map(({ kind, price, isOld, cost, isWrong }) => (
        <div key={kind} className="flex items-end gap-4">
          <div className="min-w-0 flex-1">
            <Field
              label={`${t(`kind.${kind}`)}, ${t(`norms.unit.${kind}`)}`}
              name={kind}
              icon={<KindIcon kind={kind} />}
              scale={UNIT[kind]}
              autoComplete="off"
              required={false}
              aria-invalid={isWrong}
              placeholder={EXAMPLES[kind] && t("norms.example", { n: EXAMPLES[kind] })}
              value={fields[kind]}
              onChange={(e) => setFields({ ...fields, [kind]: e.target.value })}
            />
          </div>
          <div className="flex min-h-12 w-28 shrink-0 flex-col justify-center text-right sm:w-40">
            {isWrong ? (
              <span className="text-sm text-danger">{t("norms.wrong")}</span>
            ) : (
              <>
                <span className="font-semibold">{cost === null ? <NotCounted /> : zl(cost)}</span>
                <span className="text-xs text-muted">
                  {price === null
                    ? t("norms.noPrice")
                    : `${zl(price)} ${t("home.costPer", { u: t(`prices.per.${kind}`) })}`}
                </span>
                {isOld && <span className="text-xs text-muted">{t("norms.oldPrice")}</span>}
              </>
            )}
          </div>
        </div>
      ))}
      <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
        <span className="font-medium">{t("norms.total")}</span>
        <span className="text-xl font-bold">{total === null ? <NotCounted /> : `≈ ${zl(total)}`}</span>
      </div>
      <ErrorText>{error}</ErrorText>
      <Button
        type="submit"
        primary
        icon={isChanged || !s.rug_norms.length ? Save : Check}
        className="w-full sm:w-auto"
        disabled={busy || !isChanged || lines.some((l) => l.isWrong)}
      >
        {t(isChanged || !s.rug_norms.length ? "save" : "norms.saved")}
      </Button>
    </form>
  );
}
