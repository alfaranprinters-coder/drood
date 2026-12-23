import { z } from "zod";

export const MAX_SINGLE_SUBMISSION = 10_000_000;
export const MAX_TARGET_COUNT = 9_000_000_000_000;

export const uuidSchema = z.string().uuid("غلط شناختی کوڈ (UUID)");

export const positiveSafeIntSchema = z
  .number({
    message: "براہ کرم ایک درست عدد درج کریں۔",
  })
  .finite("غیر درست عدد قابل قبول نہیں ہے۔")
  .int("صرف مکمل عدد (اعشاریہ کے بغیر) درج کریں۔")
  .refine((v) => Number.isSafeInteger(v), {
    message: "یہ عدد محفوظ حد سے باہر ہے۔",
  })
  .refine((v) => v >= 1, {
    message: "تعداد کم از کم 1 ہونی چاہیے۔",
  })
  .refine((v) => v <= MAX_SINGLE_SUBMISSION, {
    message: "ایک اندراج میں زیادہ سے زیادہ 10,000,000 درج کیا جا سکتا ہے۔",
  });

export const targetCountSchema = z
  .number({ message: "براہ کرم درست ہدف درج کریں۔" })
  .finite("غیر درست ہدف۔")
  .int("ہدف مکمل عدد ہونا چاہیے۔")
  .refine((v) => Number.isSafeInteger(v) && v >= 1 && v <= MAX_TARGET_COUNT, {
    message: "ہدف 1 سے 9,000,000,000,000 کے درمیان ہونا چاہیے۔",
  });

export const memberNameSchema = z
  .string()
  .trim()
  .min(2, "نام کم از کم 2 حروف پر مشتمل ہونا چاہیے۔")
  .max(60, "نام زیادہ سے زیادہ 60 حروف کا ہو سکتا ہے۔")
  .refine((val) => !/[<>]/.test(val), {
    message: "نام میں غیر مجاز علامات شامل نہیں ہو سکتیں۔",
  });

export const registerMemberSchema = z.object({
  displayName: memberNameSchema,
  deviceFingerprint: z.string().max(128).optional(),
});

export const recoveryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^DRD-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/, {
    message: "ریکوری کوڈ کا درست فارمیٹ: DRD-XXXX-XXXX-XXXX",
  });

export const recoverMemberSchema = z.object({
  recoveryCode: recoveryCodeSchema,
});

export const submitRecitationSchema = z.object({
  clientSubmissionId: uuidSchema,
  missionId: uuidSchema,
  quantity: positiveSafeIntSchema,
  clientSubmittedAt: z.string().datetime({ offset: true }).optional(),
});

export const createCorrectionRequestSchema = z
  .object({
    entryId: uuidSchema,
    requestType: z.enum(["reverse", "adjust"]),
    requestedQuantity: positiveSafeIntSchema.optional(),
    reason: z
      .string()
      .trim()
      .min(3, "وجہ کم از کم 3 حروف کی ہونی چاہیے۔")
      .max(500, "وجہ زیادہ سے زیادہ 500 حروف کی ہو سکتی ہے۔"),
  })
  .refine(
    (data) =>
      (data.requestType === "reverse" && data.requestedQuantity === undefined) ||
      (data.requestType === "adjust" && data.requestedQuantity !== undefined),
    {
      message: "درستگی کے لیے نئی تعداد ضروری ہے۔",
      path: ["requestedQuantity"],
    }
  );

export const adminLoginSchema = z.object({
  email: z.string().trim().email("درست ای میل درج کریں۔"),
  password: z.string().min(8, "پاس ورڈ کم از کم 8 حروف کا ہونا چاہیے۔"),
});

export const adminUpdateMissionSchema = z.object({
  missionId: uuidSchema.optional(),
  title: z
    .string()
    .trim()
    .min(2, "عنوان کم از کم 2 حروف کا ہونا چاہیے۔")
    .max(120, "عنوان زیادہ سے زیادہ 120 حروف کا ہو سکتا ہے۔"),
  description: z.string().trim().max(1000, "تفصیل بہت طویل ہے۔"),
  duroodTextAr: z
    .string()
    .trim()
    .min(2, "درود شریف یا ذکر کا عربی متن درج کریں۔")
    .max(4000, "عربی متن بہت طویل ہے۔"),
  targetCount: targetCountSchema,
  status: z.enum(["active", "paused", "completed"]),
});

export const adminMemberStatusSchema = z.object({
  status: z.enum(["active", "suspended"]),
  reason: z.string().trim().max(300).optional(),
});

export const adminReverseEntrySchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "واپسی کی وجہ کم از کم 3 حروف کی ہونی چاہیے۔")
    .max(500, "وجہ بہت طویل ہے۔"),
});

export const adminReviewCorrectionSchema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    adminNote: z.string().trim().max(500).optional(),
    adjustedQuantity: positiveSafeIntSchema.optional(),
  })
  .refine(
    (data) =>
      data.decision === "reject" ||
      (data.adminNote?.trim().length ?? 0) >= 3,
    {
      message: "منظوری کے لیے مختصر نوٹ/وجہ درج کریں۔",
      path: ["adminNote"],
    }
  );

/**
 * Safely parse a raw string entered by a user into a strictly valid positive integer.
 * Converts Arabic-Indic (٠-٩) and Extended Arabic-Indic / Urdu (۰-۹) digits cleanly!
 */
export function parseQuantityInput(raw: string): number | null {
  if (typeof raw !== "string") return null;
  const normalized = raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[,،\s]/g, "");

  if (!/^\d+$/.test(normalized)) {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_SINGLE_SUBMISSION) {
    return null;
  }
  return parsed;
}

export const reflectionCategorySchema = z.enum(["ayah", "hadith", "quote"], {
  message: "درست قسم منتخب کریں (آیت، حدیث یا آج کی بات)۔",
});

const isoDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "تاریخ کا فارمیٹ YYYY-MM-DD ہونا چاہیے۔");

const optionalTrimmedText = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} بہت طویل ہے۔`)
    .refine((v) => v.length === 0 || v.length >= min, {
      message: `${label} کم از کم ${min} حروف پر مشتمل ہونا چاہیے۔`,
    })
    .optional()
    .nullable()
    .transform((v) => (v && v.trim().length > 0 ? v.trim() : null));

export const adminCreateReflectionSchema = z.object({
  category: reflectionCategorySchema,
  publishDate: isoDateSchema.optional(),
  title: optionalTrimmedText(2, 120, "عنوان"),
  arabicText: optionalTrimmedText(2, 3000, "عربی متن"),
  urduText: z
    .string()
    .trim()
    .min(4, "اردو متن / ترجمہ کم از کم 4 حروف کا ہونا چاہیے۔")
    .max(2000, "اردو متن بہت طویل ہے۔"),
  reference: optionalTrimmedText(2, 160, "حوالہ"),
  isPublished: z.boolean().optional().default(true),
  isPinned: z.boolean().optional().default(false),
});

export const adminUpdateReflectionSchema = z
  .object({
    category: reflectionCategorySchema.optional(),
    publishDate: isoDateSchema.optional(),
    title: optionalTrimmedText(2, 120, "عنوان"),
    arabicText: optionalTrimmedText(2, 3000, "عربی متن"),
    urduText: z
      .string()
      .trim()
      .min(4, "اردو متن / ترجمہ کم از کم 4 حروف کا ہونا چاہیے۔")
      .max(2000, "اردو متن بہت طویل ہے۔")
      .optional(),
    reference: optionalTrimmedText(2, 160, "حوالہ"),
    isPublished: z.boolean().optional(),
    isPinned: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "اپڈیٹ کے لیے کم از کم ایک فیلڈ فراہم کریں۔",
  });
