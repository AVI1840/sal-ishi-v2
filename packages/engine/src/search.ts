import type { Person } from "./types";

const digits = (s: string) => s.replace(/\D/g, "");
/** אנשים לפי שם, טלפון או כתובת. מחזיר רק מתוך מה שהמשתמש כבר רואה */
export function findPeople(people: Person[], q: string): Person[] {
  const words = q.trim().split(/\s+/).filter(Boolean);
  if (words.join("").length < 2) return [];
  const num = /^[\d\s()+-]+$/.test(q) ? digits(q) : "";
  return people.filter((p) => {
    if (num.length >= 3) return [p.phone, p.contact?.phone].some((x) => x && digits(x).includes(num));
    const text = `${p.first} ${p.last} ${p.address ?? ""}`;
    return words.every((x) => text.includes(x));
  });
}
