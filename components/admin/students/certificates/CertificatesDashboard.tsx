"use client";

import Link from "next/link";
import {
  Award,
  Download,
  Eye,
  LoaderCircle,
  RefreshCw,
  Search,
  Send,
} from "lucide-react";
import {
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

import {
  issueCourseCertificate,
  reissueCourseCertificate,
} from "@/lib/actions/admin/course-certificates";

import type {
  CertificatesDashboardData,
  CertificatesDashboardRow,
} from "@/lib/actions/admin/certificates-dashboard";
import { updatePayment } from "@/lib/actions/admin/finance";
import { CERTIFICATE_ELIGIBLE_PERCENT } from "@/lib/certificates/threshold";

type TabId = "pending" | "issued";
type ProgressFilter = "all" | "eligible" | "incomplete" | "50-79" | "20-49" | "0-19";
type JourneyFilter = "all" | "integrated" | "one_day";

interface CertificatesDashboardProps {
  initialData: CertificatesDashboardData;
}

const CERTIFICATE_LABELS: Record<string, string> = {
  fundamental: "Fundamentals",
  advanced: "Advanced",
};

const JOURNEY_LABELS: Record<string, string> = {
  fundamental: "الأساسيات",
  advanced: "المتقدم",
  integrated: "المتكامل",
};

function normalize(value: string | null | undefined) {
  return value?.trim().toLocaleLowerCase("ar") ?? "";
}

function isIssued(row: CertificatesDashboardRow) {
  return (
    Boolean(row.certificateId) ||
    normalize(row.certificateStatus) === "issued"
  );
}

function isProgressEligible(
  row: CertificatesDashboardRow,
) {
  return row.progressPercent >= CERTIFICATE_ELIGIBLE_PERCENT;
}

/* ألوان الصف (منى 21/12/2026): الموقوف أحمر، واليوم الواحد أزرق. */
/* اسم الطالب والكورس ثابتين وانتي بتتحركي في الجدول على الموبايل (منى 21/12/2026). */
const STICKY_STUDENT_CLASS =
  "sticky right-0 z-10 w-[140px] min-w-[140px] max-w-[140px] sm:w-[200px] sm:min-w-[200px] sm:max-w-[200px]";
const STICKY_COURSE_CLASS =
  "sticky right-[140px] z-10 w-[120px] min-w-[120px] max-w-[120px] sm:right-[200px] sm:w-[150px] sm:min-w-[150px] sm:max-w-[150px] shadow-[-6px_0_8px_-6px_rgba(7,21,46,0.25)]";

function rowTone(row: CertificatesDashboardRow) {
  if (row.enrollmentStatus === "suspended") return "bg-red-50 group-hover:bg-red-100";
  if (isOneDayRow(row)) return "bg-sky-50 group-hover:bg-sky-100";
  return "bg-white group-hover:bg-slate-50";
}

/** رحلة يوم واحد + مجاني (مش اشتراك متكامل / أساسيات / متقدم). */
function isOneDayRow(row: CertificatesDashboardRow) {
  const t = normalize(row.journeyType as string);
  return (
    row.journeyTitle === "يوم واحد + مجاني" ||
    ["free", "workshop", "one_day", "one-day", "free_session"].includes(t)
  );
}

function matchesProgressRange(row: CertificatesDashboardRow, filter: ProgressFilter) {
  const p = row.progressPercent;
  switch (filter) {
    case "eligible":
      return isProgressEligible(row);
    case "incomplete":
      return !isProgressEligible(row);
    case "50-79":
      return p >= 50 && p < CERTIFICATE_ELIGIBLE_PERCENT;
    case "20-49":
      return p >= 20 && p < 50;
    case "0-19":
      return p < 20;
    default:
      return true;
  }
}

function formatActivity(value: string | null) {
  if (!value) return { text: "—", days: null as number | null };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { text: "—", days: null };
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  const text = new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short", year: "numeric" }).format(date);
  return { text, days };
}

function formatDate(value: string | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("ar-EG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function getJourneyLabel(row: CertificatesDashboardRow) {
  return (
    row.actionTitle?.trim() ||
    row.journeyTitle?.trim() ||
    JOURNEY_LABELS[row.journeyType] ||
    row.journeyType
  );
}

function getCertificateLabel(row: CertificatesDashboardRow) {
  return (
    CERTIFICATE_LABELS[row.certificateType] ||
    row.certificateType
  );
}

export default function CertificatesDashboard({
  initialData,
}: CertificatesDashboardProps) {
  const router = useRouter();

  const [activeTab, setActiveTab] =
    useState<TabId>("pending");

  const [pathFilter, setPathFilter] =
    useState("all");

  const [progressFilter, setProgressFilter] =
    useState<ProgressFilter>("eligible");

  const [journeyFilter, setJourneyFilter] = useState<JourneyFilter>("all");

  const [search, setSearch] = useState("");

  const [
    processingKey,
    setProcessingKey,
  ] = useState<string | null>(null);

  const [
    bulkReport,
    setBulkReport,
  ] = useState<{
    success: number;
    failed: number;
  } | null>(null);

  const [isPending, startTransition] =
    useTransition();

  const visibleRows = useMemo(() => {
    const normalizedSearch = normalize(search);

    return initialData.rows.filter((row) => {
      const matchesTab =
        activeTab === "issued"
          ? isIssued(row)
          : !isIssued(row);

      const matchesPath =
        pathFilter === "all" ||
        (row.pathId ?? "unassigned") === pathFilter;

      const searchValue = normalize(
        [
          row.studentName,
          row.studentEmail,
          row.pathTitle,
          row.courseTitle,
          row.courseCode,
          row.journeyTitle,
          row.actionTitle,
          row.certificateNumber,
        ]
          .filter(Boolean)
          .join(" "),
      );

      const matchesSearch =
        !normalizedSearch ||
        searchValue.includes(normalizedSearch);

      const matchesProgress = matchesProgressRange(row, progressFilter);

      const matchesJourney =
        journeyFilter === "all" ||
        (journeyFilter === "one_day" ? isOneDayRow(row) : !isOneDayRow(row));

      return (
        matchesTab &&
        matchesPath &&
        matchesProgress &&
        matchesJourney &&
        matchesSearch
      );
    });
  }, [
    activeTab,
    initialData.rows,
    pathFilter,
    progressFilter,
    journeyFilter,
    search,
  ]);

  const pendingFilteredRows = useMemo(
    () =>
      visibleRows.filter(
        (row) =>
          !isIssued(row) &&
          !row.issueBlockedReason &&
          isProgressEligible(row),
      ),
    [visibleRows],
  );

  function handleIssue(
    row: CertificatesDashboardRow,
  ) {
    const key =
      `${row.enrollmentId}:${row.certificateType}`;

    setProcessingKey(key);
    setBulkReport(null);

    startTransition(async () => {
      const result =
        await issueCourseCertificate({
          enrollmentId: row.enrollmentId,
          certificateType: row.certificateType,
        });

      setProcessingKey(null);

      window.alert(
        result.success
          ? result.warning
            ? `${result.message}\n${result.warning}`
            : result.message
          : result.message,
      );

      if (result.success) {
        router.refresh();
      }
    });
  }

  function handleReissue(
    row: CertificatesDashboardRow,
  ) {
    const confirmed = window.confirm(
      `هل تريدين إعادة إصدار شهادة ${row.studentName}؟`,
    );

    if (!confirmed) return;

    const key =
      `${row.enrollmentId}:${row.certificateType}`;

    setProcessingKey(key);
    setBulkReport(null);

    startTransition(async () => {
      const result =
        await reissueCourseCertificate({
          enrollmentId: row.enrollmentId,
          certificateType: row.certificateType,
        });

      setProcessingKey(null);

      window.alert(
        result.success
          ? result.warning
            ? `${result.message}\n${result.warning}`
            : result.message
          : result.message,
      );

      if (result.success) {
        router.refresh();
      }
    });
  }

  function handleIssueAll() {
    if (pendingFilteredRows.length === 0) {
      window.alert(
        "لا توجد شهادات مستحقة ضمن الفلتر الحالي.",
      );
      return;
    }

    const confirmed = window.confirm(
      `سيتم إصدار ${pendingFilteredRows.length} شهادة بالتتابع. هل تريدين المتابعة؟`,
    );

    if (!confirmed) return;

    setBulkReport(null);
    setProcessingKey("bulk");

    startTransition(async () => {
      let success = 0;
      let failed = 0;

      for (const row of pendingFilteredRows) {
        const result =
          await issueCourseCertificate({
            enrollmentId: row.enrollmentId,
            certificateType: row.certificateType,
          });

        if (result.success) {
          success += 1;
        } else {
          failed += 1;
          console.error(
            "BULK CERTIFICATE ISSUE FAILED",
            row,
            result.message,
          );
        }
      }

      setProcessingKey(null);
      setBulkReport({
        success,
        failed,
      });

      router.refresh();
    });
  }

  return (
    <section dir="rtl" className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="الشهادات المستحقة"
          value={initialData.statistics.pending}
        />

        <SummaryCard
          label="الشهادات الصادرة"
          value={initialData.statistics.issued}
        />

        <SummaryCard
          label="صادرة هذا الشهر"
          value={initialData.statistics.issuedThisMonth}
        />

        <SummaryCard
          label="كورسات بها شهادات مستحقة"
          value={initialData.statistics.pendingCourses}
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <FilterButton
            active={pathFilter === "all"}
            onClick={() => setPathFilter("all")}
          >
            الكل ({initialData.rows.length})
          </FilterButton>

          {initialData.paths.map((path) => (
            <FilterButton
              key={path.id}
              active={pathFilter === path.id}
              onClick={() =>
                setPathFilter(path.id)
              }
            >
              {path.title} ({path.count})
            </FilterButton>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex overflow-hidden rounded-xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setActiveTab("pending");
                setProgressFilter("eligible");
              }}
              className={`px-5 py-3 text-sm font-black transition ${
                activeTab === "pending"
                  ? "bg-[#07152E] text-white"
                  : "bg-white text-slate-500"
              }`}
            >
              مستحقة للإصدار
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab("issued");
                setProgressFilter("all");
              }}
              className={`px-5 py-3 text-sm font-black transition ${
                activeTab === "issued"
                  ? "bg-[#07152E] text-white"
                  : "bg-white text-slate-500"
              }`}
            >
              الشهادات الصادرة
            </button>
          </div>

          <div className="flex flex-1 flex-wrap justify-end gap-3">
            <label className="flex min-w-[280px] max-w-xl flex-1 items-center rounded-xl border border-slate-200 bg-slate-50 px-4">
              <Search className="h-4 w-4 text-slate-400" />

              <input
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="بحث باسم الطالب أو الكورس أو كود الكورس..."
                className="h-11 w-full bg-transparent px-3 text-sm font-bold text-[#07152E] outline-none"
              />
            </label>

            {activeTab === "pending" ? (
              <button
                type="button"
                onClick={handleIssueAll}
                disabled={
                  isPending ||
                  pendingFilteredRows.length === 0
                }
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#F7B548] px-5 text-sm font-black text-[#07152E] transition hover:bg-[#FFC966] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {processingKey === "bulk" ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}

                إصدار جميع المستحقة
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <span className="ml-1 text-xs font-black text-slate-500">
            نسبة الإنجاز:
          </span>

          <FilterButton
            active={progressFilter === "all"}
            onClick={() => setProgressFilter("all")}
          >
            الكل
          </FilterButton>

          <FilterButton
            active={progressFilter === "eligible"}
            onClick={() => setProgressFilter("eligible")}
          >
            مستحق {CERTIFICATE_ELIGIBLE_PERCENT}%+
          </FilterButton>

          <FilterButton
            active={progressFilter === "50-79"}
            onClick={() => setProgressFilter("50-79")}
          >
            50% – {CERTIFICATE_ELIGIBLE_PERCENT - 1}%
          </FilterButton>

          <FilterButton
            active={progressFilter === "20-49"}
            onClick={() => setProgressFilter("20-49")}
          >
            20% – 49%
          </FilterButton>

          <FilterButton
            active={progressFilter === "0-19"}
            onClick={() => setProgressFilter("0-19")}
          >
            أقل من 20%
          </FilterButton>

          <FilterButton
            active={progressFilter === "incomplete"}
            onClick={() => setProgressFilter("incomplete")}
          >
            كل غير المكتمل
          </FilterButton>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="ml-1 text-xs font-black text-slate-500">
            نوع الرحلة:
          </span>

          <FilterButton
            active={journeyFilter === "all"}
            onClick={() => setJourneyFilter("all")}
          >
            الكل
          </FilterButton>

          <FilterButton
            active={journeyFilter === "integrated"}
            onClick={() => setJourneyFilter("integrated")}
          >
            متكاملة (أساسيات / متقدم)
          </FilterButton>

          <FilterButton
            active={journeyFilter === "one_day"}
            onClick={() => setJourneyFilter("one_day")}
          >
            يوم واحد + مجاني
          </FilterButton>
        </div>

        {bulkReport ? (
          <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-black text-sky-700">
            نجح: {bulkReport.success} — فشل:{" "}
            {bulkReport.failed}
          </div>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {visibleRows.length === 0 ? (
          <div className="flex min-h-72 items-center justify-center p-6 text-center font-bold text-slate-500">
            لا توجد شهادات مطابقة.
          </div>
        ) : activeTab === "pending" ? (
          <PendingTable
            rows={visibleRows}
            processingKey={processingKey}
            onIssue={handleIssue}
          />
        ) : (
          <IssuedTable
            rows={visibleRows}
            processingKey={processingKey}
            onReissue={handleReissue}
          />
        )}
      </div>
    </section>
  );
}

function PendingTable({
  rows,
  processingKey,
  onIssue,
}: {
  rows: CertificatesDashboardRow[];
  processingKey: string | null;
  onIssue: (
    row: CertificatesDashboardRow,
  ) => void;
}) {
  return (
    <TableShell
      headers={[
        "الطالب",
        "الكورس",
        "نوع الاشتراك",
        "نوع الرحلة",
        "نوع الشهادة",
        "حالة الاستحقاق",
        "التقدم",
        "آخر نشاط في الكورس",
        "الإجراءات",
      ]}
    >
      {rows.map((row) => {
        const key =
          `${row.enrollmentId}:${row.certificateType}`;

        return (
          <tr
            key={key}
            className={`group border-t border-slate-100 ${rowTone(row)}`}
          >
            <StudentCell row={row} />

            <CourseCell row={row} />

            <Cell>
              <DeliveryCell row={row} />
            </Cell>

            <Cell>
              {isOneDayRow(row) ? (
                <>
                  <span className="block font-black text-sky-700">يوم واحد + مجاني</span>
                  {row.actionTitle ? (
                    <span className="mt-0.5 block text-[10px] font-bold leading-4 text-slate-500">
                      {row.actionTitle.replace(/^يوم واحد \+ مجاني — /, "")}
                    </span>
                  ) : null}
                </>
              ) : (
                row.journeyTitle?.trim() || getJourneyLabel(row)
              )}
            </Cell>

            <Cell>
              {getCertificateLabel(row)}
            </Cell>

            <Cell>
              {row.enrollmentStatus === "suspended" ? (
                <span className="inline-flex rounded-full border border-red-200 bg-red-100 px-3 py-1 text-xs font-black text-red-700">
                  ⏸ الاشتراك موقوف
                </span>
              ) : row.issueBlockedReason ? (
                <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-black leading-4 text-amber-700">
                  أقل من {CERTIFICATE_ELIGIBLE_PERCENT}% من المحاضرات
                </span>
              ) : isProgressEligible(row) ? (
                <span className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-black text-sky-700">
                  جاهزة للإصدار
                </span>
              ) : (
                <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-black text-amber-700">
                  غير مكتملة
                </span>
              )}
            </Cell>

            <Cell>{row.progressPercent}%</Cell>

            <ActivityCell value={row.lastActivityAt} />

            <Cell>
              <button
                type="button"
                onClick={() => onIssue(row)}
                disabled={
                  processingKey === key ||
                  processingKey === "bulk" ||
                  Boolean(row.issueBlockedReason)
                }
                title={row.issueBlockedReason ?? undefined}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#07152E] px-3 text-xs font-black text-white transition hover:bg-[#F7B548] hover:text-[#07152E] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-[#07152E] disabled:hover:text-white"
              >
                {processingKey === key ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Award className="h-4 w-4" />
                )}

                إصدار
              </button>
              {row.issueBlockedReason ? (
                <span className="mt-1 block max-w-[140px] text-[10px] font-bold leading-4 text-red-600">
                  {row.issueBlockedReason}
                </span>
              ) : null}
            </Cell>
          </tr>
        );
      })}
    </TableShell>
  );
}

function IssuedTable({
  rows,
  processingKey,
  onReissue,
}: {
  rows: CertificatesDashboardRow[];
  processingKey: string | null;
  onReissue: (
    row: CertificatesDashboardRow,
  ) => void;
}) {
  return (
    <TableShell
      headers={[
        "الطالب",
        "الكورس",
        "نوع الاشتراك",
        "نوع الشهادة",
        "التقدم",
        "آخر نشاط في الكورس",
        "تاريخ الإصدار",
        "رقم الشهادة",
        "الإجراءات",
      ]}
    >
      {rows.map((row) => {
        const key =
          `${row.enrollmentId}:${row.certificateType}`;

        return (
          <tr
            key={key}
            className={`group border-t border-slate-100 ${rowTone(row)}`}
          >
            <StudentCell row={row} />

            <CourseCell row={row} />

            <Cell>
              <DeliveryCell row={row} />
            </Cell>

            <Cell>
              {getCertificateLabel(row)}
            </Cell>

            <Cell>{row.progressPercent}%</Cell>

            <ActivityCell value={row.lastActivityAt} />

            <Cell>
              {formatDate(
                row.certificateIssuedAt,
              )}
            </Cell>

            <Cell>
              <span className="font-black text-[#07152E]">
                {row.certificateNumber ?? "—"}
              </span>
            </Cell>

            <Cell>
              <div className="flex items-center justify-center gap-2">
                {row.certificateId ? (
                  <>
                    <Link
                      href={`/certificates/${row.certificateId}`}
                      target="_blank"
                      title="عرض"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-100"
                    >
                      <Eye className="h-4 w-4" />
                    </Link>

                    <Link
  href={`/certificates/${row.certificateId}`}
  title="عرض وتحميل الشهادة"
  target="_blank"
  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 transition hover:bg-emerald-100"
>
  <Download className="h-4 w-4" />
</Link>
                    
                  </>
                ) : null}

                <button
                  type="button"
                  onClick={() =>
                    onReissue(row)
                  }
                  disabled={
                    processingKey === key
                  }
                  title="إعادة إصدار"
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs font-black text-amber-700 transition hover:bg-amber-100 disabled:opacity-50"
                >
                  {processingKey === key ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}

                  إعادة إصدار
                </button>
              </div>
            </Cell>
          </tr>
        );
      })}
    </TableShell>
  );
}

function StudentCell({
  row,
}: {
  row: CertificatesDashboardRow;
}) {
  return (
    <td className={`px-2 py-3 ${STICKY_STUDENT_CLASS} ${rowTone(row)}`}>
      <div className="w-full text-right">
        <Link
          href={`/admin/students/${row.studentId}`}
          className="block break-words text-xs font-black leading-5 text-[#07152E] hover:text-[#C88712] sm:text-sm"
        >
          {row.studentName}
        </Link>

        <p className="mt-1 truncate text-[10px] font-bold text-slate-400" title={row.studentEmail || ""}>
          {row.studentEmail || "—"}
        </p>
        {row.enrollmentStatus === "suspended" ? (
          <span className="mt-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-black text-red-700">
            ⏸ موقوف
          </span>
        ) : null}
      </div>
    </td>
  );
}


function CourseCell({ row }: { row: CertificatesDashboardRow }) {
  return (
    <td className={`px-2 py-3 text-xs font-black text-[#07152E] ${STICKY_COURSE_CLASS} ${rowTone(row)}`}>
      <span className="block leading-5">{row.courseTitle}</span>
      <span className="mt-1 flex flex-wrap items-center justify-center gap-1">
        <CodeBadge value={row.courseCode} />
        <span className="text-[10px] font-bold text-slate-400">{row.pathTitle}</span>
      </span>
      {isOneDayRow(row) ? (
        <span className="mt-1 inline-block rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-black text-sky-700">
          يوم واحد + مجاني
        </span>
      ) : null}
    </td>
  );
}

function ActivityCell({ value }: { value: string | null }) {
  const { text, days } = formatActivity(value);
  const tone =
    days == null
      ? "text-slate-300"
      : days <= 3
        ? "text-emerald-700"
        : days <= 14
          ? "text-amber-700"
          : "text-red-600";
  return (
    <td className="px-2 py-3 text-xs font-bold">
      <span className={tone}>{text}</span>
      {days != null ? (
        <span className="block text-[10px] font-bold text-slate-400">
          {days === 0 ? "النهارده" : days === 1 ? "امبارح" : `من ${days} يوم`}
        </span>
      ) : null}
    </td>
  );
}

function TableShell({
  headers,
  children,
}: {
  headers: string[];
  children: ReactNode;
}) {
  return (
    // الجدول على قد الشاشة: الأعمدة بتلف الكلام بدل ما تخرج برة (منى 21/12/2026).
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] text-center">
        <thead className="bg-slate-50">
          <tr>
            {headers.map((header, i) => (
              <th
                key={header}
                className={`px-2 py-3 text-[11px] font-black leading-4 text-slate-500 ${
                  i === 0
                    ? `${STICKY_STUDENT_CLASS} z-20 bg-slate-50`
                    : i === 1
                      ? `${STICKY_COURSE_CLASS} z-20 bg-slate-50`
                      : ""
                }`}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Cell({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <td className="px-2 py-3 text-xs font-bold leading-5 text-slate-600">
      {children}
    </td>
  );
}

/** نوع الاشتراك قابل للتغيير مباشرة (يُحفظ في دفعة الإدارة المالية الخاصة بالطالب). */
function DeliveryCell({ row }: { row: CertificatesDashboardRow }) {
  const [value, setValue] = useState<string>(row.deliveryType ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!row.deliveryPaymentId) {
    return (
      <span className="text-slate-300" title="لا توجد دفعة لهذا الاشتراك في الإدارة المالية">
        —
      </span>
    );
  }

  const change = async (next: string) => {
    const previous = value;
    setValue(next);
    setSaving(true);
    setError(null);
    const result = await updatePayment(row.deliveryPaymentId as string, {
      delivery_type: next || null,
    });
    setSaving(false);
    if (!result.success) {
      setValue(previous);
      setError("تعذر الحفظ");
    }
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <select
        value={value}
        disabled={saving}
        onChange={(event) => void change(event.target.value)}
        aria-label="نوع الاشتراك"
        className={`h-8 rounded-full border px-3 text-xs font-black outline-none disabled:opacity-50 ${
          value === "interactive"
            ? "border-violet-200 bg-violet-50 text-violet-700"
            : value === "recorded"
              ? "border-slate-200 bg-slate-50 text-slate-600"
              : "border-slate-200 bg-white text-slate-400"
        }`}
      >
        <option value="">—</option>
        <option value="interactive">تفاعلي</option>
        <option value="recorded">مسجل</option>
      </select>
      {error ? <span className="text-[10px] font-bold text-red-600">{error}</span> : null}
    </div>
  );
}

function CodeBadge({
  value,
}: {
  value: string | null;
}) {
  return (
    <span className="inline-flex rounded-lg bg-[#FFF5DD] px-3 py-1 text-xs font-black text-[#C88712]">
      {value || "—"}
    </span>
  );
}

function FilterButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-4 py-2 text-xs font-black transition ${
        active
          ? "bg-[#07152E] text-white"
          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
      }`}
    >
      {children}
    </button>
  );
}

function SummaryCard({
  label,
  value,
}: {
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-bold text-slate-500">
        {label}
      </p>

      <p className="mt-2 text-3xl font-black text-[#07152E]">
        {value}
      </p>
    </div>
  );
}