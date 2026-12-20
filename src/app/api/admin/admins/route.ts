import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { requireActiveAdmin } from "@/lib/security/api";

export const dynamic = "force-dynamic";

const createAdminSchema = z.object({
  email: z.string().trim().toLowerCase().email("درست ای میل درج کریں"),
  password: z.string().min(8, "پاس ورڈ کم از کم 8 حروف کا ہو").optional().or(z.literal("")),
  displayLabel: z.string().trim().max(80).optional(),
  role: z.enum(["admin", "super_admin"]).default("admin"),
});

export async function GET() {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  if (adminAuth.role !== "super_admin") {
    return NextResponse.json(
      { error: "صرف سپر ایڈمن کے لیے مخصوص ہے", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  const admin = createServiceRoleClient();
  const { data: rows, error } = await admin
    .from("administrators")
    .select("user_id, role, is_active, display_label, created_at, updated_at")
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json(
      { error: "ایڈمن فہرست حاصل نہیں ہو سکی" },
      { status: 500 }
    );
  }

  // Enrich with email from auth.users (server-side only via service_role)
  const enriched = await Promise.all(
    (rows ?? []).map(async (row) => {
      const { data: userRes } = await admin.auth.admin.getUserById(row.user_id);
      return {
        user_id: row.user_id,
        email: userRes?.user?.email ?? "—",
        role: row.role,
        is_active: row.is_active,
        display_label: row.display_label,
        created_at: row.created_at,
        is_self: row.user_id === adminAuth.user.id,
      };
    })
  );

  return NextResponse.json({ admins: enriched });
}

export async function POST(request: NextRequest) {
  const adminAuth = await requireActiveAdmin();
  if (adminAuth.errorResponse) return adminAuth.errorResponse;

  if (adminAuth.role !== "super_admin") {
    return NextResponse.json(
      { error: "صرف سپر ایڈمن نیا ایڈمن شامل کر سکتا ہے", code: "FORBIDDEN" },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "غلط فارمیٹ" }, { status: 400 });
  }

  const parsed = createAdminSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "معلومات درست نہیں ہیں" },
      { status: 400 }
    );
  }

  const { email, password, displayLabel, role } = parsed.data;
  const admin = createServiceRoleClient();

  try {
    // Check if an auth user already exists with this email
    let targetUserId: string | null = null;
    const { data: listedUsers } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    const existingUser = listedUsers?.users?.find(
      (u) => u.email?.toLowerCase() === email
    );

    if (existingUser) {
      targetUserId = existingUser.id;
    } else {
      if (!password || password.length < 8) {
        return NextResponse.json(
          { error: "نئے ایڈمن کے لیے کم از کم 8 حروف کا پاس ورڈ درج کریں" },
          { status: 400 }
        );
      }

      const { data: created, error: createError } =
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        });

      if (createError || !created.user) {
        return NextResponse.json(
          { error: createError?.message || "یوزر نہیں بن سکا" },
          { status: 400 }
        );
      }

      targetUserId = created.user.id;
    }

    const { error: upsertError } = await admin
      .from("administrators")
      .upsert(
        {
          user_id: targetUserId,
          role,
          is_active: true,
          display_label: displayLabel || null,
        },
        { onConflict: "user_id" }
      );

    if (upsertError) {
      return NextResponse.json(
        { error: "ایڈمن شامل نہیں ہو سکا" },
        { status: 500 }
      );
    }

    await admin.from("audit_logs").insert({
      actor_id: adminAuth.user.id,
      actor_role: "admin",
      action: "admin.added",
      entity_type: "administrator",
      entity_id: targetUserId,
      metadata: {
        email,
        role,
        existing_auth_user: Boolean(existingUser),
      },
    });

    return NextResponse.json(
      {
        added: true,
        admin: {
          user_id: targetUserId,
          email,
          role,
          is_active: true,
          display_label: displayLabel || null,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "سرور میں خرابی پیدا ہوئی" },
      { status: 500 }
    );
  }
}
