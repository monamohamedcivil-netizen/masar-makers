import Link from "next/link";

/* تبويبات صفحة طلبات الاشتراك: الطلبات العادية + الاشتراكات الأوفلاين (منى 31/12/2026). */
export default function EnrollmentRequestsTabs({ active }: { active: "requests" | "offline" }) {
  const tab = (key: "requests" | "offline", href: string, label: string) => (
    <Link
      href={href}
      className={`rounded-xl px-4 py-2 text-sm font-black transition ${
        active === key ? "bg-[#07152E] text-[#F7B548]" : "border border-slate-200 bg-white text-slate-600 hover:border-[#F7B548]"
      }`}
    >
      {label}
    </Link>
  );
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      {tab("requests", "/admin/students/enrollment-requests", "طلبات الاشتراك")}
      {tab("offline", "/admin/students/enrollment-requests/offline", "الاشتراكات الأوفلاين")}
    </div>
  );
}
