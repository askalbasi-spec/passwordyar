import { describe, expect, it } from "vitest";

import { KDF, VaultError, decryptWithKey, deriveKey, encryptWithKey, headerOf, newKdfHeader, openEnvelope, parseEnvelope, type RandomBytes } from "../lib/vault/crypto";
import { DEFAULT_GENERATOR, generatePassword } from "../lib/vault/generator";
import { estimateStrength } from "../lib/vault/strength";
import { daysUntil, jalaliToGregorian, parseDate } from "../lib/vault/dates";
import { BUILTIN_CATEGORIES, parseCustomFields } from "../lib/vault/schema";
import { emptyVault, migrateVault, type ItemInput } from "../lib/vault/types";
import { addCustomCategory, addItem, deleteItem, formatCard, healthReport, makeId, maskNumber, mergeVaults, removeCustomCategory, searchItems, subtitleOf, toggleFavorite, updateItem } from "../lib/vault/vault";

// کلید ضعیف‌تر فقط برای سرعت آزمون
const FAST = { N: 2 ** 10, r: 8, p: 1 };
let counter = 1;
const random: RandomBytes = (n) => Uint8Array.from({ length: n }, () => (counter = (counter * 1103515245 + 12345) & 0xffffffff) >>> 24);

const login = (title: string, password: string, fields: Record<string, string> = {}, category = "site", favorite = false): ItemInput => ({ category, title, favorite, fields: { username: "ali", password, ...fields } });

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
    v = addItem(v, login("بانک ملی", "SuperSecret", { url: "bmi.ir" }, "ibank"), "1");
    v = addItem(v, login("Instagram", "other", {}, "social", true), "2");
    v = addItem(v, { category: "card", title: "کارت من", favorite: false, fields: { number: "6037991234567890", bank: "ملی" } }, "3");
    expect(searchItems(v.items, { query: "بانک" })).toHaveLength(2);
    expect(searchItems(v.items, { query: "supersecret" })).toHaveLength(0);
    expect(searchItems(v.items, { query: "6037" })).toHaveLength(0);
    expect(searchItems(v.items, { favoritesOnly: true })[0].id).toBe("2");
    expect(searchItems(v.items, { category: "ibank" })).toHaveLength(1);
    expect(subtitleOf(v.items.find((i) => i.id === "3")!)).toBe("••••••••••••7890");
  });
  it("reports weak, reused and old passwords and expiries", () => {
    let v = emptyVault();
    v = addItem(v, login("a", "123456"), "1", new Date("2026-12-01"));
    v = addItem(v, login("b", "Tr0ub4dor&3xK!9pQz"), "2", new Date("2026-12-01"));
    v = addItem(v, login("c", "Tr0ub4dor&3xK!9pQz"), "3", new Date("2026-12-01"));
    v = addItem(v, login("d", "Zq8$kLm2#vRt9Wx!", {}, "site"), "4", new Date("2025-01-01"));
    v = addItem(v, { category: "card", title: "k", favorite: false, fields: { expiry: "2026-12-20" } }, "5", new Date("2026-12-01"));
    const h = healthReport(v.items, [], new Date("2026-12-15"));
    expect(h.weak).toEqual(["1"]);
    expect(h.reused).toHaveLength(1);
    expect(h.old).toEqual(["4"]);
    expect(h.expiring).toEqual([{ id: "5", field: "تاریخ انقضا (مثلاً ۱۴۰۸/۰۵)", days: 5 }]);
    expect(h.score).toBe(0);
    expect(healthReport([]).score).toBe(100);
  });
  it("merges imports keeping the newer item", () => {
    const base = addItem(addItem(emptyVault(), login("old", "1"), "1", new Date("2026-01-01")), login("keep", "2"), "2", new Date("2026-01-01"));
    const incoming = addCustomCategory(addItem(addItem(emptyVault(), login("new", "1"), "1", new Date("2026-02-01")), login("fresh", "3"), "3", new Date("2026-01-01")), { id: "custom:1", label: "x", fields: [] });
    const r = mergeVaults(base, incoming);
    expect(r.added).toBe(1);
    expect(r.updated).toBe(1);
    expect(r.vault.items.find((i) => i.id === "1")?.title).toBe("new");
    expect(r.vault.items).toHaveLength(3);
    expect(r.vault.customCategories).toHaveLength(1);
  });
  it("custom categories", () => {
    const fields = parseCustomFields("نام کاربری\n*رمز عبور\n\n  *کد  ");
    expect(fields.map((f) => [f.label, f.secret])).toEqual([["نام کاربری", false], ["رمز عبور", true], ["کد", true]]);
    let v = addCustomCategory(emptyVault(), { id: "custom:a", label: "دفتر مهندسی", fields });
    v = addItem(v, { category: "custom:a", title: "سامانه", favorite: false, fields: { f1: "ali", f2: "abc" } }, "1");
    expect(removeCustomCategory(v, "custom:a").customCategories).toHaveLength(1);
    expect(removeCustomCategory(deleteItem(v, "1"), "custom:a").customCategories).toHaveLength(0);
    expect(subtitleOf(v.items[0], v.customCategories)).toBe("ali");
  });
  it("migrates v1 vaults and keeps CVV2/PIN", () => {
    const m = migrateVault({ items: [
      { id: "1", type: "login", title: "g", username: "u", password: "p", url: "x.com" },
      { id: "2", type: "card", title: "c", number: "6037", cvv2: "123", pin: "9999", bank: "b" },
      { id: "3", type: "note", title: "n", text: "secret" },
      { id: "4", type: "bad" },
    ] });
    expect(m?.version).toBe(2);
    expect(m?.items).toHaveLength(3);
    expect(m?.items[0].fields).toEqual({ username: "u", password: "p", url: "x.com" });
    expect(m?.items[1].fields).toMatchObject({ cvv2: "123", pin: "9999", number: "6037" });
    expect(m?.items[2]).toMatchObject({ category: "document", fields: { body: "secret" } });
    expect(migrateVault(null)).toBeNull();
    expect(migrateVault({ version: 2, items: [{ id: "1", category: "site", title: "t", fields: { a: "b", c: 3 } }] })?.items[0].fields).toEqual({ a: "b" });
  });
  it("schema: card has CVV2/PIN as secrets; keys unique", () => {
    const card = BUILTIN_CATEGORIES.find((c) => c.id === "card")!;
    expect(card.fields.find((f) => f.key === "cvv2")?.kind).toBe("secret");
    expect(card.fields.find((f) => f.key === "pin")?.kind).toBe("secret");
    expect(new Set(BUILTIN_CATEGORIES.map((c) => c.id)).size).toBe(BUILTIN_CATEGORIES.length);
    for (const c of BUILTIN_CATEGORIES) expect(new Set(c.fields.map((f) => f.key)).size).toBe(c.fields.length);
  });
  it("formats", () => {
    expect(maskNumber("6037 9912 3456 7890")).toBe("••••••••••••7890");
    expect(formatCard("6037991234567890")).toBe("6037 9912 3456 7890");
    expect(makeId(random)).toHaveLength(24);
  });
});

describe("dates", () => {
  it("converts jalali to gregorian", () => {
    expect(jalaliToGregorian(1403, 1, 1)).toEqual([2024, 3, 20]);
    expect(jalaliToGregorian(1400, 1, 1)).toEqual([2021, 3, 21]);
    expect(jalaliToGregorian(1404, 12, 29)).toEqual([2026, 3, 20]);
  });
  it("parses formats", () => {
    expect(parseDate("۱۴۰۳/۰۱/۰۱")?.toISOString().slice(0, 10)).toBe("2024-03-20");
    expect(parseDate("2026-05-31")?.toISOString().slice(0, 10)).toBe("2026-05-31");
    expect(parseDate("1408/05")).not.toBeNull();
    expect(parseDate("abc")).toBeNull();
    expect(parseDate("")).toBeNull();
    expect(parseDate("1403/13/01")).toBeNull();
    expect(daysUntil(new Date(Date.UTC(2026, 11, 20)), new Date("2026-12-15T12:00:00Z"))).toBe(5);
  });
});
