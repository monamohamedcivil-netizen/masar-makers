import Link from "next/link";
import { Suspense } from "react";
import {
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileImage,
  GraduationCap,
  Headphones,
  ShieldAlert,
  Star,
  UserRoundX,
  Users,
} from "lucide-react";

import AdminPageHeader from "@/components/admin/layout/AdminPageHeader";
import PushToggle from "@/components/admin/whatsapp/PushToggle";
import LateNoticeControl from "@/components/admin/finance/LateNoticeControl";
import { getLateNoticeStates } from "@/lib/finance/late-notices";
import { lateFineExplanation } from "@/lib/finance/late-notices-shared";
import {
  getInternalAccountUserIds,
  getInternalPaymentMatcher,
} from "@/lib/admin/internal-accounts";
import { getSubscribedPeopleCount, percentOf } from "@/lib/finance/subscribed-people";
import { getAdminAttentionCounts, getAdminDashboardStats } from "@/lib/queries/admin-dashboard";
import { createAdminClient } from "@/lib/supabase/server";
import { MASAR_LEVELS } from "@/lib/levels/levels-shared";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  // كل الاستعلامات المستقلة مع بعض بدل ورا بعض (سرعة لوحة التحكم، منى 25/12/2026).
  // طلبات خدمة العملاء من شات المنصة (تحويل لواتساب بسبب «خدمة العملاء» أو «عملة أخرى») آخر 7 أيام.
  const supportSince = new Date(Date.now() - 7 * 86400000).toISOString();
  const todayIso = new Date().toISOString().slice(0, 10);
  const admin = createAdminClient();
  const [
    stats,
    subscribedPeople,
    { data: supportSessions },
    internalUserIdList,
    { data: followupRows },
    isInternalPayment,
  ] = await Promise.all([
    getAdminDashboardStats(),
    getSubscribedPeopleCount(),
    admin
      .from("web_chat_sessions")
      .select("id,user_id")
      .in("handoff_reason", ["support", "other_currency"])
      .gte("handed_off_at", supportSince),
    getInternalAccountUserIds(),
    // متابعات الدفعات المعلّقة (من جدول المدفوعات).
    admin
      .from("finance_payments")
      .select("id,student_name,course_code,followup_date,followup_reason,user_id,email")
      .eq("followup_done", false)
      .not("followup_date", "is", null)
      .order("followup_date", { ascending: true })
      .limit(200),
    getInternalPaymentMatcher(),
  ]);
  const internalUserIds = new Set(internalUserIdList);
  const followups = ((followupRows ?? []) as Array<{
    user_id: string | null;
    email: string | null;
    id: string;
    student_name: string | null;
    course_code: string | null;
    followup_date: string;
    followup_reason: string | null;
  }>).filter((f) => !isInternalPayment(f)); // فريق العمل لا يظهر في المتابعات
  const dueFollowups = followups.filter((f) => f.followup_date <= todayIso);
  // زر تفعيل إشعارات التأخير لكل متابعة مستحقة (غير مفعّل افتراضيًا).
  const lateNotices = await getLateNoticeStates(dueFollowups.map((f) => f.id));
  const followupPeople = new Set(
    followups.map((f) => (f.student_name ?? f.id).trim()),
  ).size;

  const chatSupportRequests = (supportSessions ?? []).filter(
    (session) => !session.user_id || !internalUserIds.has(String(session.user_id)),
  ).length;

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="لوحة التحكم"
        description="نظرة مباشرة على الطلاب والاشتراكات والمهام التي تحتاج مراجعتك."
        actions={
          <div className="flex flex-wrap items-center gap-2">
          <PushToggle />
          <Link
            href="/admin/prices"
            className="inline-flex items-center gap-2 rounded-xl bg-[#F7B548] px-4 py-3 text-sm font-black text-[#07152E] transition hover:bg-[#07152E] hover:text-white"
          >
            جدول الأسعار
          </Link>
          <Link
            href="/admin/students/enrollment-requests"
            className="inline-flex items-center gap-2 rounded-xl bg-[#07152E] px-4 py-3 text-sm font-black text-white transition hover:bg-[#F7B548] hover:text-[#07152E]"
          >
            مراجعة الطلبات
            <ClipboardList className="h-4 w-4" />
          </Link>
          </div>
        }
      />

      {dueFollowups.length > 0 && (
        <section className="rounded-3xl border border-red-200 bg-red-50 p-5 shadow-sm">
          <h2 className="text-base font-black text-red-800">
            🔔 حان موعد متابعة {dueFollowups.length} من الدفعات
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-red-900">
            {dueFollowups.map((f) => (
              <li
                key={f.id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-white/70 px-4 py-2"
              >
                <span>
                  <span className="font-black">{f.student_name ?? "طالب"}</span>
                  {f.course_code ? ` (${f.course_code})` : ""} — موعد المتابعة{" "}
                  {f.followup_date}
                  {f.followup_reason ? ` — الملاحظة: ${f.followup_reason}` : ""}
                  {(() => {
                    // المبلغ المستحق بعد الغرامات (منى 25/12/2026).
                    const st = lateNotices[f.id];
                    const n = st?.notice;
                    const due = n ? Number(n.current_due ?? n.due_amount) : st?.defaults.dueAmount ?? null;
                    if (due == null || !(due > 0)) return null;
                    const currency = n?.currency ?? st?.defaults.currency ?? "EGP";
                    const fineNote = lateFineExplanation(n);
                    return (
                      <span className="mt-1 block font-black text-red-800">
                        المستحق: {due.toLocaleString("en-US")} {currency}
                        {fineNote ? <span className="mr-1 text-xs font-bold text-red-600">({fineNote})</span> : null}
                      </span>
                    );
                  })()}
                </span>
                <LateNoticeControl paymentId={f.id} state={lateNotices[f.id]} compact />
              </li>
            ))}
          </ul>
          <Link
            href="/admin/reports"
            className="mt-3 inline-block text-sm font-black text-red-800 underline"
          >
            فتح جدول المتابعة
          </Link>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="إجمالي الطلاب"
          value={stats.students}
          icon={Users}
          tone="navy"
          extra={
            <p className="mt-3 border-t border-white/15 pt-3 text-xs font-bold leading-5 text-white/80">
              المشتركون فعلًا في كورسات:{" "}
              <span className="text-base font-black text-[#F7B548]">{subscribedPeople}</span> شخص
              <span className="mr-2 rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-black text-white">
                {percentOf(subscribedPeople, stats.students)} من المسجلين
              </span>
            </p>
          }
        />

        <StatCard
          title="الكورسات"
          value={stats.courses}
          icon={BookOpen}
          tone="gold"
        />

        <StatCard
          title="الاشتراكات النشطة (المدفوعة)"
          value={stats.activeEnrollments}
          icon={GraduationCap}
          tone="blue"
        />

        <StatCard
          title="طلبات قيد المراجعة"
          value={stats.pendingRequests}
          icon={ClipboardList}
          tone="amber"
        />
      </section>

      {/* عدد الطلاب في كل مستوى احتراف (منى 31/12/2026). */}
      <Suspense fallback={null}>
        <LevelsOverview />
      </Suspense>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6">
          <h2 className="text-lg font-black text-[#07152E]">
            يحتاج انتباهك
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            الأرقام هنا مأخوذة من نفس مصادر شاشات الإدارة المتخصصة.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
          <AttentionCard
            href="/admin/reports"
            title="متابعة دفعات"
            value={followupPeople}
            subtitle={`أشخاص يجب متابعتهم${dueFollowups.length ? ` (${dueFollowups.length} مستحقة الآن)` : ""}`}
            icon={Bell}
            tone="red"
          />

          <AttentionCard
            href="/admin/web-chat"
            title="خدمة العملاء"
            value={chatSupportRequests}
            subtitle="طلبات من شات المنصة آخر 7 أيام"
            icon={Headphones}
            tone="red"
          />

          <AttentionCard
            href="/admin/students/enrollment-requests"
            title="طلبات اشتراك"
            value={stats.pendingRequests}
            subtitle="قيد المراجعة"
            icon={ClipboardList}
            tone="amber"
          />

          {/* أرقام تقيلة في الحساب: بتظهر بعد باقي الصفحة علشان اللوحة تفتح أسرع. */}
          <Suspense
            fallback={
              <>
                <AttentionCardSkeleton title="شهادات" />
                <AttentionCardSkeleton title="مشاريع" />
                <AttentionCardSkeleton title="استبيانات" />
              </>
            }
          >
            <HeavyAttentionCards />
          </Suspense>
        </div>
      </section>

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-[#07152E]">
              حالة الاشتراكات
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              ملخص مباشر من جدول الاشتراكات الحالي.
            </p>
          </div>

          <Link
            href="/admin/students/enrollment-requests"
            className="text-sm font-black text-[#B87908] hover:underline"
          >
            عرض الكل
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatusCard
            label="قيد المراجعة"
            value={stats.pendingRequests}
            icon={ShieldAlert}
            className="border-amber-200 bg-amber-50 text-amber-700"
          />

          <StatusCard
            label="نشطة / مقبولة"
            value={stats.approvedRequests}
            icon={CheckCircle2}
            className="border-emerald-200 bg-emerald-50 text-emerald-700"
          />

          <StatusCard
            label="مرفوضة"
            value={stats.rejectedRequests}
            icon={UserRoundX}
            className="border-red-200 bg-red-50 text-red-700"
          />

          <StatusCard
            label="موقوفة"
            value={stats.suspendedRequests}
            icon={ShieldAlert}
            className="border-slate-200 bg-slate-50 text-slate-700"
          />
        </div>
      </section>
    </div>
  );
}

interface StatCardProps {
  title: string;
  value: number;
  icon: React.ComponentType<{
    className?: string;
  }>;
  tone:
    | "navy"
    | "gold"
    | "blue"
    | "amber";
}

function StatCard({
  title,
  value,
  icon: Icon,
  tone,
  extra,
}: StatCardProps & { extra?: React.ReactNode }) {
  const tones = {
    navy: "bg-[#07152E] text-white",
    gold: "bg-[#F7B548] text-[#07152E]",
    blue: "border border-blue-100 bg-blue-50 text-blue-700",
    amber:
      "border border-amber-100 bg-amber-50 text-amber-700",
  };

  return (
    <article
      className={`rounded-3xl p-6 shadow-sm ${tones[tone]}`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold opacity-75">
            {title}
          </p>

          <p className="mt-4 text-4xl font-black">
            {value}
          </p>
        </div>

        <div className="rounded-2xl bg-white/20 p-3">
          <Icon className="h-6 w-6" />
        </div>
      </div>
      {extra}
    </article>
  );
}

function AttentionCard({
  href,
  title,
  value,
  subtitle,
  icon: Icon,
  tone,
}: {
  href: string;
  title: string;
  value: number;
  subtitle: string;
  icon: React.ComponentType<{
    className?: string;
  }>;
  tone:
    | "amber"
    | "blue"
    | "emerald"
    | "gold"
    | "red";
}) {
  const tones = {
    amber:
      "border-amber-200 bg-amber-50 text-amber-700",
    blue:
      "border-blue-200 bg-blue-50 text-blue-700",
    emerald:
      "border-emerald-200 bg-emerald-50 text-emerald-700",
    gold:
      "border-[#F7B548]/40 bg-[#FFF8E8] text-[#9A6711]",
    red:
      "border-red-200 bg-red-50 text-red-700",
  };

  return (
    <Link
      href={href}
      className={`group rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:shadow-md ${tones[tone]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <Icon className="h-6 w-6" />

        <span className="text-3xl font-black">
          {value}
        </span>
      </div>

      <p className="mt-4 text-sm font-black">
        {title}
      </p>

      <p className="mt-1 text-xs font-bold opacity-70">
        {subtitle}
      </p>
    </Link>
  );
}

function StatusCard({
  label,
  value,
  icon: Icon,
  className,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{
    className?: string;
  }>;
  className: string;
}) {
  return (
    <div
      className={`rounded-2xl border p-4 ${className}`}
    >
      <div className="flex items-center justify-between">
        <Icon className="h-5 w-5" />
        <span className="text-2xl font-black">
          {value}
        </span>
      </div>

      <p className="mt-3 text-sm font-bold">
        {label}
      </p>
    </div>
  );
}
async function HeavyAttentionCards() {
  const counts = await getAdminAttentionCounts().catch(() => ({
    pendingCertificates: 0,
    pendingProjects: 0,
    surveysReceived: 0,
  }));
  return (
    <>
      <AttentionCard
        href="/admin/students/certificates"
        title="شهادات"
        value={counts.pendingCertificates}
        subtitle="مستحقة للإصدار"
        icon={Award}
        tone="blue"
      />

      <AttentionCard
        href="/admin/students/projects"
        title="مشاريع"
        value={counts.pendingProjects}
        subtitle="بانتظار المراجعة"
        icon={FileImage}
        tone="emerald"
      />

      <AttentionCard
        href="/admin/students/surveys"
        title="استبيانات"
        value={counts.surveysReceived}
        subtitle="إجمالي التقييمات المستلمة"
        icon={Star}
        tone="gold"
      />
    </>
  );
}

function AttentionCardSkeleton({ title }: { title: string }) {
  return (
    <div className="animate-pulse rounded-3xl border border-slate-200 bg-slate-50 p-5">
      <p className="text-sm font-black text-slate-400">{title}</p>
      <div className="mt-3 h-8 w-12 rounded-lg bg-slate-200" />
      <div className="mt-2 h-3 w-24 rounded bg-slate-200" />
    </div>
  );
}

/*
 * عدد الطلاب في كل مستوى احتراف، وتحته النقاط المطلوبة للمستوى.
 * المستوى متسجل في حساب كل طالب (profiles.masar_level)، فالإحصائية استعلام واحد خفيف.
 * لو طلاب كتير وصلوا لأعلى مستوى ولسه فيه كورسات، نزود مستويات جديدة في lib/levels/levels-shared.ts.
 */
async function LevelsOverview() {
  const { data } = await createAdminClient()
    .from("profiles")
    .select("masar_level,role,is_internal");
  const rows = ((data ?? []) as Array<{ masar_level: string | null; role: string | null; is_internal: boolean | null }>).filter(
    (row) => row.is_internal !== true && !["admin", "super_admin"].includes(String(row.role ?? "")),
  );
  const counts = new Map<string, number>();
  let unknown = 0;
  for (const row of rows) {
    if (!row.masar_level) unknown += 1;
    else counts.set(row.masar_level, (counts.get(row.masar_level) ?? 0) + 1);
  }

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="mb-5 text-lg font-black text-[#07152E]">الطلاب حسب مستوى الاحتراف</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {MASAR_LEVELS.map((level) => (
          <article key={level.name} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={level.emailBadge} alt="" className="h-14 w-14 shrink-0 object-contain" loading="lazy" />
            <div>
              <p className="text-sm font-black text-[#07152E]">{level.name}</p>
              <p className="mt-1 text-3xl font-black text-[#07152E]">{counts.get(level.name) ?? 0}</p>
              <p className="mt-1 text-[11px] font-bold text-slate-500">
                {Number.isFinite(level.max) ? `من ${level.min} إلى ${level.max} نقطة` : `${level.min} نقطة فأكثر`}
              </p>
            </div>
          </article>
        ))}
      </div>
      {unknown > 0 ? (
        <p className="mt-3 text-xs font-bold text-slate-400">
          {unknown} طالب لم يُحسب مستواه بعد (يتحدّث تلقائيًا عند فتح صفحتهم أو جدول الطلاب).
        </p>
      ) : null}
    </section>
  );
}
