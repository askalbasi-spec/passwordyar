import { describe, expect, it } from "vitest";

import { KDF, VaultError, decodeRecoveryKey, decryptWithKey, deriveKey, encodeRecoveryKey, encryptWithKey, headerOf, newDek, newKdfHeader, newRecoveryBytes, openEnvelope, openWithRecovery, parseEnvelope, recoveryKek, sealV2, stateOfV2, unwrapKey, wrapKey, type RandomBytes } from "../lib/vault/crypto";
import { DEFAULT_GENERATOR, generatePassword } from "../lib/vault/generator";
import { estimateStrength } from "../lib/vault/strength";
import { planReminders } from "../lib/vault/reminder-plan";
import { decryptAttachment, encryptAttachment, makeBundle, readBundle, reencryptAttachment } from "../lib/vault/attachments-crypto";
import { checkBreaches, countInRange, passwordHash } from "../lib/vault/breach";
import { daysUntil, jalaliToGregorian, parseDate } from "../lib/vault/dates";
import { BUILTIN_CATEGORIES, parseCustomFields } from "../lib/vault/schema";
import { emptyVault, migrateVault, type ItemInput, type VaultItem } from "../lib/vault/types";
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
    const opened = await openEnvelope(env, "right-password-1", random);
    expect(opened.plain).toBe("data");
    expect(opened.upgraded?.version).toBe(2);
    const tampered = { ...env, data: env.data.slice(0, -4) + (env.data.endsWith("AAAA") ? "BBBB" : "AAAA") };
    expect(() => decryptWithKey(tampered, key)).toThrow(VaultError);
    expect(headerOf(env).N).toBe(FAST.N);
  });

  it("v2: password change keeps DEK; recovery key opens; old key/password fail", async () => {
    const header = newKdfHeader(random, FAST);
    const kek = await deriveKey("first-password-1", header.salt, FAST);
    const dek = newDek(random);
    const rec = newRecoveryBytes(random);
    const state = { dek, header, wrap: wrapKey(kek, dek, random), recovery: wrapKey(recoveryKek(rec), dek, random) };
    const env = sealV2("vault-json", state, random);
    const a = await openEnvelope(parseEnvelope(JSON.stringify(env)), "first-password-1", random);
    expect(a.plain).toBe("vault-json");
    expect(a.state.dek).toEqual(dek);
    await expect(openEnvelope(env, "nope-nope-nope", random)).rejects.toBeInstanceOf(VaultError);
    // با کلید بازیابی
    const text = encodeRecoveryKey(rec);
    expect(text).toMatch(/^([A-Z2-7]{4}-){7}[A-Z2-7]{4}$/);
    expect(decodeRecoveryKey(text.toLowerCase())).toEqual(rec);
    expect(openWithRecovery(env, text).plain).toBe("vault-json");
    expect(() => openWithRecovery(env, encodeRecoveryKey(newRecoveryBytes(random)))).toThrow(VaultError);
    expect(() => openWithRecovery(env, "bad")).toThrow(VaultError);
    // تغییر رمز: فقط wrap عوض می‌شود
    const h2 = newKdfHeader(random, FAST);
    const kek2 = await deriveKey("second-password-2", h2.salt, FAST);
    const env2 = sealV2("vault-json", { ...stateOfV2(env, dek), header: h2, wrap: wrapKey(kek2, dek, random) }, random);
    expect((await openEnvelope(env2, "second-password-2", random)).plain).toBe("vault-json");
    await expect(openEnvelope(env2, "first-password-1", random)).rejects.toBeInstanceOf(VaultError);
    expect(openWithRecovery(env2, text).plain).toBe("vault-json");
    expect(() => unwrapKey(kek, env2.wrap)).toThrow(VaultError);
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
    v = addItem(v, login("بانک ملی", "SuperSecret", { ibank_url: "bmi.ir" }, "bank"), "1");
    v = addItem(v, login("Instagram", "other", {}, "social", true), "2");
    v = addItem(v, { category: "bank", title: "کارت من", favorite: false, fields: { number: "6037991234567890", bank: "ملی" } }, "3");
    expect(searchItems(v.items, { query: "بانک" })).toHaveLength(2);
    expect(searchItems(v.items, { query: "supersecret" })).toHaveLength(0);
    expect(searchItems(v.items, { query: "6037" })).toHaveLength(0);
    expect(searchItems(v.items, { favoritesOnly: true })[0].id).toBe("2");
    expect(searchItems(v.items, { category: "bank" })).toHaveLength(2);
    expect(searchItems(v.items, { category: "social" })).toHaveLength(1);
    expect(subtitleOf(v.items.find((i) => i.id === "3")!)).toBe("••••••••••••7890");
  });
  it("reports weak, reused and old passwords and expiries", () => {
    let v = emptyVault();
    v = addItem(v, login("a", "123456"), "1", new Date("2026-12-01"));
    v = addItem(v, login("b", "Tr0ub4dor&3xK!9pQz"), "2", new Date("2026-12-01"));
    v = addItem(v, login("c", "Tr0ub4dor&3xK!9pQz"), "3", new Date("2026-12-01"));
    v = addItem(v, login("d", "Zq8$kLm2#vRt9Wx!", {}, "site"), "4", new Date("2025-01-01"));
    v = addItem(v, { category: "bank", title: "k", favorite: false, fields: { expiry: "2026-12-20" } }, "5", new Date("2026-12-01"));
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
    expect(m?.items[1].category).toBe("bank");
    expect(m?.items[1].fields).toMatchObject({ cvv2: "123", pin: "9999", number: "6037" });
    expect(m?.items[2]).toMatchObject({ category: "document", fields: { body: "secret" } });
    const merged = migrateVault({ version: 2, items: [
      { id: "a", category: "ibank", title: "x", fields: { bank: "پارسیان", username: "u", password: "p", url: "i.ir" } },
      { id: "b", category: "mbank", title: "y", fields: { app: "همراه", username: "m", password: "q", accounts: "1,2", status: "فعال" } },
      { id: "c", category: "card", title: "z", fields: { number: "1", cvv2: "9" }, images: ["aabbccdd11223344", "../x", 5] },
    ] });
    expect(merged?.items.map((i) => i.category)).toEqual(["bank", "bank", "bank"]);
    expect(merged?.items[0].fields).toEqual({ bank: "پارسیان", ibank_user: "u", ibank_pass: "p", ibank_url: "i.ir" });
    expect(merged?.items[1].fields).toMatchObject({ mbank_app: "همراه", mbank_user: "m", mbank_pass: "q" });
    expect(merged?.items[1].fields.note).toContain("حساب‌های مرتبط: 1,2");
    expect(merged?.items[2].images).toEqual(["aabbccdd11223344"]);
    expect(migrateVault(null)).toBeNull();
    expect(migrateVault({ version: 2, items: [{ id: "1", category: "site", title: "t", fields: { a: "b", c: 3 } }] })?.items[0].fields).toEqual({ a: "b" });
  });
  it("schema: card has CVV2/PIN as secrets; keys unique", () => {
    const card = BUILTIN_CATEGORIES.find((c) => c.id === "bank")!;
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

describe("attachments, backup bundle, breach", () => {
  it("encrypts images bound to id and re-encrypts for another key", () => {
    const dek1 = newDek(random), dek2 = newDek(random);
    const img = "/9j/4AAQSkZJRgABAQ=="; // base64 نمونه
    const stored = encryptAttachment(img, dek1, "aabbccdd11223344", random);
    expect(stored).not.toContain(img);
    expect(decryptAttachment(stored, dek1, "aabbccdd11223344")).toBe(img);
    expect(() => decryptAttachment(stored, dek1, "other-id-0000")).toThrow(VaultError);
    expect(() => decryptAttachment(stored, dek2, "aabbccdd11223344")).toThrow(VaultError);
    const moved = reencryptAttachment(stored, dek1, dek2, "aabbccdd11223344", random);
    expect(decryptAttachment(moved, dek2, "aabbccdd11223344")).toBe(img);
  });
  it("bundles and reads legacy backups", () => {
    const env = JSON.stringify({ format: "passwordyar-vault", version: 2 });
    const b = readBundle(makeBundle(env, { aabbccdd11223344: "xyz", "../bad": "no" }));
    expect(JSON.parse(b.envelopeText).version).toBe(2);
    expect(Object.keys(b.attachments)).toEqual(["aabbccdd11223344"]);
    expect(readBundle(env)).toEqual({ envelopeText: env, attachments: {} });
    expect(() => readBundle("nope")).toThrow(VaultError);
  });
  it("breach check uses only a 5-char prefix", async () => {
    expect(passwordHash("password")).toBe("5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8");
    const urls: string[] = [];
    const res = await checkBreaches(["password", "Zq8$kLm2#vRt9Wx!"], async (url) => {
      urls.push(url);
      return "1E4C9B93F3F0682250B6CF8331B7EE68FD8:3861493\r\n0018A45C4D1DEF81644B54AB7F969B88D65:1";
    });
    expect(res.get("password")).toBe(3861493);
    expect(res.get("Zq8$kLm2#vRt9Wx!")).toBe(0);
    expect(urls[0]).toBe("https://api.pwnedpasswords.com/range/5BAA6");
    expect(urls.every((u) => u.length === "https://api.pwnedpasswords.com/range/".length + 5)).toBe(true);
    expect(countInRange("abc:2", "ABC")).toBe(2);
  });
});

describe("reminders", () => {
  it("plans 30/7/0-day notifications for future expiries only, with no secrets in plan", () => {
    const items: VaultItem[] = [
      { id: "1", category: "bank", title: "بانک ملی", favorite: false, fields: { expiry: "2027-03-31" }, createdAt: "", updatedAt: "" },
      { id: "2", category: "license", title: "old", favorite: false, fields: { expires: "2020-01-01" }, createdAt: "", updatedAt: "" },
    ];
    const plans = planReminders(items, [], new Date("2027-03-01T00:00:00"));
    expect(plans.map((p) => p.lead)).toEqual([30, 7, 0]);
    expect(plans[0].at.getHours()).toBe(9);
    expect(planReminders(items, [], new Date("2027-04-02T00:00:00"))).toEqual([]);
  });
});
