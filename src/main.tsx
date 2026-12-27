import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Root } from "./App";
import "./style.css";
import { applyPalette, savedPalette } from "./lib/palette";

applyPalette(savedPalette());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
