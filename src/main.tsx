import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Root } from "./App";
import { ErrorScreen } from "./ErrorScreen";
import "./style.css";
import { applyPalette, savedPalette } from "./lib/palette";
import { watchScrollbars } from "./lib/scrollbar";

applyPalette(savedPalette());
watchScrollbars();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorScreen>
      <Root />
    </ErrorScreen>
  </StrictMode>,
);
