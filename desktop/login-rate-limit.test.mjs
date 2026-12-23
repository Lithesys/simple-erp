import { describe, expect, it } from "vitest";
import { createDesktopLoginRateLimiter } from "./login-rate-limit.mjs";

describe("desktop login rate limit", () => {
  it("limits one account without blocking unrelated accounts early", () => {
    const limiter = createDesktopLoginRateLimiter();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(limiter.check("employee", 1_000).allowed).toBe(true);
    }
    expect(limiter.check("employee", 1_000)).toMatchObject({
      allowed: false,
      retryAfterSeconds: 900,
    });
    expect(limiter.check("different", 1_000).allowed).toBe(true);
  });

  it("bounds username tracking after the global limit is reached", () => {
    const limiter = createDesktopLoginRateLimiter();
    for (let attempt = 0; attempt < 40; attempt += 1) {
      expect(limiter.check(`user-${attempt}`, 1_000).allowed).toBe(true);
    }
    expect(limiter.check("user-40", 1_000).allowed).toBe(false);
    expect(limiter.check("another-untrusted-name", 1_001).allowed).toBe(false);
  });

  it("opens a fresh window after expiration", () => {
    const limiter = createDesktopLoginRateLimiter();
    for (let attempt = 0; attempt < 40; attempt += 1) {
      limiter.check(`user-${attempt}`, 1_000);
    }
    expect(limiter.check("fresh-window", 901_000).allowed).toBe(true);
  });
});
