// מי מחובר. בלי שרת: הדמויות של ההדגמה.
import { HAIM, RONIT } from "@sal-ishi/engine/sim";
import { net, REMOTE } from "./link";

export const myComp = () => (REMOTE ? (net.me?.comp ?? "") : RONIT);
export const myPid = () => (REMOTE ? (net.me?.pid ?? "") : HAIM);
export const myProv = () => (REMOTE ? net.me?.prov : undefined);
/** בהדגמה המפעיל רואה שכונה אחת. בייצור: כל הקבוצות שלו */
export const myNb = (nb: string) => REMOTE || nb === "pz";
