import * as L from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { clamp } from "@sal-ishi/engine/util";
import art from "./assets/art.webp";
import balance from "./assets/balance.webp";
import choir from "./assets/choir.webp";
import club from "./assets/club.webp";
import games from "./assets/games.webp";
import give from "./assets/give.webp";
import gym from "./assets/gym.webp";
import home from "./assets/home.webp";
import phone from "./assets/phone.webp";
import walk from "./assets/walk.webp";
import hAlone from "./assets/haim/alone.webp";
import hChess from "./assets/haim/chess.webp";
import hFamily from "./assets/haim/family.webp";
import hFriends from "./assets/haim/friends.webp";
import hGym from "./assets/haim/gym.webp";
import hHome from "./assets/haim/home.webp";
import hRonit from "./assets/haim/ronit.webp";
import hWalk from "./assets/haim/walk.webp";
import { HAIM } from "@sal-ishi/practice/sim";

export const IMG: Record<string, string> = { art, balance, choir, club, games, give, gym, home, phone, walk };
/** חיים, דמות שנוצרה ב-AI, אותה דמות שבסרטון */
export const H = { alone: hAlone, chess: hChess, family: hFamily, friends: hFriends, gym: hGym, home: hHome, ronit: hRonit, walk: hWalk };
const MINE: Record<string, string> = { club: hFriends, games: hChess, memory: hChess, gym: hGym, walk: hWalk, phone1: hFamily, support: hFamily, chair: hHome, bars: hHome };
/** תמונה של השירות. לחיים מוצגות התמונות שלו */
export const imgOf = (pid: string, t: { key: string; img: string }) => (pid === HAIM && MINE[t.key]) || IMG[t.img]!;

export function Icon({ n, s = 20 }: { n: keyof typeof L | string; s?: number }) {
  const C = (L as unknown as Record<string, L.LucideIcon>)[n] ?? L.Circle;
  return <C size={s} strokeWidth={2} aria-hidden />;
}
type B = ButtonHTMLAttributes<HTMLButtonElement> & { v?: "main" | "line" | "quiet" | "ok" | "bad"; big?: boolean; icon?: string; wide?: boolean };
export function Btn({ v = "line", big, icon, wide, className = "", children, ...r }: B) {
  return (
    <button type="button" className={`btn ${v}${big ? " big" : ""}${wide ? " wide" : ""} ${className}`} {...r}>
      {icon && <Icon n={icon} s={big ? 22 : 18} />}
      {children}
    </button>
  );
}
/** הסימן: סל שצומח ממנו עלה */
export const Mark = ({ s = 30 }: { s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 40 40" aria-hidden className="mark"><rect width="40" height="40" rx="11" fill="#7EE2D3" /><path d="M8.5 20h23l-2.3 11a3 3 0 0 1-3 2.4H13.8a3 3 0 0 1-3-2.4z" fill="#12203B" /><path d="M20 20v-7" stroke="#12203B" strokeWidth="2.6" strokeLinecap="round" /><path d="M20 14c0-4.4 3-7.4 8-7.4 0 5-3.3 7.8-8 7.4z" fill="#11786A" /><path d="M20 16.4c0-3.2-2.2-5.6-6.6-5.6 0 3.9 2.7 6.1 6.6 5.6z" fill="#12203B" /></svg>
);
export const Tag = ({ tone = "", children }: { tone?: string; children: ReactNode }) => <span className={`tag ${tone}`}>{children}</span>;
/** מד הסל: נוצל, שמור למפגשים, פנוי */
export function Meter({ used, held, total }: { used: number; held: number; total: number }) {
  return (
    <div className="meter" role="img" aria-label={`נוצלו ${used}, שמורות ${held}, פנויות ${total - used - held} מתוך ${total} נקודות`}>
      <i className="u" style={{ width: `${clamp((used / total) * 100, 0, 100)}%` }} />
      <i className="h" style={{ width: `${clamp((held / total) * 100, 0, 100)}%` }} />
    </div>
  );
}
