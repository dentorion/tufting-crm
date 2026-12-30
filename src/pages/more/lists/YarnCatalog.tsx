import { ArrowLeft, ChevronRight, Palette, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MAX_LENGTH } from "../../../../shared/domain";
import { compareNames, plainName, sameName } from "../../../../shared/names";
import type { Brand, Yarn, YarnModel } from "../../../../shared/types";
import { DEFAULT_HEX, yarnName, yarnTitle } from "../../../../shared/yarn";
import { t } from "../../../i18n";
import { useActWithConsent, useApp } from "../../../lib/api";
import { links } from "../../../lib/links";
import { Button, Confirm, Field, IconButton, Muted, Note, Sheet } from "../../../ui";
import { AddRow, EditableRow, Rows } from "./rows";

/** Известная пряжа: фирмы, модели и цвета. Есть ли она на складе, здесь не важно.
 *  На компьютере фирмы и модели рядом, на телефоне модели открываются по нажатию на фирму. */
export function YarnCatalog({ path: [item] }: { path: string[] }) {
  const { s } = useApp();
  const [query, setQuery] = useState("");
  // Вернулись от фирмы: список фирм открывается там, где его оставили.
  const leftAt = useRef(0);
  useEffect(() => {
    if (!item) window.scrollTo(0, leftAt.current);
  }, [item]);
  const listed = s.yarns.filter((y) => !y.removed),
    words = plainName(query).split(" ").filter(Boolean);
  const chosen = s.brands.find((b) => b.id === item),
    brand = chosen ?? s.brands[0];
  const colorsOf = (b: Brand, m?: YarnModel) =>
    listed.filter((y) => sameName(y.brand, b.name) && (!m || sameName(y.model, m.name)));
  return (
    <div className="space-y-5">
      <Field
        label={t("yarn.search")}
        icon={Search}
        type="search"
        required={false}
        placeholder={t("yarn.searchExample")}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {words.length > 0 ? (
        <Colors
          full
          yarns={listed.filter((y) => {
            const title = plainName(yarnTitle(y));
            return words.every((w) => title.includes(w));
          })}
        />
      ) : (
        <div className="lg:grid lg:grid-cols-[2fr_3fr] lg:gap-6">
          <div className={`lg:block ${chosen ? "hidden" : ""}`}>
            <Heading text={t("yarn.brands")} />
            <Rows>
              {s.brands.map((b) => (
                <li key={b.id}>
                  <EditableRow kind="brand" item={b}>
                    <a
                      href={links.yarnBrand(b.id)}
                      onClick={() => {
                        leftAt.current = window.scrollY;
                      }}
                      aria-current={b === brand ? "true" : undefined}
                      className="flex min-h-11 items-center gap-2 lg:aria-[current]:font-semibold lg:aria-[current]:text-accent"
                    >
                      <span className="min-w-0 break-words">{b.name}</span>
                      <span className="text-sm font-normal text-muted">{colorsOf(b).length}</span>
                      <ChevronRight aria-hidden className="ml-auto size-4 shrink-0 text-muted" />
                    </a>
                  </EditableRow>
                </li>
              ))}
            </Rows>
            <AddRow compact kind="brand" />
          </div>
          {brand && (
            <div className={`lg:block ${chosen ? "" : "hidden"}`}>
              <div className="flex items-center gap-3 pb-3 lg:pb-0">
                {/* На компьютере список фирм и так рядом. */}
                <a
                  href={links.yarnBrands}
                  aria-label={t("yarn.toBrands")}
                  className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-raised transition hover:border-muted active:scale-95 lg:hidden"
                >
                  <ArrowLeft aria-hidden className="size-5" />
                </a>
                <h3 className="min-w-0 break-words text-xl font-bold leading-tight lg:pb-2">{brand.name}</h3>
              </div>
              <div className="space-y-4">
                {s.models
                  .filter((m) => m.brand_id === brand.id)
                  .map((m) => (
                    <section key={m.id} aria-label={m.name} className="rounded-2xl border border-line px-4 py-2">
                      <EditableRow kind="model" item={m}>
                        <span className="text-lg font-semibold">{m.name}</span>
                      </EditableRow>
                      <Colors yarns={colorsOf(brand, m)} />
                      <AddColor model={m} />
                    </section>
                  ))}
              </div>
              <AddRow compact key={brand.id} kind="model" extra={{ brand_id: brand.id }} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const Heading = ({ text }: { text: string }) => (
  <h3 className="pb-2">
    <Muted>{text}</Muted>
  </h3>
);

/** full: писать и фирму с моделью. */
function Colors({ yarns, full }: { yarns: Yarn[]; full?: boolean }) {
  if (!yarns.length) return full ? <Muted>{t("filter.none")}</Muted> : null;
  const sorted = [...yarns].sort((a, b) =>
    full ? compareNames(yarnName(a), yarnName(b)) : compareNames(a.color, b.color),
  );
  return (
    <Rows>
      {sorted.map((y) => (
        <li key={y.id}>
          <ColorRow yarn={y} full={full} />
        </li>
      ))}
    </Rows>
  );
}

function ColorRow({ yarn: y, full }: { yarn: Yarn; full?: boolean }) {
  const { act } = useApp();
  const [open, setOpen] = useState<"edit" | "remove" | null>(null);
  const name = yarnName(y),
    close = () => setOpen(null);
  return (
    <div className="flex min-h-12 items-center gap-3">
      <span aria-hidden className="size-6 shrink-0 rounded-full border border-edge" style={{ background: y.hex }} />
      <div className="min-w-0 flex-1 break-words py-1.5 leading-snug">
        <span className="font-semibold">{full ? name : y.color}</span>{" "}
        <span className="text-sm text-muted">{y.color_name}</span>
      </div>
      <div className="-mr-2 flex shrink-0">
        <IconButton icon={Pencil} label={t("set.edit", { name })} onClick={() => setOpen("edit")} />
        <IconButton danger icon={Trash2} label={t("set.remove", { name })} onClick={() => setOpen("remove")} />
      </div>
      {open === "edit" && <ColorSheet yarn={y} body={{ id: y.id }} onClose={close} />}
      {open === "remove" && (
        <Confirm title={t("del.title", { name })} onClose={close} onConfirm={() => act("color.remove", { id: y.id })}>
          <Note>{t("set.color.removeHint")}</Note>
        </Confirm>
      )}
    </div>
  );
}

function AddColor({ model }: { model: YarnModel }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="py-2">
      <Button icon={Plus} onClick={() => setOpen(true)}>
        {t("set.color.add")}
      </Button>
      {open && <ColorSheet body={{ model_id: model.id }} onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Цвет пряжи. yarn: который правят, без него новый. body: что добавить к запросу. */
function ColorSheet({ yarn, body, onClose }: { yarn?: Yarn; body: object; onClose: () => void }) {
  const actWithConsent = useActWithConsent();
  return (
    <Sheet
      icon={Palette}
      title={yarn ? t("set.color.editTitle") : t("set.color.add")}
      submit={yarn ? undefined : t("add")}
      onClose={onClose}
      onSubmit={({ color, color_name, hex }) =>
        actWithConsent(yarn ? "color.edit" : "color.add", { ...body, color, color_name, hex })
      }
    >
      <Field label={t("yarn.color")} name="color" maxLength={MAX_LENGTH.name} defaultValue={yarn?.color} />
      <Field
        label={t("yarn.colorName")}
        name="color_name"
        required={false}
        maxLength={MAX_LENGTH.name}
        defaultValue={yarn?.color_name}
      />
      <Field label={t("yarn.hex")} name="hex" type="color" defaultValue={yarn?.hex ?? DEFAULT_HEX} />
      {yarn && <Note>{t("set.color.editHint")}</Note>}
    </Sheet>
  );
}
