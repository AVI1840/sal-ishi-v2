// חיפוש אדם מכל מסך: לפי שם, טלפון או כתובת, גם כשמקלידים בלי מקפים או בלי ה-0.
import { describe, expect, it } from "vitest";
import { findPeople } from "../src/search";
import { mk } from "./fixture";

function world() {
  const w = mk();
  Object.assign(w.people[0]!, { first: "רחל", last: "אביב", phone: "0505550100", address: "הדקל 4" });
  Object.assign(w.people[1]!, { first: "משה", last: "בן צבי", phone: "025550111", contact: { name: "דנה", rel: "בת", phone: "0525550122" } });
  return w.people;
}
const found = (q: string) => findPeople(world(), q).map((p) => p.id);

describe("חיפוש אדם", () => {
  it("לפי שם, בכל סדר ובחלק ממנו", () => {
    expect(found("רחל")).toEqual(["p1"]);
    expect(found("אביב רח")).toEqual(["p1"]);
    expect(found("צבי")).toEqual(["p2"]);
  });
  it("לפי טלפון, עם או בלי מקפים, גם של איש הקשר", () => {
    expect(found("050-555")).toEqual(["p1"]);
    expect(found("5550111")).toEqual(["p2"]);
    expect(found("0525550122")).toEqual(["p2"]);
  });
  it("לפי כתובת", () => expect(found("דקל")).toEqual(["p1"]));
  it("פחות משני תווים, או שאין כזה: כלום", () => {
    expect(found("ר")).toEqual([]);
    expect(found("   ")).toEqual([]);
    expect(found("שלומית")).toEqual([]);
  });
});
