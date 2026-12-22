/// <reference types="vite/client" />
declare module "virtual:day0" {
  /** מצב העולם ביום הפתיחה, מחושב בזמן הבנייה מאותו מנוע */
  const json: string;
  export default json;
}
declare module "virtual:evidence" {
  interface Fact { big: string; from?: string; text: string; note: string }
  const data: { items: Fact[]; companion: Fact; source: string; lead?: string } | null;
  export default data;
}
