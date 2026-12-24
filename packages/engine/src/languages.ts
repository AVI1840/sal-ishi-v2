// אילו שפות מוצגות. ערבית ורוסית עולות בנתוני אמת רק אחרי שדובר שפת אם אישר אותן.
export type LangCode = "he" | "ar" | "ru";
const ALL: LangCode[] = ["he", "ar", "ru"];
export function languages(demo: boolean, approved: string[] = []): { id: LangCode; draft: boolean }[] {
  return ALL.filter((l) => l === "he" || demo || approved.includes(l)).map((id) => ({ id, draft: id !== "he" && !approved.includes(id) }));
}
