import { createHmac } from "crypto";
import { describe, it, expect, beforeAll } from "vitest";
import { checkEmailVerifyToken, checkPasswordResetToken, emailVerifyToken, passwordResetToken, readPasswordResetToken, safeNextPath } from "@/lib/authTokens";

beforeAll(() => { process.env.NEXTAUTH_SECRET = "test-secret"; });

describe("email verification tokens", () => {
  it("accepts the token for its own user only", () => {
    const t = emailVerifyToken("user-a");
    expect(checkEmailVerifyToken("user-a", t)).toBe("valid");
    expect(checkEmailVerifyToken("user-b", t)).toBe("invalid");
    expect(checkEmailVerifyToken("user-a", "nope")).toBe("invalid");
  });
  it("expires after 24 hours and can't be extended by editing the date", () => {
    const now = Date.UTC(2026, 11, 23);
    const t = emailVerifyToken("user-a", now);
    const day = 24 * 60 * 60 * 1000;
    expect(checkEmailVerifyToken("user-a", t, now + day - 1)).toBe("valid");
    expect(checkEmailVerifyToken("user-a", t, now + day)).toBe("expired");
    const forged = `${now + 10 * day}.${t.split(".")[1]}`;
    expect(checkEmailVerifyToken("user-a", forged, now + day)).toBe("invalid");
  });
  it("treats links from before expiry was added as expired", () => {
    const old = createHmac("sha256", "test-secret").update("verify:user-a").digest("base64url");
    expect(checkEmailVerifyToken("user-a", old)).toBe("expired");
    expect(checkEmailVerifyToken("user-b", old)).toBe("invalid");
  });
});

describe("password reset tokens", () => {
  const now = Date.UTC(2026, 11, 16, 10);
  it("works within the hour for the current password hash", () => {
    const t = passwordResetToken("u1", "hash-1", now);
    expect(readPasswordResetToken(t, now)?.userId).toBe("u1");
    expect(checkPasswordResetToken(t, "hash-1", now + 59 * 60_000)).toBe(true);
  });
  it("expires after an hour", () => {
    const t = passwordResetToken("u1", "hash-1", now);
    expect(checkPasswordResetToken(t, "hash-1", now + 61 * 60_000)).toBe(false);
  });
  it("stops working once the password changes", () => {
    const t = passwordResetToken("u1", "hash-1", now);
    expect(checkPasswordResetToken(t, "hash-2", now)).toBe(false);
  });
  it("rejects tampering with the user id", () => {
    const [, sig] = passwordResetToken("u1", "hash-1", now).split(".");
    const forged = `${Buffer.from(`u2.${now + 3_600_000}`).toString("base64url")}.${sig}`;
    expect(checkPasswordResetToken(forged, "hash-1", now)).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("allows same-site paths", () => {
    expect(safeNextPath("/jobs/abc")).toBe("/jobs/abc");
    expect(safeNextPath("/developers")).toBe("/developers");
  });
  it("blocks other sites and loops", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/login", "/register?x=1", "/api/auth/x", "", null]) {
      expect(safeNextPath(bad)).toBeNull();
    }
  });
});
