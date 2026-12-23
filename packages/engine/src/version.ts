/** גרסת המנוע. נרשמת לכל אירוע, ועולה כשאותה פעולה נותנת תוצאה אחרת */
export const ENGINE = 2;
/** מי ביצע את הפעולה ולפי איזו גרסה. מגיע תמיד מהרישום, ולעולם לא מהלקוח */
export interface Ctx {
  by: string;
  engine: number;
}
export const NOW: Ctx = { by: "system", engine: ENGINE };
