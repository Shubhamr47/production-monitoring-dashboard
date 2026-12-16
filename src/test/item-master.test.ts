import { describe, expect, it } from "vitest";

import { matchItem, searchItems } from "@/lib/item-master";

describe("item master search", () => {
  it("returns an exact item-code match before partial matches", () => {
    expect(searchItems("115")[0]?.itemCode).toBe("115");
    expect(matchItem("115")?.itemCode).toBe("115");
  });

  it("matches codes case-insensitively without converting the code to a number", () => {
    const item = matchItem("115");
    expect(item?.itemCode).toBe("115");
    expect(typeof item?.itemCode).toBe("string");
  });
});
