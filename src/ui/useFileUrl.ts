import { useEffect, useState } from "react";

/** Адрес выбранной картинки, чтобы показать её до загрузки. Пусто: картинки нет. */
export function useFileUrl(file: Blob | null): string {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => {
      URL.revokeObjectURL(url);
      setSrc("");
    };
  }, [file]);
  return src;
}
