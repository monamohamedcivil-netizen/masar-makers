import Link from "next/link";

import AdminPageHeader from "@/components/admin/layout/AdminPageHeader";
import CustomEmailComposer from "@/components/admin/announcements/CustomEmailComposer";
import HiresManager from "@/components/admin/emails/HiresManager";
import LicensesTable from "@/components/admin/emails/LicensesTable";
import { getHires } from "@/lib/admin/emails/hires";
import { getLicenseRows } from "@/lib/admin/emails/licenses";
import { listRecentEmailCampaigns } from "@/lib/admin/custom-email";

export const dynamic = "force-dynamic";

/*
 * تبويب «الإيميلات»: كل نوع إيميل له تاب، وعنوان إرسال، وتصميم خاص.
 *   التوظيف ← careers@   ·   رخص CSD ← licenses@   ·   الهدايا والمكافآت ← rewards@   ·   الإعلانات ← news@
 */

const TABS = [
  { key: "licenses", label: "رخص CSD", from: "licenses@masarmakers.com" },
  { key: "careers", label: "التوظيف", from: "careers@masarmakers.com" },
  { key: "annexes", label: "ملحق عقود الكورسات", from: "careers@masarmakers.com" },
  { key: "rewards", label: "الهدايا والمكافآت", from: "rewards@masarmakers.com" },
  { key: "announcements", label: "الإعلانات", from: "news@masarmakers.com" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function EmailsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: rawTab } = await searchParams;
  const tab: TabKey = TABS.some((t) => t.key === rawTab) ? (rawTab as TabKey) : "licenses";

  return (
    <>
      <AdminPageHeader
        title="الإيميلات"
        description="كل نوع إيميل بيتبعت من عنوان خاص وبتصميم خاص، والرد على أي إيميل بيوصل لإيميلك."
      />

      <nav className="mb-5 flex flex-wrap gap-2" aria-label="تبويبات الإيميلات">
        {TABS.map((item) => (
          <Link
            key={item.key}
            href={`/admin/emails?tab=${item.key}`}
            className={`rounded-xl px-4 py-2 text-sm font-black transition ${
              tab === item.key
                ? "bg-[#07152E] text-white"
                : "bg-white text-[#07152E] ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {item.label}
            <span className={`ms-2 text-[10px] font-bold ${tab === item.key ? "text-[#F7B548]" : "text-slate-400"}`} dir="ltr">
              {item.from}
            </span>
          </Link>
        ))}
      </nav>

      {tab === "licenses" ? <LicensesTab /> : null}
      {tab === "careers" ? <CareersTab kind="hire" /> : null}
      {tab === "annexes" ? <CareersTab kind="annex" /> : null}
      {tab === "rewards" ? <BroadcastTab kind="reward" /> : null}
      {tab === "announcements" ? <BroadcastTab kind="announcement" /> : null}
    </>
  );
}

async function LicensesTab() {
  const { rows, missing } = await getLicenseRows();
  return <LicensesTable rows={rows} missing={missing} />;
}

async function CareersTab({ kind }: { kind: "hire" | "annex" }) {
  const { rows, missing } = await getHires(kind);
  return <HiresManager key={kind} rows={rows} missing={missing} kind={kind} />;
}

async function BroadcastTab({ kind }: { kind: "reward" | "announcement" }) {
  const campaigns = await listRecentEmailCampaigns(kind);
  return <CustomEmailComposer recentCampaigns={campaigns} kind={kind} />;
}
