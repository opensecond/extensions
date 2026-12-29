import { describe, expect, it } from "vitest";
import { CalendarPage } from "./desktop/index.js";

describe("calendar desktop view exports", () => {
  it("exports CalendarPage component", () => {
    expect(typeof CalendarPage).toBe("function");
  });
});
