"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth/require-admin";
import { sendHireEmail } from "@/lib/email/send-hire-email";
import { EMAIL_PATTERN, firstEmail } from "@/lib/email/senders";
import { createAdminClient } from "@/lib/supabase/server";
import type { HireKind, HireRow } from "@/lib/admin/emails/hire-shared";

/*
 * تاب «التوظيف»: بيانات الموظف/المدرب الجديد + عقد PDF (مساحة خاصة email-attachments)
 * وإيميل الانضمام من careers@ — منى و Present Trade دايمًا في النسخة.
 */

const BUCKET = "email-attachments";
const MAX_PDF = 20 * 1024 * 1024;
const MISSING = "شغّلي ملف 20261221_emails_center.sql في Supabase أولًا.";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

type Result = { success: boolean; message: string; id?: string };

function fail(error: unknown): Result {
  const message = error instanceof Error ? error.message : "حدث خطأ غير متوقع";
  if (message === "FORBIDDEN" || message === "UNAUTHENTICATED") return { success: false, message: "ليس لديك صلاحية." };
  if (/column .*kind/i.test(message)) return { success: false, message: "شغّلي ملف 20261221_contract_annexes.sql في Supabase أولًا." };
  return { success: false, message: /staff_hires|Bucket not found/i.test(message) ? MISSING : message };
}

const clean = (value: FormDataEntryValue | null, max = 200) => String(value ?? "").trim().slice(0, max);

function toRow(r: Record<string, unknown>): HireRow {
  return {
    id: String(r.id),
    kind: r.kind === "annex" ? "annex" : "hire",
    fullNameAr: String(r.full_name_ar ?? ""),
    fullNameEn: String(r.full_name_en ?? ""),
    email: String(r.email ?? ""),
    phone: String(r.phone ?? ""),
    nationality: String(r.nationality ?? ""),
    country: String(r.country ?? ""),
    jobTitle: String(r.job_title ?? ""),
    specialty: String(r.specialty ?? ""),
    contractStart: String(r.contract_start ?? ""),
    contractEnd: String(r.contract_end ?? ""),
    contractFilename: String(r.contract_filename ?? ""),
    hasContract: Boolean(r.contract_path),
    status: (["draft", "sent", "signed"].includes(String(r.status)) ? r.status : "draft") as HireRow["status"],
    emailSentAt: r.email_sent_at ? String(r.email_sent_at) : "",
    notes: String(r.notes ?? ""),
  };
}

export async function getHires(kind: HireKind = "hire"): Promise<{ rows: HireRow[]; missing: boolean }> {
  await requireAdmin();
  const { data, error } = await createAdminClient().from("staff_hires").select("*").order("created_at", { ascending: false });
  if (error) return { rows: [], missing: true };
  const rows = ((data ?? []) as Array<Record<string, unknown>>).map(toRow).filter((r) => r.kind === kind);
  return { rows, missing: false };
}

/** حفظ (إضافة أو تعديل) + رفع العقد لو اتختار ملف. */
export async function saveHire(formData: FormData): Promise<Result> {
  try {
    await requireAdmin();
    const id = clean(formData.get("id"), 40);
    const email = firstEmail(formData.get("email"));
    const fullNameAr = clean(formData.get("fullNameAr"));
    const jobTitle = clean(formData.get("jobTitle"));
    if (!fullNameAr) throw new Error("اكتبي الاسم.");
    if (!EMAIL_PATTERN.test(email)) throw new Error("اكتبي إيميل صحيح.");
    if (!jobTitle) {
      throw new Error(clean(formData.get("kind"), 10) === "annex" ? "اكتبي اسم الكورس." : "اكتبي المسمى الوظيفي.");
    }

    const contractStart = clean(formData.get("contractStart"), 10);
    const contractEnd = clean(formData.get("contractEnd"), 10);
    if ((contractStart && !DATE_RE.test(contractStart)) || (contractEnd && !DATE_RE.test(contractEnd))) {
      throw new Error("تاريخ العقد غير صحيح.");
    }
    const status = clean(formData.get("status"), 10);

    const row: Record<string, unknown> = {
      full_name_ar: fullNameAr,
      full_name_en: clean(formData.get("fullNameEn")) || null,
      email,
      phone: clean(formData.get("phone"), 40) || null,
      nationality: clean(formData.get("nationality"), 80) || null,
      country: clean(formData.get("country"), 80) || null,
      job_title: jobTitle,
      specialty: clean(formData.get("specialty"), 300) || null,
      contract_start: contractStart || null,
      contract_end: contractEnd || null,
      notes: clean(formData.get("notes"), 2000) || null,
      updated_at: new Date().toISOString(),
      ...(["draft", "sent", "signed"].includes(status) ? { status } : {}),
    };
    // نوع الصف بيتحدد عند الإضافة بس (توظيف أو ملحق عقد كورس).
    if (!id) row.kind = clean(formData.get("kind"), 10) === "annex" ? "annex" : "hire";

    const db = createAdminClient();
    const file = formData.get("contract");
    if (file instanceof File && file.size > 0) {
      if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) throw new Error("العقد لازم يكون PDF.");
      if (file.size > MAX_PDF) throw new Error("ملف العقد أكبر من 20 ميجا.");
      const path = `contracts/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`;
      const { error: upErr } = await db.storage.from(BUCKET).upload(path, file, { contentType: "application/pdf", upsert: false });
      if (upErr) throw new Error(upErr.message);
      row.contract_path = path;
      row.contract_filename = file.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 120) || "contract.pdf";
    }

    let savedId = id;
    if (id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("بيانات غير صحيحة.");
      const { error } = await db.from("staff_hires").update(row).eq("id", id);
      if (error) throw new Error(error.message);
    } else {
      const { data, error } = await db.from("staff_hires").insert(row).select("id").single();
      if (error) throw new Error(error.message);
      savedId = String(data.id);
    }

    revalidatePath("/admin/emails");
    return { success: true, message: "اتحفظ.", id: savedId };
  } catch (error) {
    return fail(error);
  }
}

export async function setHireStatus(id: string, status: "draft" | "sent" | "signed"): Promise<Result> {
  try {
    await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["draft", "sent", "signed"].includes(status)) throw new Error("بيانات غير صحيحة.");
    const { error } = await createAdminClient()
      .from("staff_hires")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) throw new Error(error.message);
    revalidatePath("/admin/emails");
    return { success: true, message: "اتحفظ." };
  } catch (error) {
    return fail(error);
  }
}

export async function sendHire(id: string, options: { test?: boolean } = {}): Promise<Result> {
  try {
    const { user } = await requireAdmin();
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("بيانات غير صحيحة.");
    const db = createAdminClient();
    const { data, error } = await db.from("staff_hires").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) throw new Error("الصف مش موجود.");
    const hire = toRow(data as Record<string, unknown>);

    let contract: { filename: string; content: Buffer } | null = null;
    if (data.contract_path) {
      const { data: blob, error: dlErr } = await db.storage.from(BUCKET).download(String(data.contract_path));
      if (dlErr || !blob) throw new Error("تعذر قراءة ملف العقد.");
      contract = { filename: hire.contractFilename || "contract.pdf", content: Buffer.from(await blob.arrayBuffer()) };
    }

    const testTo = firstEmail(user.email);
    if (options.test && !EMAIL_PATTERN.test(testTo)) throw new Error("تعذر معرفة إيميلك.");

    const result = await sendHireEmail({
      kind: hire.kind,
      nameAr: hire.fullNameAr,
      nameEn: hire.fullNameEn || null,
      email: hire.email,
      jobTitle: hire.jobTitle,
      specialty: hire.specialty || null,
      contractStart: hire.contractStart || null,
      contractEnd: hire.contractEnd || null,
      contract,
      test: options.test,
      testTo,
    });
    const sendError = (result as { error?: { message?: string } | null }).error;
    if (sendError) throw new Error(sendError.message || "تعذر إرسال الإيميل.");

    if (options.test) return { success: true, message: `اتبعتت التجربة على ${testTo}.` };

    await db
      .from("staff_hires")
      .update({
        email_sent_at: new Date().toISOString(),
        status: hire.status === "signed" ? "signed" : "sent",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    revalidatePath("/admin/emails");
    return { success: true, message: `اتبعت الإيميل لـ ${hire.email} (ونسخة لك ولـ Present Trade).` };
  } catch (error) {
    return fail(error);
  }
}

/** رابط مؤقت (10 دقايق) لفتح ملف العقد من لوحة الإدارة. */
export async function getContractUrl(id: string): Promise<Result & { url?: string }> {
  try {
    await requireAdmin();
    const db = createAdminClient();
    const { data } = await db.from("staff_hires").select("contract_path").eq("id", id).maybeSingle();
    if (!data?.contract_path) throw new Error("مفيش عقد مرفوع.");
    const { data: signed, error } = await db.storage.from(BUCKET).createSignedUrl(String(data.contract_path), 600);
    if (error || !signed) throw new Error(error?.message || "تعذر فتح الملف.");
    return { success: true, message: "", url: signed.signedUrl };
  } catch (error) {
    return fail(error);
  }
}

/** بحث في المسجلين على المنصة (الاسم أو الإيميل) علشان بيانات الموظف تتملا لوحدها. */
export async function searchPlatformUsers(
  query: string,
  options: { instructors?: boolean } = {},
): Promise<
  Array<{ id: string; fullNameAr: string; fullNameEn: string; email: string; phone: string; country: string; role: string }>
> {
  await requireAdmin();
  const term = query.replace(/[%_,()]/g, " ").trim().slice(0, 60);
  // من غير بحث: قايمة المدربين المسجلين (لملحق عقود الكورسات).
  if (term.length < 2 && !options.instructors) return [];
  const base = createAdminClient().from("profiles").select("id,full_name,full_name_en,email,phone,country,role");
  const { data } =
    term.length < 2
      ? await base.eq("role", "instructor").order("full_name").limit(50)
      : await base
          .or(`full_name.ilike.%${term}%,full_name_en.ilike.%${term}%,email.ilike.%${term}%`)
          .order("full_name")
          .limit(10);
  const text = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();
  return ((data ?? []) as Array<Record<string, unknown>>).map((p) => ({
    id: String(p.id),
    fullNameAr: text(p.full_name),
    fullNameEn: text(p.full_name_en),
    email: firstEmail(p.email),
    phone: text(p.phone),
    country: text(p.country),
    role: text(p.role),
  }));
}
