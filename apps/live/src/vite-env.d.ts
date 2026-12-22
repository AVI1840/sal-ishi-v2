/// <reference types="vite/client" />
declare module "virtual:day0" {
  /** מצב העולם ביום הפתיחה, מחושב בזמן הבנייה מאותו מנוע */
  const json: string;
  export default json;
}
declare module "virtual:evidence" {
  /** תוצאה אחת. שורת המקור אחת לכולן */
  interface Fact { big: string; from?: string; text: string }
  const data: { items: Fact[]; companion: { big: string; text: string; note: string }; source: string; lead?: string; partners?: string } | null;
  export default data;
}
