// חיים, דמות שנוצרה ב-AI, אותה דמות שבסרטון. התמונות שלו מופיעות רק במסלול.
import { IMG } from "../../sal/src/ui/kit";
import hAlone from "./assets/haim/alone.webp";
import hChess from "./assets/haim/chess.webp";
import hFace from "./assets/haim/face.webp";
import hFamily from "./assets/haim/family.webp";
import hFriends from "./assets/haim/friends.webp";
import hGym from "./assets/haim/gym.webp";
import hHome from "./assets/haim/home.webp";
import hRonit from "./assets/haim/ronit.webp";
import hWalk from "./assets/haim/walk.webp";

export const H = { alone: hAlone, chess: hChess, face: hFace, family: hFamily, friends: hFriends, gym: hGym, home: hHome, ronit: hRonit, walk: hWalk };
const MINE: Record<string, string> = { club: hFriends, games: hChess, memory: hChess, gym: hGym, walk: hWalk, phone1: hFamily, support: hFamily, chair: hHome, bars: hHome };
// בתמונה הגדולה כתוב "חיים", ולכן רק תמונות שלו. לפעילות בלי תמונה שלו מוצג חיים בין חברים
export const heroOf = (t: { key: string }) => MINE[t.key] ?? hFriends;
export const imgOf = (t: { key: string; img: string }) => MINE[t.key] ?? IMG[t.img]!;
