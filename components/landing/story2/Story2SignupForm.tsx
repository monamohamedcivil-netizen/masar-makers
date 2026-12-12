"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

import { countrySelectValue, jobSelectValue, typedCountry, typedJob } from "@/lib/countries";
import { createClient } from "@/lib/supabase/client";

/*
 * فورم إنشاء حساب كامل داخل صفحة هبوط القصة 2 (/lp/story2).
 * نفس خانات وتحققات صفحة /register بالظبط، ونفس supabase.auth.signUp،
 * ومعاه مصدر الإعلان (utm) في بيانات التسجيل.
 */

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

function readUtm() {
  if (typeof window === "undefined") return {};
  const q = new URLSearchParams(window.location.search);
  const out: Record<string, string> = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content"]) {
    const v = q.get(k);
    if (v) out[k] = v.slice(0, 80);
  }
  return out;
}

/* شروط كلمة المرور (نفس سياسة Supabase: حرف صغير + حرف كبير + رقم) */
const PASSWORD_RULES: Array<{ label: string; test: (p: string) => boolean }> = [
  { label: "8 أحرف على الأقل", test: (p) => p.length >= 8 },
  { label: "حرف إنجليزي صغير (a-z)", test: (p) => /[a-z]/.test(p) },
  { label: "حرف إنجليزي كبير (A-Z)", test: (p) => /[A-Z]/.test(p) },
  { label: "رقم واحد على الأقل (0-9)", test: (p) => /[0-9]/.test(p) },
];

/* تعريب رسائل خطأ التسجيل اللي بترجع بالإنجليزي */
function arabicSignUpError(raw: string) {
  const m = raw.toLowerCase();
  if (m.includes("already registered") || m.includes("already been registered") || m.includes("user already exists"))
    return "هذا البريد الإلكتروني مسجل بالفعل. يمكنك تسجيل الدخول، وإذا نسيت كلمة المرور استخدم «نسيت كلمة المرور».";
  if (m.includes("password should contain") || m.includes("weak") || m.includes("password should be"))
    return "كلمة المرور ضعيفة: لازم تكون 8 أحرف على الأقل، وفيها حرف إنجليزي صغير وحرف إنجليزي كبير ورقم.";
  if (m.includes("pwned") || m.includes("leaked") || m.includes("compromised"))
    return "كلمة المرور دي معروفة ومنتشرة وغير آمنة. اختار كلمة مرور مختلفة.";
  if (m.includes("invalid") && m.includes("email"))
    return "البريد الإلكتروني غير صحيح. راجع طريقة كتابته.";
  if (m.includes("rate limit") || m.includes("too many") || m.includes("security purposes"))
    return "محاولات كتير في وقت قصير. استنى دقيقة وحاول مرة تانية.";
  if (m.includes("failed to fetch") || m.includes("network") || m.includes("load failed"))
    return "في مشكلة في الاتصال بالإنترنت. اتأكد من الاتصال وحاول مرة تانية.";
  if (m.includes("signups not allowed") || m.includes("signup is disabled"))
    return "التسجيل متوقف مؤقتًا. تواصل معنا على واتساب.";
  return "تعذر إنشاء الحساب. راجع البيانات وحاول مرة تانية، ولو المشكلة استمرت تواصل معنا على واتساب.";
}

export default function Story2SignupForm() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [fullName, setFullName] = useState("");
  const [fullNameEn, setFullNameEn] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [utm, setUtm] = useState<Record<string, string>>({});

  useEffect(() => {
    setUtm(readUtm());
  }, []);

  const fail = (message: string) => {
    setError(message);
    setLoading(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    const name = fullName.trim();
    const nameEn = fullNameEn.trim();
    const mail = email.trim().toLowerCase();
    const tel = phone.trim();
    const ctry = country.trim();

    if (!name) return fail("يرجى إدخال الاسم الكامل.");
    if (!nameEn) return fail("يرجى إدخال الاسم باللغة الإنجليزية كما ترغب أن يظهر في الشهادة.");
    if (!/^[A-Za-z][A-Za-z .'-]*$/.test(nameEn))
      return fail("يرجى كتابة الاسم الإنجليزي باستخدام الحروف الإنجليزية فقط.");
    if (!mail) return fail("يرجى إدخال البريد الإلكتروني.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return fail("البريد الإلكتروني غير صحيح. راجع طريقة كتابته.");
    if (!tel) return fail("يرجى إدخال رقم الهاتف.");
    if (tel.replace(/\D/g, "").length < 8) return fail("رقم الهاتف غير مكتمل. اكتبه مع كود الدولة.");
    if (!ctry) return fail("يرجى اختيار الدولة.");
    if (ctry === "Other") return fail("يرجى كتابة اسم الدولة.");
    if (!jobTitle.trim()) return fail("يرجى اختيار المسمى الوظيفي.");
    if (jobTitle.trim() === "Other") return fail("يرجى كتابة مسماك الوظيفي.");
    if (!experienceLevel) return fail("يرجى اختيار سنوات الخبرة.");
    if (!specialty) return fail("يرجى اختيار التخصص.");
    const missing = PASSWORD_RULES.filter((r) => !r.test(password));
    if (missing.length)
      return fail(`كلمة المرور لازم يكون فيها: ${missing.map((r) => r.label).join("، ")}.`);
    if (password !== confirmPassword) return fail("كلمتا المرور غير متطابقتين.");
    if (!acceptTerms) return fail("يجب الموافقة على الشروط والأحكام قبل إنشاء الحساب.");

    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: mail,
        password,
        options: {
          emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL || window.location.origin}/auth/callback`,
          data: {
            full_name: name,
            full_name_en: nameEn,
            phone: tel,
            country: ctry,
            job_title: jobTitle,
            experience_level: experienceLevel,
            specialty,
            terms_accepted: true,
            terms_version: "2026-08",
            signup_page: "lp/story2",
            ...utm,
          },
        },
      });

      if (signUpError) return fail(arabicSignUpError(signUpError.message));
      if (!data.user) return fail("تعذر إنشاء الحساب. حاول مرة أخرى.");
      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return fail(
          "هذا البريد الإلكتروني مسجل بالفعل على المنصة. سجّل الدخول، وإذا نسيت كلمة المرور استخدم «نسيت كلمة المرور» من صفحة تسجيل الدخول.",
        );
      }

      // Meta Pixel: تسجيل حساب ناجح فعلًا (مش مجرد زيارة).
      try {
        window.fbq?.("track", "CompleteRegistration", { content_name: "story2", status: true });
      } catch {
        /* البيكسل محجوب عند بعض الزوار */
      }

      setSuccess(
        "تم إنشاء الحساب بنجاح. أرسلنا رسالة تأكيد إلى بريدك الإلكتروني. افتح الرسالة واضغط على رابط التأكيد.",
      );
      setFullName("");
      setFullNameEn("");
      setEmail("");
      setPhone("");
      setCountry("");
      setJobTitle("");
      setExperienceLevel("");
      setSpecialty("");
      setPassword("");
      setConfirmPassword("");
      setAcceptTerms(false);
      setLoading(false);
    } catch (caught) {
      fail(arabicSignUpError(caught instanceof Error ? caught.message : ""));
    }
  };

  return (
    <form className="s2-form" onSubmit={handleSubmit} noValidate>
      <div className="s2-grid2">
        <div>
          <label>الاسم الكامل</label>
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="اكتب اسمك الكامل" autoComplete="name" />
        </div>
        <div>
          <label>
            الاسم باللغة الإنجليزية <small>(يظهر في الشهادة)</small>
          </label>
          <input dir="ltr" value={fullNameEn} onChange={(e) => setFullNameEn(e.target.value)} placeholder="Full name in English" />
        </div>
        <div>
          <label>البريد الإلكتروني</label>
          <input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" autoComplete="email" />
        </div>
        <div>
          <label>رقم الهاتف مع كود الدولة</label>
          <input dir="ltr" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+966 5X XXX XXXX" autoComplete="tel" />
        </div>
        <div>
          <label>الدولة</label>
          <select value={countrySelectValue(country)} onChange={(e) => setCountry(e.target.value)}>
            <option value="">اختر الدولة</option>
            <option value="Saudi Arabia">السعودية</option>
            <option value="Egypt">مصر</option>
            <option value="United Arab Emirates">الإمارات</option>
            <option value="Kuwait">الكويت</option>
            <option value="Qatar">قطر</option>
            <option value="Bahrain">البحرين</option>
            <option value="Oman">عُمان</option>
            <option value="Iraq">العراق</option>
            <option value="Libya">ليبيا</option>
            <option value="Sudan">السودان</option>
            <option value="Syria">سوريا</option>
            <option value="Lebanon">لبنان</option>
            <option value="Nigeria">نيجيريا</option>
            <option value="Other">دولة أخرى</option>
          </select>
          {countrySelectValue(country) === "Other" ? (
            <input
              className="s2-mt"
              value={typedCountry(country)}
              onChange={(e) => setCountry(e.target.value || "Other")}
              placeholder="اكتب اسم دولتك"
              maxLength={60}
            />
          ) : null}
        </div>
        <div>
          <label>المسمى الوظيفي</label>
          <select value={jobSelectValue(jobTitle)} onChange={(e) => setJobTitle(e.target.value)}>
            <option value="">اختر المسمى الوظيفي</option>
            <option value="Student">طالب</option>
            <option value="Engineer">مهندس</option>
            <option value="Consultant">استشاري</option>
            <option value="Project Manager">مدير مشروع</option>
            <option value="Trainer">مدرب</option>
            <option value="Other">أخرى</option>
          </select>
          {jobSelectValue(jobTitle) === "Other" ? (
            <input
              className="s2-mt"
              value={typedJob(jobTitle)}
              onChange={(e) => setJobTitle(e.target.value || "Other")}
              placeholder="اكتب مسماك الوظيفي"
              maxLength={60}
            />
          ) : null}
        </div>
        <div>
          <label>سنوات الخبرة</label>
          <select value={experienceLevel} onChange={(e) => setExperienceLevel(e.target.value)}>
            <option value="">اختر سنوات الخبرة</option>
            <option value="0-2">أقل من سنتين</option>
            <option value="2-5">من سنتين إلى 5 سنوات</option>
            <option value="5-10">من 5 إلى 10 سنوات</option>
            <option value="10+">أكثر من 10 سنوات</option>
          </select>
        </div>
        <div>
          <label>التخصص</label>
          <select value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
            <option value="">اختر التخصص</option>
            <option value="Road Design">تصميم الطرق</option>
            <option value="Traffic Engineering">هندسة المرور</option>
            <option value="Civil Engineering">الهندسة المدنية</option>
            <option value="Surveying">المساحة</option>
            <option value="BIM">BIM</option>
            <option value="Other">أخرى</option>
          </select>
        </div>
        <div>
          <label>كلمة المرور</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="مثال: Masar2026" autoComplete="new-password" />
          <ul className="s2-pw" aria-live="polite">
            {PASSWORD_RULES.map((r) => {
              const ok = r.test(password);
              return (
                <li key={r.label} className={ok ? "ok" : ""}>
                  <span aria-hidden>{ok ? "✓" : "•"}</span> {r.label}
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <label>تأكيد كلمة المرور</label>
          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="أعد كتابة كلمة المرور" autoComplete="new-password" />
        </div>
      </div>

      <label className="s2-terms">
        <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} />
        <span>
          أوافق على{" "}
          <Link href="/terms" target="_blank">
            الشروط والأحكام
          </Link>{" "}
          و{" "}
          <Link href="/privacy" target="_blank">
            سياسة الخصوصية
          </Link>{" "}
          الخاصة بمنصة صناع المسار.
        </span>
      </label>

      <button className="s2-submit" type="submit" disabled={loading}>
        {loading ? "جاري إنشاء الحساب…" : "إنشاء الحساب"}
      </button>
      {error ? <div className="s2-err">{error}</div> : null}
      {success ? <div className="s2-ok">{success}</div> : null}
    </form>
  );
}
