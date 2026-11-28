import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limit";

describe("RateLimiter", () => {
  it("allows up to the limit within a window, then blocks until reset", () => {
    const rl = new RateLimiter(2, 1000);
    expect(rl.hit("a", 0).allowed).toBe(true);
    expect(rl.hit("a", 100).allowed).toBe(true);
    const blocked = rl.hit("a", 200);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(800);
    expect(rl.hit("a", 1000).allowed).toBe(true);
  });

  it("tracks keys separately and supports reset", () => {
    const rl = new RateLimiter(1, 1000);
    rl.hit("a", 0);
    expect(rl.hit("b", 0).allowed).toBe(true);
    rl.reset("a");
    expect(rl.hit("a", 0).allowed).toBe(true);
  });
});
