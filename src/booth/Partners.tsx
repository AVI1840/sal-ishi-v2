/**
 * מי עומד מאחורי המיזם: המוסד לביטוח לאומי מגיש ומוביל. עיריית ירושלים שותפה יישומית, ומשרד הרווחה
 * והביטחון החברתי שותף מקצועי. שני השותפים באותו גודל, קטנים מהמוביל. שמות בלבד, בלי סמלים רשמיים.
 * הנתונים ב-OWNERS (content.ts).
 */
import { OWNERS } from "./content";

/** שורה אחת על רקע כהה (כרטיס הגיבור). */
export function PartnersLine() {
  return (
    <p className="booth-partners-line" data-booth-partners>
      <b className="booth-partners-line__lead">{OWNERS.lead}</b>
      {OWNERS.partners.map((p) => (
        <span key={p.name} className="booth-partners-line__with">
          {p.role}: {p.name}
        </span>
      ))}
    </p>
  );
}

/**
 * פס מלא על רקע בהיר: המוביל, שני השותפים באותו גודל, ובגרסה המלאה גם שורת המימון והחסות.
 */
export function PartnersStrip({ full = false }: { full?: boolean }) {
  return (
    <section className="booth-partners" aria-label="מי עומד מאחורי המיזם" data-booth-partners>
      <div className="booth-partners__lead">
        <span className="booth-partners__tag">מגיש ומוביל</span>
        <span className="booth-partners__name">{OWNERS.lead}</span>
      </div>
      <ul className="booth-partners__list">
        {OWNERS.partners.map((p) => (
          <li key={p.name} className="booth-partners__partner">
            <span className="booth-partners__tag">{p.role}</span>
            <span className="booth-partners__pname">{p.name}</span>
          </li>
        ))}
      </ul>
      {full ? (
        <div className="booth-partners__foot">
          <p>
            <b>בחסות הנהלה:</b>{" "}
            {OWNERS.sponsors.map((s, i) => (
              <span key={s.name}>
                {i ? " · " : ""}
                {s.name} ({s.org})
              </span>
            ))}
          </p>
          <p className="booth-partners__fund">{OWNERS.funding}</p>
        </div>
      ) : null}
    </section>
  );
}
