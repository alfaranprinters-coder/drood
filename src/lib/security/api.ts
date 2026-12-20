import { NextRequest, NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { isSupabaseFullyConfigured } from "@/lib/supabase/config";
import { hashIdentifier } from "@/lib/security/recovery";

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function configMissingResponse() {
  return NextResponse.json(
    {
      error: "سسٹم ابھی Supabase ڈیٹا بیس سے منسلک نہیں ہے۔ براہ کرم ماحولیاتی متغیرات (environment variables) سیٹ کریں۔",
      code: "SUPABASE_NOT_CONFIGURED",
    },
    { status: 503 }
  );
}

/**
 * Durable PostgreSQL-backed rate limiter (safe across Vercel serverless instances).
 * Fails closed only on excessive requests; fails open with a console warning if DB RPC fails temporarily.
 */
export async function enforceRateLimit(
  request: NextRequest,
  scope: string,
  maxRequests: number,
  windowSeconds: number,
  subject?: string
): Promise<NextResponse | null> {
  if (!isSupabaseFullyConfigured()) return null;

  try {
    const admin = createServiceRoleClient();
    const ipHash = hashIdentifier(getClientIp(request)).slice(0, 16);
    const subjPart = subject ? `:${hashIdentifier(subject).slice(0, 16)}` : "";
    const bucketKey = `${scope}:${ipHash}${subjPart}`;

    const { data, error } = await admin.rpc("check_rate_limit", {
      p_bucket_key: bucketKey,
      p_max_requests: maxRequests,
      p_window_seconds: windowSeconds,
    });

    if (error) {
      console.warn("Rate limit RPC warning:", error.message);
      return null;
    }

    if (data === false) {
      return NextResponse.json(
        {
          error: "بہت زیادہ درخواستیں موصول ہوئیں۔ براہ کرم تھوڑی دیر بعد دوبارہ کوشش کریں۔",
          code: "RATE_LIMITED",
        },
        { status: 429, headers: { "Retry-After": String(windowSeconds) } }
      );
    }

    return null;
  } catch {
    return null;
  }
}

export async function requireAuthenticatedUser(): Promise<
  | { user: User; errorResponse: null }
  | { user: null; errorResponse: NextResponse }
> {
  if (!isSupabaseFullyConfigured()) {
    return { user: null, errorResponse: configMissingResponse() };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return {
        user: null,
        errorResponse: NextResponse.json(
          { error: "براہ کرم پہلے لاگ ان یا رجسٹر کریں۔", code: "UNAUTHORIZED" },
          { status: 401 }
        ),
      };
    }

    return { user, errorResponse: null };
  } catch {
    return {
      user: null,
      errorResponse: NextResponse.json(
        { error: "تصدیق کا عمل ناکام ہوا۔", code: "AUTH_ERROR" },
        { status: 401 }
      ),
    };
  }
}

export async function requireActiveAdmin(): Promise<
  | { user: User; role: "admin" | "super_admin"; errorResponse: null }
  | { user: null; role: null; errorResponse: NextResponse }
> {
  const auth = await requireAuthenticatedUser();
  if (auth.errorResponse) {
    return { user: null, role: null, errorResponse: auth.errorResponse };
  }

  const adminClient = createServiceRoleClient();
  const { data, error } = await adminClient
    .from("administrators")
    .select("user_id, role, is_active")
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (error || !data || !data.is_active) {
    return {
      user: null,
      role: null,
      errorResponse: NextResponse.json(
        { error: "یہ سہولت صرف منتظم (Admin) کے لیے مخصوص ہے۔", code: "FORBIDDEN" },
        { status: 403 }
      ),
    };
  }

  return {
    user: auth.user,
    role: data.role as "admin" | "super_admin",
    errorResponse: null,
  };
}

export function extractSafeErrorMessage(err: unknown, fallback = "سرور میں عارضی خرابی پیدا ہو گئی۔"): string {
  if (err && typeof err === "object" && "message" in err && typeof err.message === "string") {
    return err.message;
  }
  return fallback;
}
