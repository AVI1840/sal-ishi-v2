/**
 * מי עומד מאחורי המיזם: המוסד לביטוח לאומי ומשרד הרווחה והביטחון החברתי כשותפים שווים, בשיתוף עיריית ירושלים.
 * שמות בלבד, בלי סמלים רשמיים (אין קבצי מקור מאושרים). שני השותפים המובילים באותו גודל ובאותו משקל.
 */
import { OWNERS } from "./content";

/** שורה אחת על רקע כהה (כרטיס הגיבור). */
export function PartnersLine() {
  return (
    <p className="booth-partners-line" data-booth-partners>
      <span className="sr-only">יוזמה משותפת של </span>
      <b>{OWNERS.leads[0]}</b>
      <span aria-hidden="true" className="booth-partners-line__plus">+</span>
      <span className="sr-only"> ו</span>
      <b>{OWNERS.leads[1]}</b>
      <span className="booth-partners-line__with">בשיתוף {OWNERS.with}</span>
    </p>
  );
}

/** פס שותפים מלא, על רקע בהיר: שני מובילים שווים, ושותפה עירונית. */
export function PartnersStrip({ title = "יוזמה משותפת" }: { title?: string }) {
  return (
    <section className="booth-partners" aria-label={`${title}: ${OWNERS.leads.join(" ו")}, בשיתוף ${OWNERS.with}`} data-booth-partners>
      <span className="booth-partners__title" aria-hidden="true">{title}</span>
      <div className="booth-partners__leads" aria-hidden="true">
        <span className="booth-partners__name">{OWNERS.leads[0]}</span>
        <span className="booth-partners__plus">+</span>
        <span className="booth-partners__name">{OWNERS.leads[1]}</span>
      </div>
      <span className="booth-partners__with" aria-hidden="true">
        בשיתוף <b>{OWNERS.with}</b>
      </span>
    </section>
  );
}
