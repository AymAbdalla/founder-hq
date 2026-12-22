import { createHmac, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifySignature } from "@/lib/github/signature";

// Secrets and bodies are made at run time; nothing here is a real key.
const secret = randomBytes(32).toString("hex");
const body = Buffer.from(JSON.stringify({ hello: "world", n: randomBytes(4).toString("hex") }));
const sign = (key: string, data: Buffer | string) => "sha256=" + createHmac("sha256", key).update(data).digest("hex");

describe("verifySignature", () => {
  it("accepts the signature GitHub would send", () => {
    expect(verifySignature(secret, body, sign(secret, body))).toBe(true);
  });

  it("refuses a signature made with another secret", () => {
    expect(verifySignature(secret, body, sign(randomBytes(32).toString("hex"), body))).toBe(false);
  });

  it("refuses an altered body with the old signature", () => {
    const header = sign(secret, body);
    expect(verifySignature(secret, Buffer.concat([body, Buffer.from(" ")]), header)).toBe(false);
  });

  it("refuses a missing header", () => {
    expect(verifySignature(secret, body, null)).toBe(false);
    expect(verifySignature(secret, body, "")).toBe(false);
  });

  it("refuses the wrong prefix, and the old sha1 style", () => {
    const hex = sign(secret, body).slice("sha256=".length);
    expect(verifySignature(secret, body, hex)).toBe(false);
    expect(verifySignature(secret, body, `sha1=${hex}`)).toBe(false);
    expect(verifySignature(secret, body, `SHA256=${hex}`)).toBe(false);
  });

  it("never throws on odd lengths or characters, and refuses them", () => {
    const hex = sign(secret, body).slice("sha256=".length);
    for (const odd of ["sha256=", "sha256=abc", `sha256=${hex}00`, `sha256=${hex.slice(2)}`, `sha256=${"z".repeat(64)}`, "sha256=\u0000", `sha256=${hex} `, "x".repeat(10_000)]) {
      expect(() => verifySignature(secret, body, odd)).not.toThrow();
      expect(verifySignature(secret, body, odd)).toBe(false);
    }
  });

  it("refuses an empty secret", () => {
    expect(verifySignature("", body, sign("", body))).toBe(false);
  });
});
