// כמה שיחות מלווה רואה להיום. אותו כלל במסך המלווה ובמסלול המודרך, כדי ששני הקישורים יגידו אותו דבר
import { beforeAll, describe, expect, it } from "vitest";
import { world } from "@sal-ishi/practice/today";
import { create, RONIT } from "@sal-ishi/practice/story";
import type { World } from "../src/types";
import { DAILY, queue, today } from "../src/triage";

let day: World, story: World;
beforeAll(() => { day = world(); story = create(); }, 30000);

describe("השיחות להיום", () => {
  it("לכל היותר המכסה היומית, לפי דחיפות, והשאר ממתין ולא נעלם", () => {
    for (const w of [day, story]) {
      const all = queue(w, RONIT);
      const { first, rest } = today(w, RONIT);
      expect(first.length).toBe(Math.min(DAILY, all.length));
      expect([...first, ...rest]).toEqual(all);
    }
  });
  it("במסלול המודרך יש יותר פניות ממכסה, ולכן הוא לא מציג את כולן כשיחות להיום", () => {
    expect(today(story, RONIT).first.length).toBe(DAILY);
  });
});
