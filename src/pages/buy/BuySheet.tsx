import { Check, PackagePlus, Pencil, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Bought, Kind } from "../../../shared/domain";
import { itemsTotal } from "../../../shared/purchases";
import type { PurchaseItem, Purchase, Yarn } from "../../../shared/types";
import { t } from "../../i18n";
import { newId, useActWithConsent, useApp } from "../../lib/api";
import { day, qty, today, zl } from "../../lib/format";
import { boughtAs, hasGoods, knownYarns, productOf, productsOf } from "../../lib/stock";
import {
  Button,
  Checkbox,
  CommentField,
  Confirm,
  Field,
  IconButton,
  Muted,
  Note,
  Options,
  Select,
  Sheet,
} from "../../ui";
import { ItemLine } from "./ItemLine";
import { ProductSelect } from "./ProductSelect";
import { ItemFields, readItemFields } from "./ItemFields";

/** Одно окно и для новой закупки, и для правки. Каждый товар записывается сразу. */
type Props = {
  purchase: Purchase | null;
  /** Вид первого товара. */
  firstKind?: Kind;
  /** Товар этого вида, который уже выбран. */
  firstId?: string;
  onClose: () => void;
};
export function BuySheet({ purchase, firstKind = "yarn", firstId, onClose }: Props) {
  const { s, act } = useApp(),
    actWithConsent = useActWithConsent();
  const [purchaseId] = useState(() => purchase?.id ?? newId());
  const saved = s.purchases.find((p) => p.id === purchaseId),
    items = saved?.items ?? [];
  const [offStock, setOffStock] = useState(!!purchase?.off_stock),
    isFixed = !!saved && hasGoods(s, saved);

  const [kind, setKind] = useState<Bought>(firstKind),
    // Для каждого вида помним выбранный товар. Пустая строка: новый.
    [picked, setPicked] = useState<Partial<Record<Bought, string>>>({ [firstKind]: firstId }),
    // Список мог пополнить другой человек. Предложенный товар от этого меняться не должен.
    [atOpen] = useState(s),
    // У новой пряжи часто те же фирма и модель, что были выбраны до неё.
    [like, setLike] = useState<Yarn>(),
    [editingId, setEditingId] = useState<string | null>(null);
  // Ищем среди записанных: пока окно открыто, товар мог удалить другой человек.
  const editing = items.find((i) => i.id === editingId) ?? null;
  // round меняется после каждого товара и очищает поля. dirty: в них уже что-то ввели.
  const [round, setRound] = useState(0),
    [dirty, setDirty] = useState(false),
    [removing, setRemoving] = useState<{ item: PurchaseItem; name: string; hint: string } | null>(null);

  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (editingId) panel.current?.scrollIntoView({ block: "start" });
  }, [editingId]);

  const isYarn = kind === "yarn",
    isService = kind === "service",
    // Обслуживание на склад не приходит, поэтому про склад спрашиваем у первого настоящего товара.
    isOffStock = isFixed ? !!saved.off_stock : !isService && offStock;
  const yarns = knownYarns(s, firstId, editing?.yarn_id);
  const materials = isYarn || isService ? [] : productsOf(s, kind);
  const options: { id: string }[] = isYarn ? yarns : materials,
    known = (id?: string) => (options.some((o) => o.id === id) ? id : undefined);
  // Выбранного товара уже нет, если его строку удалили: тогда предлагаем первый из списка.
  const id =
    picked[kind] === ""
      ? ""
      : (known(picked[kind]) ?? known(isService ? undefined : productsOf(atOpen, kind)[0]?.id) ?? options[0]?.id ?? "");
  /** Правим товар, не меняя вид. */
  const old = editing && boughtAs(s, editing) === kind ? editing : null;
  /** И сам товар тот же, поэтому можно поправить и его описание. */
  const same = old && id && (old.yarn_id ?? old.material_id) === id;

  const reset = () => {
    setEditingId(null);
    setDirty(false);
    setRound((n) => n + 1);
  };
  const edit = (i: PurchaseItem) => {
    const k = boughtAs(s, i);
    reset();
    setKind(k);
    setPicked({ ...picked, [k]: i.yarn_id ?? i.material_id! });
    setEditingId(i.id);
  };
  const remove = async (i: PurchaseItem) => {
    await act("item.remove", { item_id: i.id });
    if (editingId === i.id) reset();
  };
  const removeHint = (i: PurchaseItem) => {
    if (boughtAs(s, i) === "service") return "buy.removeHintService";
    return isOffStock ? "buy.removeHintOff" : "buy.removeHint";
  };
  // Текст готовим заранее: сразу после удаления товара в данных уже нет.
  const askRemove = (i: PurchaseItem) => {
    const { kind, name } = productOf(s, i),
      hint = t(removeHint(i), { q: qty(kind, i.qty), p: zl(i.total) });
    setRemoving({ item: i, name, hint: items.length === 1 ? `${hint} ${t("buy.removeLast")}` : hint });
  };

  const save = async (f: Record<string, string>, button: string) => {
    const head = {
      purchase_id: purchaseId,
      date: f.date,
      shop_id: f.shop || null,
      off_stock: isOffStock,
      comment: f.comment.trim(),
    };
    if (button !== "item" && items.length && !dirty) {
      const headChanged =
        saved && (saved.bought_on !== head.date || saved.shop_id !== head.shop_id || saved.comment !== head.comment);
      if (headChanged) await act("purchase.edit", head);
      return;
    }
    const item = { ...readItemFields(f, kind), [isYarn ? "yarn_id" : "material_id"]: id || null };
    await actWithConsent(editing ? "item.edit" : "item.add", { ...head, ...item, item_id: editing?.id });
    // После новой пряжи снова предлагаем новую: обычно в закупке несколько цветов.
    setPicked({ ...picked, [kind]: id });
    reset();
    return button === "item" ? "stay" : undefined;
  };

  return (
    <>
      <Sheet
        icon={ShoppingCart}
        title={purchase ? t("buy.edit", { d: day(saved?.bought_on ?? purchase.bought_on) }) : t("buy.new")}
        submit={t("buy.done")}
        cancel={t(items.length ? "close" : "cancel")}
        lax={items.length > 0 && !dirty}
        onClose={onClose}
        onSubmit={save}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t("f.date")}
            name="date"
            type="date"
            max={today()}
            defaultValue={purchase?.bought_on ?? today()}
          />
          <Select label={t("f.shop")} name="shop" defaultValue={purchase?.shop_id ?? ""}>
            <option value="">{t("f.none")}</option>
            {/* Убранный магазин виден только в закупке, где он уже стоит. */}
            <Options items={s.shops.filter((x) => !x.removed || x.id === purchase?.shop_id)} />
          </Select>
        </div>
        <CommentField placeholder={t("buy.commentHint")} defaultValue={purchase?.comment} />
        {!isService && (
          <div>
            <Checkbox
              checked={isOffStock}
              disabled={isFixed}
              onChange={(e) => setOffStock(e.target.checked)}
              className="gap-3 has-disabled:opacity-60"
            >
              {t("buy.offStock")}
            </Checkbox>
            <Muted>{t(isFixed ? "buy.offStockFixed" : "buy.offStockHint")}</Muted>
          </div>
        )}
        {items.length > 0 && <SavedItems items={items} editingId={editing?.id} onEdit={edit} onRemove={askRemove} />}
        <section
          ref={panel}
          aria-label={t(editing ? "buy.editItem" : "buy.newItem")}
          className={`space-y-4 rounded-2xl p-4 ${editing ? "border border-accent" : "border-flow"}`}
          onInput={(e) => {
            // У нового товара выбор в списке ещё ничего не значит, а при правке это уже другой товар.
            if (editing || e.target instanceof HTMLInputElement) setDirty(true);
          }}
        >
          <h3 className="flex items-center gap-2 font-semibold">
            {editing ? (
              <Pencil aria-hidden className="size-4 text-accent" />
            ) : (
              <PackagePlus aria-hidden className="size-[18px] text-accent" />
            )}
            {t(editing ? "buy.editItem" : "buy.newItem")}
          </h3>
          <ProductSelect
            kind={kind}
            onKind={setKind}
            yarns={yarns}
            materials={materials}
            id={id}
            onPick={(picking) => setPicked({ ...picked, [kind]: picking })}
            onNewYarn={(from) => {
              setLike(from);
              setPicked({ ...picked, yarn: "" });
            }}
          />
          <ItemFields
            key={`${round} ${kind} ${same}`}
            kind={kind}
            isNew={!id}
            yarn={same ? s.yarns.find((y) => y.id === id) : undefined}
            chosen={yarns.find((y) => y.id === id)}
            like={like}
            material={same ? s.materials.find((m) => m.id === id) : undefined}
            old={old}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              value="item"
              icon={editing ? Check : Plus}
              className="flex-1 whitespace-nowrap border-accent! text-accent"
            >
              {t(editing ? "buy.saveItem" : "buy.addItem")}
            </Button>
            {editing && (
              <Button className="flex-1 whitespace-nowrap" onClick={reset}>
                {t("buy.stopEdit")}
              </Button>
            )}
          </div>
        </section>
      </Sheet>
      {removing && (
        <Confirm
          title={t("del.title", { name: removing.name })}
          onClose={() => setRemoving(null)}
          onConfirm={() => remove(removing.item)}
        >
          <Note danger>{removing.hint}</Note>
        </Confirm>
      )}
    </>
  );
}

/** Товары, которые уже записаны в эту закупку. */
function SavedItems({
  items,
  editingId,
  onEdit,
  onRemove,
}: {
  items: PurchaseItem[];
  editingId?: string;
  onEdit: (i: PurchaseItem) => void;
  onRemove: (i: PurchaseItem) => void;
}) {
  const { s } = useApp();
  return (
    <section aria-live="polite" aria-label={t("buy.inside")} className="rounded-2xl border-flow px-4 py-2">
      <div className="flex items-center justify-between py-2">
        <h3 className="font-semibold">
          {t("buy.inside")} · {items.length}
        </h3>
        <span className="text-lg font-bold text-accent">{zl(itemsTotal(items))}</span>
      </div>
      {items.map((i) => {
        const { name } = productOf(s, i);
        return (
          <div
            key={i.id}
            className={`-mx-2 rounded-xl border-t border-line px-2 ${editingId === i.id ? "bg-tint" : ""}`}
          >
            <ItemLine item={i}>
              <span className="flex shrink-0">
                <IconButton icon={Pencil} label={t("buy.itemEdit", { name })} onClick={() => onEdit(i)} />
                <IconButton danger icon={Trash2} label={t("buy.itemRemove", { name })} onClick={() => onRemove(i)} />
              </span>
            </ItemLine>
          </div>
        );
      })}
    </section>
  );
}
