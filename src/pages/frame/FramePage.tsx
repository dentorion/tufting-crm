import { Frame as FrameIcon, PackageOpen, Plus, Settings2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Frame } from "../../../shared/types";
import { t } from "../../i18n";
import { useApp } from "../../lib/api";
import { activeFrames, canvasOf, inStock, isGlued, rugsOf } from "../../lib/stock";
import { Button, Card, IconTile, Muted, PageTitle } from "../../ui";
import { AddRugSheet } from "./AddRugSheet";
import { CanvasWork } from "./CanvasWork";
import { FrameInfo } from "./FrameInfo";
import { FrameForm, FramesSheet } from "./FramesSheet";
import { StretchSheet } from "./StretchSheet";
import { Unframed } from "./UnframeSheet";

/** Раздел «Рама»: сверху выбор рамы, слева она сама, справа работа. Адрес #frame/<id> открывает нужную раму. */
export function FramePage() {
  const { s } = useApp();
  const [picked, setPicked] = useState(location.hash.split("/")[1] ?? ""),
    [open, setOpen] = useState<"add" | "frames" | "stretch" | "rug" | null>(null),
    [unframedId, setUnframedId] = useState("");
  const frames = activeFrames(s);
  // Пока раму не выбрали, показываем ту, на которой идёт работа.
  const frame = frames.find((f) => f.id === picked) ?? frames.find((f) => canvasOf(s, f)) ?? frames[0];
  const canvas = frame && canvasOf(s, frame),
    unframed = s.canvases.find((c) => c.id === unframedId && c.frame_id === frame?.id);
  return (
    <div className="space-y-5">
      <PageTitle
        icon={FrameIcon}
        right={
          frame && (
            <Button icon={Settings2} onClick={() => setOpen("frames")}>
              {t("frames.title")}
            </Button>
          )
        }
      >
        {t("nav.frame")}
      </PageTitle>
      {frame ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <FrameSwitch frames={frames} current={frame} onPick={setPicked} />
            {canvas && !isGlued(rugsOf(s, canvas)) && (
              <Button
                soft
                icon={Plus}
                aria-label={t("frame.addRug")}
                className="shrink-0"
                onClick={() => setOpen("rug")}
              >
                <span className="sm:hidden">{t("frame.rug")}</span>
                <span className="hidden sm:inline">{t("frame.addRug")}</span>
              </Button>
            )}
          </div>
          {unframed && <Unframed canvas={unframed} />}
          <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <FrameInfo
              key={frame.id}
              frame={frame}
              canvas={canvas}
              onUnframed={(id) => {
                // Остаёмся на этой раме: без выбора страница перешла бы на другую, где ещё идёт работа.
                setPicked(frame.id);
                setUnframedId(id);
              }}
            />
            {canvas ? (
              <CanvasWork key={canvas.id} canvas={canvas} />
            ) : (
              <FreeFrame onStretch={() => setOpen("stretch")} />
            )}
          </div>
        </div>
      ) : (
        <Card className="flex flex-col items-center gap-4 py-10 text-center">
          <IconTile icon={FrameIcon} tone="accent" />
          <Muted>{t("frames.none")}</Muted>
          <Button primary icon={Plus} onClick={() => setOpen("add")}>
            {t("frames.add")}
          </Button>
        </Card>
      )}
      {open === "rug" && canvas && <AddRugSheet canvas={canvas} onClose={() => setOpen(null)} />}
      {open === "add" && <FrameForm frame={null} onClose={() => setOpen(null)} />}
      {open === "frames" && <FramesSheet onClose={() => setOpen(null)} />}
      {open === "stretch" && frame && (
        <StretchSheet
          frame={frame}
          onClose={(id) => {
            setPicked(id);
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}

type SwitchProps = { frames: Frame[]; current: Frame; onPick: (id: string) => void };
/** Рамы одной строкой, лишние прокручиваются вбок. Точка отмечает раму с полотном. */
function FrameSwitch({ frames, current, onPick }: SwitchProps) {
  const { s } = useApp();
  const chosenRef = useRef<HTMLButtonElement>(null);
  // Выбранная рама должна быть видна, даже если она в конце списка.
  useEffect(() => {
    chosenRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [current.id]);
  return (
    <div className="flex min-w-0 gap-2 overflow-x-auto [scrollbar-width:none]">
      {frames.map((f) => {
        const chosen = f.id === current.id;
        return (
          <button
            key={f.id}
            type="button"
            aria-pressed={chosen}
            ref={chosen ? chosenRef : undefined}
            onClick={() => onPick(f.id)}
            className="flex min-h-11 max-w-56 shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm transition hover:border-muted aria-pressed:border-accent aria-pressed:bg-accent/10 aria-pressed:font-semibold aria-pressed:text-accent"
          >
            <span
              aria-hidden
              className={`size-2 shrink-0 rounded-full ${canvasOf(s, f) ? "bg-accent" : "border border-muted"}`}
            />
            <span className="truncate">{f.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** На раме пусто: предлагаем натянуть полотно или объясняем, чего не хватает. */
function FreeFrame({ onStretch }: { onStretch: () => void }) {
  const hasCanvas = inStock(useApp().s, "canvas").length > 0;
  return (
    <Card className="flex flex-col items-center gap-3 py-8 text-center">
      <IconTile icon={PackageOpen} tone="accent" />
      <h2 className="text-lg font-semibold">{t("frame.empty")}</h2>
      <Muted>{t(hasCanvas ? "frame.emptyHint" : "frame.noCanvas")}</Muted>
      {hasCanvas && (
        <Button primary icon={FrameIcon} className="mt-1" onClick={onStretch}>
          {t("frame.stretch")}
        </Button>
      )}
    </Card>
  );
}
