/**
 * שרה, מקצה לקצה: שלושה כרטיסים בשורה אחת, כל אחד עם עובדה חיה אחת.
 * מה שרה בוחרת, מה רונית רואה ועושה, ומה המדינה לומדת. מתחת: מה בדרך (מסומן כעתיד).
 */
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";
import { appSettings } from "@/pilot/settings";
import { usePilot } from "@/pilot/store";
import { awaitsSupplier } from "@/pilot/services";
import { booth, useBooth } from "./store";
import { bookingIds, latestPickedName, readBoard } from "./dayBoard";
import { FUTURE_FLOW } from "./content";
import { Page } from "./BoothPanels";
import { PartnersStrip } from "./Partners";

interface CardProps {
  n: number;
  title: string;
  big: string;
  line: string;
  now: boolean;
  children?: ReactNode;
}

function StepCard({ n, title, big, line, now, children }: CardProps) {
  return (
    <li className={now ? "booth-journey__card booth-journey__card--now" : "booth-journey__card"} aria-current={now ? "step" : undefined}>
      <div className="booth-journey__head">
        <span className="booth-journey__num" aria-hidden="true">{n}</span>
        <h2 className="booth-journey__title">{title}</h2>
      </div>
      <p className="booth-journey__big">{big}</p>
      <p className="booth-journey__line">{line}</p>
      <div className="booth-journey__extra">{children}</div>
    </li>
  );
}

export default function BoothJourney() {
  const navigate = useNavigate();
  const s = useBooth();
  const { derived } = usePilot();
  const baskets = readBoard().baskets;
  // בלי סיור פעיל אין קו בסיס, וכל הזמנות ההדגמה של שרה ייראו "חדשות". לכן סופרים רק אחרי שהמבקר התחיל.
  const active = s.picked != null || s.baseline.length > 0;
  const picked = s.picked ?? (active ? latestPickedName(s.baseline) : null);
  const mine = active ? derived.bookings.filter((b) => b.citizenId === appSettings.citizen.persona_id && b.status === "booked" && !s.baseline.includes(b.id)) : [];
  const awaiting = mine.some((b) => awaitsSupplier(b));
  const approved = mine.length > 0 && !awaiting;
  const now = !picked ? 1 : approved ? 3 : 2;

  const start = () => {
    booth.start("citizen", bookingIds());
    navigate("/citizen");
  };

  return (
    <Page>
      <h1 className="text-3xl sm:text-4xl font-extrabold text-[#1B3A5C]">שרה, מקצה לקצה</h1>
      <ol className="booth-journey" aria-label="שלושה צעדים">
        <StepCard n={1} title="שרה בוחרת" big="500 נקודות בחודש" line="לצד הסיוע בבית" now={now === 1}>
          {picked ? (
            <span className="booth-journey__chip booth-journey__chip--hi">הבחירה שלכם: {picked}</span>
          ) : (
            <button type="button" className="booth-journey__btn" onClick={start}>בחרו שירות לשרה</button>
          )}
        </StepCard>
        <li className="booth-journey__arrow" aria-hidden="true"><ChevronLeft className="w-8 h-8" /></li>
        <StepCard n={2} title="רונית מלווה" big={picked ? "הבקשה של שרה אצלה" : "76 אנשים בתיק"} line="מאשרת בשלוש נגיעות, עם סיבה" now={now === 2}>
          {awaiting ? <span className="booth-journey__chip">ממתין לאישור</span> : approved ? <span className="booth-journey__chip">אושר</span> : null}
        </StepCard>
        <li className="booth-journey__arrow" aria-hidden="true"><ChevronLeft className="w-8 h-8" /></li>
        <StepCard n={3} title="המדינה לומדת" big={baskets > 0 ? `${baskets} סלים היום` : "406 אלף מקבלי גמלה"} line="כל בחירה נספרת, בלי פרטים אישיים" now={now === 3} />
      </ol>
      <section aria-labelledby="future-h" className="booth-journey__future">
        <h2 id="future-h" className="text-xl font-extrabold text-[#1B3A5C]">בהמשך, לכל אזרח</h2>
        <ul className="booth-journey__future-list">
          {FUTURE_FLOW.map((t) => (
            <li key={t}>
              <span className="booth-journey__soon">בדרך</span> {t}
            </li>
          ))}
        </ul>
      </section>
      <PartnersStrip />
    </Page>
  );
}
