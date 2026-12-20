import { describe, expect, it } from "vitest";
import { computeAuthoritativeProgress } from "@/lib/ledger";
import {
  parseQuantityInput,
  positiveSafeIntSchema,
  recoveryCodeSchema,
} from "@/lib/validation";
import { buildCsvDocument, escapeCsvCell } from "@/lib/security/csv";
import {
  generateRecoveryCode,
  getRecoveryCodeHint,
  hashRecoveryCode,
} from "@/lib/security/recovery";

describe("Mathematical Counting & Ledger Accuracy", () => {
  it("Test 1: submitting 100 increases total by exactly 100", () => {
    const progress = computeAuthoritativeProgress(
      [{ client_submission_id: "u1", quantity: 100, entry_type: "submission" }],
      1000
    );
    expect(progress.totalCompleted).toBe(BigInt(100));
    expect(progress.remainingCount).toBe(BigInt(900));
    expect(progress.overCompletedBy).toBe(BigInt(0));
    expect(progress.progressPercent).toBe(10);
  });

  it("Test 2: same submission UUID repeated 5 times counts only once", () => {
    const repeatedUuid = "11111111-1111-4111-8111-111111111111";
    const entries = Array.from({ length: 5 }, () => ({
      client_submission_id: repeatedUuid,
      quantity: 250,
      entry_type: "submission" as const,
    }));

    const progress = computeAuthoritativeProgress(entries, 1000);
    expect(progress.totalCompleted).toBe(BigInt(250));
    expect(progress.remainingCount).toBe(BigInt(750));
  });

  it("Test 3 & 12: handles large simultaneous submissions accurately without floating-point loss", () => {
    const entries = Array.from({ length: 500 }, (_, i) => ({
      client_submission_id: `sub-${i}`,
      quantity: 1234,
      entry_type: "submission" as const,
    }));

    const progress = computeAuthoritativeProgress(entries, 500000);
    expect(progress.totalCompleted).toBe(BigInt(617000));
    // Remaining MUST never become negative!
    expect(progress.remainingCount).toBe(BigInt(0));
    expect(progress.overCompletedBy).toBe(BigInt(117000));
    // Visual bar capped at 100 while actual percentage preserved
    expect(progress.progressPercent).toBe(100);
    expect(progress.actualProgressPercent).toBe(123.4);
  });

  it("Test 10: reversed entries adjust collective total mathematically via compensating ledger row", () => {
    const progress = computeAuthoritativeProgress(
      [
        { client_submission_id: "e1", quantity: 100, entry_type: "submission" },
        { client_submission_id: "e2", quantity: 500, entry_type: "submission" },
        { client_submission_id: "rev-e2", quantity: -500, entry_type: "reversal" },
        { client_submission_id: "adj-e2", quantity: 50, entry_type: "adjustment" },
      ],
      1000
    );
    expect(progress.totalCompleted).toBe(BigInt(150));
    expect(progress.remainingCount).toBe(BigInt(850));
  });
});

describe("Strict Input Validation & Security", () => {
  it("rejects zero, negative, NaN, Infinity, floats, and unsafe integers", () => {
    expect(positiveSafeIntSchema.safeParse(0).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(-10).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(Number.NaN).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(Number.POSITIVE_INFINITY).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(12.5).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(Number.MAX_SAFE_INTEGER + 10).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(10_000_001).success).toBe(false);
    expect(positiveSafeIntSchema.safeParse(100).success).toBe(true);
  });

  it("parses Western, Arabic-Indic, and Urdu numerals safely", () => {
    expect(parseQuantityInput("100")).toBe(100);
    expect(parseQuantityInput("1,250")).toBe(1250);
    expect(parseQuantityInput("١٢٣")).toBe(123);
    expect(parseQuantityInput("۵۰۰")).toBe(500);
    expect(parseQuantityInput("0")).toBeNull();
    expect(parseQuantityInput("-50")).toBeNull();
    expect(parseQuantityInput("12.5")).toBeNull();
    expect(parseQuantityInput("abc")).toBeNull();
  });

  it("generates valid high-entropy recovery codes and never exposes raw code in hash/hint", () => {
    const code = generateRecoveryCode();
    expect(recoveryCodeSchema.safeParse(code).success).toBe(true);

    const hash = hashRecoveryCode(code);
    const hint = getRecoveryCodeHint(code);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(code);
    expect(hint).toMatch(/^DRD-••••-••••-[A-Z0-9]{4}$/);
    expect(hashRecoveryCode(code.toLowerCase())).toBe(hash);
  });

  it("neutralizes CSV formula injection and includes UTF-8 BOM for Urdu/Arabic", () => {
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe(`"'=SUM(A1:A2)"`);
    expect(escapeCsvCell("+cmd|' /C calc'!A0")).toBe(`"'+cmd|' /C calc'!A0"`);
    expect(escapeCsvCell("@evil")).toBe(`"'@evil"`);

    const doc = buildCsvDocument(["نام", "تعداد"], [["محمد احمد", 100]]);
    expect(doc.startsWith("\uFEFF")).toBe(true);
    expect(doc).toContain("محمد احمد");
  });
});
