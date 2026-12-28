import { describe, expect, it } from "vitest";

import { KDF, VaultError, decryptWithKey, deriveKey, encryptWithKey, headerOf, newKdfHeader, openEnvelope, parseEnvelope, type RandomBytes } from "../lib/vault/crypto";
import { DEFAULT_GENERATOR, generatePassword } from "../lib/vault/generator";
import { estimateStrength } from "../lib/vault/strength";
import { emptyVault, migrateVault, type ItemInput } from "../lib/vault/types";
import { addItem, deleteItem, formatCard, healthReport, makeId, maskNumber, mergeVaults, searchItems, toggleFavorite, updateItem } from "../lib/vault/vault";

// کلید ضعیف‌تر فقط برای سرعت آزمون
const FAST = { N: 2 ** 10, r: 8, p: 1 };
let counter = 1;
const random: RandomBytes = (n) => Uint8Array.from({ length: n }, () => (counter = (counter * 1103515245 + 12345) & 0xffffffff) >>> 24);

const login = (title: string, password: string, extra: Partial<ItemInput> = {}): ItemInput => ({ type: "login", title, category: "عمومی", favorite: false, username: "ali", password, ...extra });

describe("vault crypto", () => {
  it("round-trips and uses a fresh nonce each save", async () => {
    const header = newKdfHeader(random, FAST);
    const key = await deriveKey("correct horse battery", header.salt, FAST);
    const a = encryptWithKey("secret", key, header, random);
    const b = encryptWithKey("secret", key, header, random);
    expect(a.nonce).not.toBe(b.nonce);
    expect(a.data).not.toContain("secret");
    expect(decryptWithKey(parseEnvelope(JSON.stringify(a)), key)).toBe("secret");
  });

  it("rejects wrong password and tampering", async () => {
    const header = newKdfHeader(random, FAST);
    const key = await deriveKey("right-password-1", header.salt, FAST);
    const env = encryptWithKey("data", key, header, random);
    await expect(openEnvelope(env, "wrong-password-1")).rejects.toBeInstanceOf(VaultError);
    const opened = await openEnvelope(env, "right-password-1");
    expect(opened.plain).toBe("data");
    const tampered = { ...env, data: env.data.slice(0, -4) + (env.data.endsWith("AAAA") ? "BBBB" : "AAAA") };
    expect(() => decryptWithKey(tampered, key)).toThrow(VaultError);
    expect(headerOf(env).N).toBe(FAST.N);
  });

  it("rejects non-vault files and absurd KDF params", () => {
    expect(() => parseEnvelope("not json")).toThrow(VaultError);
    expect(() => parseEnvelope(JSON.stringify({ format: "x" }))).toThrow(VaultError);
    const header = newKdfHeader(random, FAST);
    const env = encryptWithKey("x", new Uint8Array(32), header, random);
    expect(() => parseEnvelope(JSON.stringify({ ...env, N: 2 ** 30 }))).toThrow(VaultError);
    expect(KDF.N).toBeGreaterThanOrEqual(2 ** 15);
  });
});

describe("generator and strength", () => {
  it("honours length and required classes", () => {
    for (let i = 0; i < 30; i++) {
      const p = generatePassword({ ...DEFAULT_GENERATOR, length: 12 }, random);
      expect(p).toHaveLength(12);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/[0-9]/);
      expect(p).toMatch(/[^a-zA-Z0-9]/);
      expect(p).not.toMatch(/[O0oIl1]/);
    }
  });
  it("digits only and invalid selection", () => {
    expect(generatePassword({ ...DEFAULT_GENERATOR, lower: false, upper: false, symbols: false, length: 10 }, random)).toMatch(/^[0-9]{10}$/);
    expect(() => generatePassword({ ...DEFAULT_GENERATOR, lower: false, upper: false, digits: false, symbols: false }, random)).toThrow();
  });
  it("rates strength", () => {
    expect(estimateStrength("123456").level).toBe(0);
    expect(estimateStrength("password").level).toBe(0);
    expect(estimateStrength("aaaaaaaaaa").level).toBeLessThanOrEqual(1);
    expect(estimateStrength("qwerty12345").level).toBeLessThanOrEqual(1);
    expect(estimateStrength("Tr0ub4dor&3xK!9pQz").level).toBeGreaterThanOrEqual(3);
  });
});

describe("vault operations", () => {
  it("adds, updates, favorites and deletes", () => {
    let v = emptyVault();
    v = addItem(v, login("Gmail", "x"), "a", new Date("2026-01-01"));
    v = updateItem(v, "a", login("Gmail 2", "y"), new Date("2026-01-02"));
    expect(v.items[0].title).toBe("Gmail 2");
    expect(v.items[0].createdAt < v.items[0].updatedAt).toBe(true);
    v = toggleFavorite(v, "a");
    expect(v.items[0].favorite).toBe(true);
    expect(deleteItem(v, "a").items).toHaveLength(0);
  });
  it("searches without matching secrets", () => {
    let v = emptyVault();
    v = addItem(v, login("بانک ملی", "SuperSecret", { category: "بانک", url: "bmi.ir" }), "1");
    v = addItem(v, login("Instagram", "other", { category: "شبکه اجتماعی", favorite: true }), "2");
    expect(searchItems(v.items, { query: "بانک" })).toHaveLength(1);
    expect(searchItems(v.items, { query: "supersecret" })).toHaveLength(0);
    expect(searchItems(v.items, { favoritesOnly: true })[0].id).toBe("2");
    expect(searchItems(v.items, { category: "بانک" })).toHaveLength(1);
    expect(searchItems(v.items, { type: "card" })).toHaveLength(0);
  });
  it("reports weak and reused passwords", () => {
    let v = emptyVault();
    v = addItem(v, login("a", "123456"), "1");
    v = addItem(v, login("b", "Tr0ub4dor&3xK!9pQz"), "2");
    v = addItem(v, login("c", "Tr0ub4dor&3xK!9pQz"), "3");
    const h = healthReport(v.items);
    expect(h.weak).toEqual(["1"]);
    expect(h.reused).toHaveLength(1);
    expect(h.score).toBe(0);
    expect(healthReport([]).score).toBe(100);
  });
  it("merges imports keeping the newer item", () => {
    const base = addItem(addItem(emptyVault(), login("old", "1"), "1", new Date("2026-01-01")), login("keep", "2"), "2", new Date("2026-01-01"));
    const incoming = addItem(addItem(emptyVault(), login("new", "1"), "1", new Date("2026-02-01")), login("fresh", "3"), "3", new Date("2026-01-01"));
    const r = mergeVaults(base, incoming);
    expect(r.added).toBe(1);
    expect(r.updated).toBe(1);
    expect(r.vault.items.find((i) => i.id === "1")?.title).toBe("new");
    expect(r.vault.items).toHaveLength(3);
  });
  it("migrates safely and formats", () => {
    expect(migrateVault(null)).toBeNull();
    expect(migrateVault({ items: [{ id: "1", type: "bad" }, { id: "2", type: "note", title: "t", text: "x" }] })?.items).toHaveLength(1);
    expect(maskNumber("6037 9912 3456 7890")).toBe("••••••••••••7890");
    expect(formatCard("6037991234567890")).toBe("6037 9912 3456 7890");
    expect(makeId(random)).toHaveLength(24);
  });
});
