// הורדת קובץ, או העתקה כשהדפדפן חוסם הורדה.
type Downloads = { save(o: { filename: string; data: Blob }): Promise<unknown> };
type Host = { use(name: string): Promise<unknown> };
export async function saveFile(name: string, text: string): Promise<"saved" | "copied" | "failed"> {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const host = (globalThis as { claude?: Host }).claude;
  if (host?.use) {
    try {
      const d = (await host.use("downloads")) as Downloads | null;
      if (d) { await d.save({ filename: name, data: blob }); return "saved"; }
    } catch { /* ממשיכים להעתקה */ }
    try { await navigator.clipboard.writeText(text); return "copied"; } catch { return "failed"; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return "saved";
}
export const SAID = { saved: "הקובץ מוכן", copied: "הועתק. אפשר להדביק באקסל", failed: "הדפדפן חסם את ההורדה" };
