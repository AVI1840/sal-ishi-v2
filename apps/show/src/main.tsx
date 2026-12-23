import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Show } from "./Show";
import "../../sal/src/styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Show />
  </StrictMode>,
);
