import * as L from "lucide-react";
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { CATS } from "@sal-ishi/engine/data";
import type { Cat, Person } from "@sal-ishi/engine/types";
import { clamp } from "@sal-ishi/engine/util";
import art from "../assets/art.webp";
import balance from "../assets/balance.webp";
import choir from "../assets/choir.webp";
import club from "../assets/club.webp";
import games from "../assets/games.webp";
import give from "../assets/give.webp";
import gym from "../assets/gym.webp";
import home from "../assets/home.webp";
import phone from "../assets/phone.webp";
import walk from "../assets/walk.webp";
import hAlone from "../assets/haim/alone.webp";
import hChess from "../assets/haim/chess.webp";
import hFace from "../assets/haim/face.webp";
import hFamily from "../assets/haim/family.webp";
import hFriends from "../assets/haim/friends.webp";
import hGym from "../assets/haim/gym.webp";
import hHome from "../assets/haim/home.webp";
import hRonit from "../assets/haim/ronit.webp";
import hWalk from "../assets/haim/walk.webp";
import { HAIM } from "@sal-ishi/engine/sim";

export const IMG: Record<string, string> = { art, balance, choir, club, games, give, gym, home, phone, walk };
/** חיים, דמות שנוצרה ב-AI, אותה דמות שבסרטון */
export const H = { alone: hAlone, chess: hChess, face: hFace, family: hFamily, friends: hFriends, gym: hGym, home: hHome, ronit: hRonit, walk: hWalk };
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
export function CatTag({ c }: { c: Cat }) {
  return (
    <span className="tag" style={{ background: CATS[c].bg, color: CATS[c].c }}>
      {CATS[c].short}
    </span>
  );
}
export const Avatar = ({ p, s = 40 }: { p: Pick<Person, "first" | "last"> & { id?: string }; s?: number }) => p.id === HAIM ? <img className="ava" src={hFace} alt="" style={{ width: s, height: s, objectFit: "cover", objectPosition: "50% 20%" }} /> : (
  <span className="ava" style={{ width: s, height: s, fontSize: s * 0.38 }} aria-hidden>
    {p.first[0]}
    {p.last[0]}
  </span>
);
/** מד הסל: נוצל, שמור למפגשים, פנוי */
export function Meter({ used, held, total }: { used: number; held: number; total: number }) {
  return (
    <div className="meter" role="img" aria-label={`נוצלו ${used}, שמורות ${held}, פנויות ${total - used - held} מתוך ${total} נקודות`}>
      <i className="u" style={{ width: `${clamp((used / total) * 100, 0, 100)}%` }} />
      <i className="h" style={{ width: `${clamp((held / total) * 100, 0, 100)}%` }} />
    </div>
  );
}
export function Sheet({ title, onClose, children, foot }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab" || !ref.current) return;
      const f = [...ref.current.querySelectorAll<HTMLElement>("button:not(:disabled),a[href],input,textarea,select")];
      if (!f.length) return;
      const a = f[0]!;
      const z = f[f.length - 1]!;
      if (e.shiftKey && (document.activeElement === a || document.activeElement === ref.current)) {
        e.preventDefault();
        z.focus();
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault();
        a.focus();
      }
    };
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("keydown", k);
      before?.focus?.();
    };
  }, []);
  return (
    <div className="veil" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header>
          <h2>{title}</h2>
          <button type="button" className="x" onClick={onClose} aria-label="סגירה">
            <Icon n="X" />
          </button>
        </header>
        <div className="body" tabIndex={0} role="group" aria-label={title}>{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </div>
  );
}
export const Empty = ({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) => (
  <div className="empty">
    <Icon n={icon} s={30} />
    <b>{title}</b>
    {children && <p>{children}</p>}
  </div>
);
/** קו מגמה עם קו יעד */
export function Trend({ data, target, label }: { data: { x: string; y: number }[]; target: number; label: string }) {
  const W = 640, H = 170, l = 8, r = 66, t = 14, b = 26;
  const max = 0.9, min = 0.2;
  const X = (i: number) => W - r - (i * (W - l - r)) / Math.max(1, data.length - 1);
  const Y = (v: number) => t + ((max - v) / (max - min)) * (H - t - b);
  const pts = data.map((d, i) => `${X(data.length - 1 - i)},${Y(d.y)}`).join(" ");
  const last = data[data.length - 1]!;
  return (
    <svg className="trend" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <line x1={l} x2={W - r} y1={Y(target)} y2={Y(target)} className="tgt" />
      <text x={W - r + 6} y={Y(target) + 4}>יעד {Math.round(target * 100)}%</text>
      <polyline points={pts} />
      {data.map((d, i) => (i % 3 === (data.length - 1) % 3 ? <text key={d.x} x={X(data.length - 1 - i)} y={H - 6} textAnchor="middle">{d.x}</text> : null))}
      <circle cx={X(0)} cy={Y(last.y)} r={5} />
      <text x={X(0) + 10} y={Y(last.y) + 5} className="now">{Math.round(last.y * 100)}%</text>
    </svg>
  );
}
