// שם התפקיד שמוצג למשתמש. תפקידים שונים של "ניהול" לא נראים אותו דבר
import { describe, expect, it } from "vitest";
import { roleName } from "../src/names";
import { USERS } from "./fixture";

describe("שם התפקיד", () => {
  it("לכל תפקיד שם משלו", () => {
    expect([USERS.hq, USERS.coord, USERS.comp, USERS.vendor, USERS.fin, USERS.prof, USERS.citizen, USERS.state].map(roleName))
      .toEqual(["ניהול ארצי", "רכז שכונה", "מלווה", "מפעיל שירות", "בקרה כספית", "גורם מקצועי", "אזרח", "מטה התוכנית"]);
  });
  it("מנהל משתמשים שאין לו תפקיד אחר", () => {
    expect(roleName({ id: "a", name: "א", role: "ops", admin: true })).toBe("מנהל משתמשים");
  });
});
