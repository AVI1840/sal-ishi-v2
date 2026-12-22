// ניתוב פשוט לפי # כדי שכל מסך יהיה כתובת שאפשר לשלוח
import { useSyncExternalStore } from "react";
const get = () => location.hash.slice(1);
export const go = (h: string) => {
  location.hash = h;
};
export const useHash = () => useSyncExternalStore((f) => (addEventListener("hashchange", f), () => removeEventListener("hashchange", f)), get);
