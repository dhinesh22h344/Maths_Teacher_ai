import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getTimeBasedGreeting } from "../utils";

describe("getTimeBasedGreeting", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("returns Good morning at 9am", () => {
    vi.setSystemTime(new Date("2024-01-01T09:00:00"));
    expect(getTimeBasedGreeting()).toBe("Good morning");
  });

  it("returns Good afternoon at 2pm", () => {
    vi.setSystemTime(new Date("2024-01-01T14:00:00"));
    expect(getTimeBasedGreeting()).toBe("Good afternoon");
  });

  it("returns Good evening at 8pm", () => {
    vi.setSystemTime(new Date("2024-01-01T20:00:00"));
    expect(getTimeBasedGreeting()).toBe("Good evening");
  });

  it("returns Good morning at 5am boundary", () => {
    vi.setSystemTime(new Date("2024-01-01T05:00:00"));
    expect(getTimeBasedGreeting()).toBe("Good morning");
  });

  it("returns Good evening at midnight", () => {
    vi.setSystemTime(new Date("2024-01-01T00:00:00"));
    expect(getTimeBasedGreeting()).toBe("Good evening");
  });

  it("returns Good afternoon at 12pm", () => {
    vi.setSystemTime(new Date("2024-01-01T12:00:00"));
    expect(getTimeBasedGreeting()).toBe("Good afternoon");
  });
});
