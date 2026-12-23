/// <reference types="vite/client" />
declare module "virtual:practice" {
  import type { User } from "@sal-ishi/engine/access";
  /** נתוני התרגול, מחושבים בזמן הבנייה. ריק בבנייה שמול השרת */
  const data: { world: string; users: User[] } | null;
  export default data;
}
