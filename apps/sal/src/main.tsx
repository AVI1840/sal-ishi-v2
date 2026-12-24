import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// עותק של המסכים נשמר במכשיר, כדי שאפשר יהיה לפתוח אותם בלי רשת. לא בקובץ ההדגמה היחיד
if (import.meta.env.PROD && import.meta.env.MODE !== "single" && "serviceWorker" in navigator && location.protocol.startsWith("http")) void navigator.serviceWorker.register("./sw.js").catch(() => {});
