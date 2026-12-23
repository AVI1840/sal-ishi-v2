// מי מחובר. אותה תשובה בדפדפן ומול השרת.
import { net } from "./link";

export const myComp = () => net.me?.comp ?? "";
export const myPid = () => net.me?.pid ?? "";
export const myProv = () => net.me?.prov ?? "";
