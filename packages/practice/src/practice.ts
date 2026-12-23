// סביבת תרגול שלמה: העולם והמשתמשים שלו. נקרא בבנייה של גרסת הקישור, ובשרת רק ב-MODE=demo.
import type { User } from "@sal-ishi/engine/access";
import type { Policy, World } from "@sal-ishi/engine/types";
import { create } from "./sim";
import { users } from "./users";

export function practice(policy?: Partial<Policy>): { world: () => World; users: User[] } {
  const world = () => create(policy, { story: false });
  const w = world();
  // מנהל המשתמשים קיים רק מול השרת, ולכן ההרשאה הזו לא משנה דבר בגרסת הקישור
  return { world, users: users(w).map((u) => (u.id === "ops" ? { ...u, admin: true } : u)) };
}
