"use client";

import { storedUtm, trackMeta } from "@/components/analytics/MetaPixel";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Globe2,
  LockKeyhole,
  Mail,
  Phone,
  UserRound,
} from "lucide-react";

import AuthShell from "@/components/auth/AuthShell";
import { arabicSignUpError, PASSWORD_RULES } from "@/lib/auth/signup-messages";
import { createClient } from "@/lib/supabase/client";
import { countrySelectValue, jobSelectValue, typedCountry, typedJob } from "@/lib/countries";

export default function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);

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

  useEffect(() => {
    const saved = window.sessionStorage.getItem(
      "masar-register-draft",
    );

    if (!saved) return;

    try {
      const draft = JSON.parse(saved) as {
        fullName?: string;
        fullNameEn?: string;
        email?: string;
        phone?: string;
        country?: string;
        jobTitle?: string;
        experienceLevel?: string;
        specialty?: string;
        acceptTerms?: boolean;
      };

      setFullName(draft.fullName ?? "");
      setFullNameEn(draft.fullNameEn ?? "");
      setEmail(draft.email ?? "");
      setPhone(draft.phone ?? "");
      setCountry(draft.country ?? "");
      setJobTitle(draft.jobTitle ?? "");
      setExperienceLevel(draft.experienceLevel ?? "");
      setSpecialty(draft.specialty ?? "");
      setAcceptTerms(Boolean(draft.acceptTerms));
    } catch {
      window.sessionStorage.removeItem(
        "masar-register-draft",
      );
    }
  }, []);

  const saveDraftBeforeTerms = () => {
    window.sessionStorage.setItem(
      "masar-register-draft",
      JSON.stringify({
        fullName,
        fullNameEn,
        email,
        phone,
        country,
        jobTitle,
        experienceLevel,
        specialty,
        acceptTerms,
      }),
    );
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    const form = event.currentTarget;
    const submittedFullName =
      fullName.trim();

    const submittedFullNameEn =
      fullNameEn.trim();

    const submittedEmail =
      email.trim().toLowerCase();

    const submittedPhone =
      phone.trim();

    const submittedCountry =
      country.trim();

    const submittedPassword =
      password;

    const submittedConfirmPassword =
      confirmPassword;

    if (!submittedFullName) {
      setError("يرجى إدخال الاسم الكامل.");
      setLoading(false);
      return;
    }

    if (!submittedFullNameEn) {
      setError(
        "يرجى إدخال الاسم باللغة الإنجليزية كما ترغب أن يظهر في الشهادة."
      );
      setLoading(false);
      return;
    }

    if (!/^[A-Za-z][A-Za-z .'-]*$/.test(submittedFullNameEn)) {
      setError(
        "يرجى كتابة الاسم الإنجليزي باستخدام الحروف الإنجليزية فقط."
      );
      setLoading(false);
      return;
    }

    if (!submittedEmail) {
      setError("يرجى إدخال البريد الإلكتروني.");
      setLoading(false);
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
      setError("البريد الإلكتروني غير صحيح. راجع طريقة كتابته.");
      setLoading(false);
      return;
    }

    if (!submittedPhone) {
      setError("يرجى إدخال رقم الهاتف.");
      setLoading(false);
      return;
    }

    if (submittedPhone.replace(/\D/g, "").length < 8) {
      setError("رقم الهاتف غير مكتمل. اكتبه مع كود الدولة.");
      setLoading(false);
      return;
    }

    if (!submittedCountry) {
      setError("يرجى اختيار الدولة.");
      setLoading(false);
      return;
    }

    if (submittedCountry === "Other") {
      setError("يرجى كتابة اسم الدولة.");
      setLoading(false);
      return;
    }

    if (!jobTitle.trim()) {
      setError("يرجى اختيار المسمى الوظيفي.");
      setLoading(false);
      return;
    }

    if (jobTitle.trim() === "Other") {
      setError("يرجى كتابة مسماك الوظيفي.");
      setLoading(false);
      return;
    }

    if (!experienceLevel) {
      setError("يرجى اختيار سنوات الخبرة.");
      setLoading(false);
      return;
    }

    if (!specialty) {
      setError("يرجى اختيار التخصص.");
      setLoading(false);
      return;
    }

    const missingRules = PASSWORD_RULES.filter(
      (rule) => !rule.test(submittedPassword),
    );
    if (missingRules.length) {
      setError(
        `كلمة المرور لازم يكون فيها: ${missingRules.map((rule) => rule.label).join("، ")}.`,
      );
      setLoading(false);
      return;
    }

    if (submittedPassword !== submittedConfirmPassword) {
      setError("كلمتا المرور غير متطابقتين.");
      setLoading(false);
      return;
    }

    if (!acceptTerms) {
      setError(
        "يجب الموافقة على الشروط والأحكام قبل إنشاء الحساب.",
      );
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();

      const {
        data: signUpData,
        error: signUpError,
      } = await supabase.auth.signUp({
        email: submittedEmail,
        password: submittedPassword,
       options: {
  emailRedirectTo: `${
    process.env.NEXT_PUBLIC_APP_URL ||
    window.location.origin
  }/auth/callback`,
          data: {
            full_name: submittedFullName,
            full_name_en: submittedFullNameEn,
            phone: submittedPhone,
            country: submittedCountry,
            job_title: jobTitle,
            experience_level: experienceLevel,
            specialty,
            terms_accepted: true,
            terms_version: "2026-08",
            ...storedUtm(),
          },
        },
      });

      if (signUpError) {
        console.error("Supabase signUp error:", signUpError);
        setError(arabicSignUpError(signUpError.message));

        return;
      }

      if (!signUpData.user) {
        setError(
          "تعذر إنشاء الحساب. حاول مرة أخرى."
        );
        return;
      }

      // البريد مسجل بالفعل: Supabase لا يرجع خطأ ولا يرسل رسالة تأكيد
      // (يرجع مستخدمًا بدون identities)، فننبه الطالب بدل «تم إنشاء الحساب».
      if (
        Array.isArray(signUpData.user.identities) &&
        signUpData.user.identities.length === 0
      ) {
        setError(
          "هذا البريد الإلكتروني مسجل بالفعل على المنصة. سجّل الدخول، وإذا نسيت كلمة المرور استخدم «نسيت كلمة المرور» من صفحة تسجيل الدخول."
        );
        return;
      }

      trackMeta("CompleteRegistration", { content_name: "register", status: true });

      setSuccess(
        "تم إنشاء الحساب بنجاح. أرسلنا رسالة تأكيد إلى بريدك الإلكتروني. افتح الرسالة واضغط على رابط التأكيد."
      );

      form.reset();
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
      window.sessionStorage.removeItem(
        "masar-register-draft",
      );
    } catch (caughtError) {
      console.error(
        "Registration error:",
        caughtError
      );

      setError(
        arabicSignUpError(
          caughtError instanceof Error ? caughtError.message : "",
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="أنشئ حسابك"
      description="انضم إلى صناع المسار وابدأ استكشاف المسارات والورش والمحاضرات المجانية."
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        {/* Full Name */}
        <div>
          <label
            htmlFor="name"
            className="mb-2 block text-[13px] font-black text-[#07152E]"
          >
            الاسم الكامل
          </label>

          <div className="relative">
            <UserRound
              size={18}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              id="name"
              name="name"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(event) =>
                setFullName(event.target.value)
              }
              placeholder="اكتب اسمك الكامل"
              className="
                h-[50px] w-full rounded-2xl
                border border-[#DCE3EC]
                bg-[#FAFBFC]
                pr-12 pl-4
                text-[14px] font-semibold
                text-[#07152E]
                outline-none
                transition
                placeholder:text-slate-400
                focus:border-[#F7B548]
                focus:bg-white
                focus:ring-4
                focus:ring-[#F7B548]/10
              "
            />
          </div>
        </div>

        {/* English Certificate Name */}
        <div>
          <label
            htmlFor="fullNameEn"
            className="mb-2 block text-[13px] font-black text-[#07152E]"
          >
            الاسم باللغة الإنجليزية
          </label>

          <div className="relative">
            <UserRound
              size={18}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              id="fullNameEn"
              name="fullNameEn"
              type="text"
              required
              dir="ltr"
              autoComplete="name"
              value={fullNameEn}
              onChange={(event) =>
                setFullNameEn(event.target.value)
              }
              placeholder="Mona Abdallah Mohamed"
              className="
                h-[50px] w-full rounded-2xl
                border border-[#DCE3EC]
                bg-[#FAFBFC]
                pr-12 pl-4
                text-left text-[14px]
                font-semibold
                text-[#07152E]
                outline-none
                transition
                placeholder:text-slate-400
                focus:border-[#F7B548]
                focus:bg-white
                focus:ring-4
                focus:ring-[#F7B548]/10
              "
            />
          </div>

          <p className="mt-2 text-[11px] font-bold leading-5 text-slate-500">
            اكتب اسمك كما ترغب أن يظهر في الشهادات الصادرة من المنصة.
          </p>
        </div>

        {/* Email */}
        <div>
          <label
            htmlFor="email"
            className="mb-2 block text-[13px] font-black text-[#07152E]"
          >
            البريد الإلكتروني
          </label>

          <div className="relative">
            <Mail
              size={18}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
              placeholder="name@example.com"
              className="
                h-[50px] w-full rounded-2xl
                border border-[#DCE3EC]
                bg-[#FAFBFC]
                pr-12 pl-4
                text-left text-[14px]
                font-semibold
                text-[#07152E]
                outline-none
                transition
                placeholder:text-slate-400
                focus:border-[#F7B548]
                focus:bg-white
                focus:ring-4
                focus:ring-[#F7B548]/10
              "
            />
          </div>
        </div>

        {/* Phone */}
        <div>
          <label
            htmlFor="phone"
            className="mb-2 block text-[11px] font-black text-[#07152E]"
          >
            رقم الهاتف مع كود الدولة
          </label>

          <div className="relative">
            <Phone
              size={17}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              id="phone"
              name="phone"
              type="tel"
              value={phone}
              onChange={(event) =>
                setPhone(event.target.value)
              }
              required
              dir="ltr"
              placeholder="+966 5X XXX XXXX"
              className="
                h-[46px] w-full rounded-[16px]
                border border-[#D8DEE7]
                bg-[#F8FAFC]
                pr-12 pl-4
                text-left text-[12px] font-medium
                text-[#07152E] outline-none
                transition focus:border-[#F7B548]
                focus:bg-white
              "
            />
          </div>
        </div>

        {/* Country */}
        <div>
          <label
            htmlFor="country"
            className="mb-2 block text-[11px] font-black text-[#07152E]"
          >
            الدولة
          </label>

          <div className="relative">
            <Globe2
              size={17}
              className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <select
              id="country"
              name="country"
              value={countrySelectValue(country)}
              onChange={(event) =>
                setCountry(event.target.value)
              }
              required
              className="
                h-[46px] w-full appearance-none
                rounded-[16px]
                border border-[#D8DEE7]
                bg-[#F8FAFC]
                pr-12 pl-4
                text-[12px] font-medium
                text-[#07152E] outline-none
                transition focus:border-[#F7B548]
                focus:bg-white
              "
            >
              <option value="">اختر الدولة</option>
              <option value="Saudi Arabia">السعودية</option>
              <option value="Egypt">مصر</option>
              <option value="United Arab Emirates">
                الإمارات
              </option>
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
          </div>

          {countrySelectValue(country) === "Other" ? (
            <input
              id="countryOther"
              value={typedCountry(country)}
              onChange={(event) =>
                setCountry(event.target.value || "Other")
              }
              placeholder="اكتب اسم دولتك"
              maxLength={60}
              required
              className="
                mt-2 h-[46px] w-full
                rounded-[16px]
                border border-[#D8DEE7]
                bg-[#F8FAFC]
                px-4
                text-[12px] font-medium
                text-[#07152E] outline-none
                transition focus:border-[#F7B548]
                focus:bg-white
              "
            />
          ) : null}
        </div>

        {/* Job Title */}
        <div>
          <label
            htmlFor="jobTitle"
            className="mb-2 block text-[11px] font-black text-[#07152E]"
          >
            المسمى الوظيفي
          </label>

          <select
            id="jobTitle"
            name="jobTitle"
            value={jobSelectValue(jobTitle)}
            onChange={(event) =>
              setJobTitle(event.target.value)
            }
            className="
              h-[46px] w-full rounded-[16px]
              border border-[#D8DEE7]
              bg-[#F8FAFC] px-4
              text-[12px] font-medium
              text-[#07152E] outline-none
            "
          >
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
              id="jobTitleOther"
              value={typedJob(jobTitle)}
              onChange={(event) =>
                setJobTitle(event.target.value || "Other")
              }
              placeholder="اكتب مسماك الوظيفي"
              maxLength={60}
              className="
                mt-2 h-[46px] w-full
                rounded-[16px]
                border border-[#D8DEE7]
                bg-[#F8FAFC]
                px-4
                text-[12px] font-medium
                text-[#07152E] outline-none
                transition focus:border-[#F7B548]
                focus:bg-white
              "
            />
          ) : null}
        </div>

        {/* Experience */}
        <div>
          <label
            htmlFor="experienceLevel"
            className="mb-2 block text-[11px] font-black text-[#07152E]"
          >
            سنوات الخبرة
          </label>

          <select
            id="experienceLevel"
            name="experienceLevel"
            value={experienceLevel}
            onChange={(event) =>
              setExperienceLevel(event.target.value)
            }
            className="
              h-[46px] w-full rounded-[16px]
              border border-[#D8DEE7]
              bg-[#F8FAFC] px-4
              text-[12px] font-medium
              text-[#07152E] outline-none
            "
          >
            <option value="">اختر سنوات الخبرة</option>
            <option value="0-2">أقل من سنتين</option>
            <option value="2-5">من سنتين إلى 5 سنوات</option>
            <option value="5-10">من 5 إلى 10 سنوات</option>
            <option value="10+">أكثر من 10 سنوات</option>
          </select>
        </div>

        {/* Specialty */}
        <div>
          <label
            htmlFor="specialty"
            className="mb-2 block text-[11px] font-black text-[#07152E]"
          >
            التخصص
          </label>

          <select
            id="specialty"
            name="specialty"
            value={specialty}
            onChange={(event) =>
              setSpecialty(event.target.value)
            }
            className="
              h-[46px] w-full rounded-[16px]
              border border-[#D8DEE7]
              bg-[#F8FAFC] px-4
              text-[12px] font-medium
              text-[#07152E] outline-none
            "
          >
            <option value="">اختر التخصص</option>
            <option value="Road Design">تصميم الطرق</option>
            <option value="Traffic Engineering">
              هندسة المرور
            </option>
            <option value="Civil Engineering">
              الهندسة المدنية
            </option>
            <option value="Surveying">المساحة</option>
            <option value="BIM">BIM</option>
            <option value="Other">أخرى</option>
          </select>
        </div>

        {/* Password */}
        <div>
          <label
            htmlFor="password"
            className="mb-2 block text-[13px] font-black text-[#07152E]"
          >
            كلمة المرور
          </label>

          <div className="relative">
            <LockKeyhole
              size={18}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              id="password"
              name="password"
              type={
                showPassword
                  ? "text"
                  : "password"
              }
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(event) =>
                setPassword(event.target.value)
              }
              placeholder="مثال: Masar2026"
              className="
                h-[50px] w-full rounded-2xl
                border border-[#DCE3EC]
                bg-[#FAFBFC]
                pr-12 pl-12
                text-left text-[14px]
                font-semibold
                text-[#07152E]
                outline-none
                transition
                placeholder:text-slate-400
                focus:border-[#F7B548]
                focus:bg-white
                focus:ring-4
                focus:ring-[#F7B548]/10
              "
            />

            <button
              type="button"
              onClick={() =>
                setShowPassword(
                  (current) => !current
                )
              }
              aria-label={
                showPassword
                  ? "إخفاء كلمة المرور"
                  : "إظهار كلمة المرور"
              }
              className="
                absolute left-4 top-1/2
                -translate-y-1/2
                text-slate-400
                transition
                hover:text-[#07152E]
              "
            >
              {showPassword ? (
                <EyeOff size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>

          <ul
            aria-live="polite"
            className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-bold"
          >
            {PASSWORD_RULES.map((rule) => {
              const ok = rule.test(password);
              return (
                <li
                  key={rule.label}
                  className={`flex items-center gap-1.5 ${ok ? "text-emerald-700" : "text-slate-400"}`}
                >
                  <span aria-hidden>{ok ? "✓" : "•"}</span>
                  {rule.label}
                </li>
              );
            })}
          </ul>
        </div>

        {/* Confirm Password */}
        <div>
          <label
            htmlFor="confirmPassword"
            className="mb-2 block text-[13px] font-black text-[#07152E]"
          >
            تأكيد كلمة المرور
          </label>

          <div className="relative">
            <LockKeyhole
              size={18}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              id="confirmPassword"
              name="confirmPassword"
              type={
                showConfirmPassword
                  ? "text"
                  : "password"
              }
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) =>
                setConfirmPassword(event.target.value)
              }
              placeholder="أعد كتابة كلمة المرور"
              className="
                h-[50px] w-full rounded-2xl
                border border-[#DCE3EC]
                bg-[#FAFBFC]
                pr-12 pl-12
                text-left text-[14px]
                font-semibold
                text-[#07152E]
                outline-none
                transition
                placeholder:text-slate-400
                focus:border-[#F7B548]
                focus:bg-white
                focus:ring-4
                focus:ring-[#F7B548]/10
              "
            />

            <button
              type="button"
              onClick={() =>
                setShowConfirmPassword(
                  (current) => !current
                )
              }
              aria-label={
                showConfirmPassword
                  ? "إخفاء تأكيد كلمة المرور"
                  : "إظهار تأكيد كلمة المرور"
              }
              className="
                absolute left-4 top-1/2
                -translate-y-1/2
                text-slate-400
                transition
                hover:text-[#07152E]
              "
            >
              {showConfirmPassword ? (
                <EyeOff size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>
        </div>

        {/* Terms */}
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            name="acceptTerms"
            checked={acceptTerms}
            onChange={(event) =>
              setAcceptTerms(event.target.checked)
            }
            required
            className="
              mt-1 h-4 w-4 shrink-0 rounded
              border-slate-300
              accent-[#F7B548]
            "
          />

          <span className="text-[11px] font-bold leading-5 text-slate-600">
            أوافق على{" "}
            <Link
              href="/terms"
              onClick={saveDraftBeforeTerms}
              className="
                font-black text-[#C88712]
                underline underline-offset-2
                transition hover:text-[#07152E]
              "
            >
              الشروط والأحكام
            </Link>
            {" "}و{" "}
            <Link
              href="/privacy"
              onClick={saveDraftBeforeTerms}
              className="
                font-black text-[#C88712]
                underline underline-offset-2
                transition hover:text-[#07152E]
              "
            >
              سياسة الخصوصية
            </Link>
            {" "}الخاصة بمنصة صناع المسار.
          </span>
        </label>

        {/* Success */}
        {success && (
          <div
            className="
              rounded-xl
              border border-emerald-200
              bg-emerald-50
              px-4 py-3
              text-[12px]
              font-bold
              leading-6
              text-emerald-700
            "
          >
            {success}
          </div>
        )}

        {/* Error */}
        {error && (
          <div
            className="
              rounded-xl
              border border-red-200
              bg-red-50
              px-4 py-3
              text-[12px]
              font-bold
              leading-6
              text-red-600
            "
          >
            {error}
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={loading}
          className="
            flex h-[52px] w-full
            items-center justify-center gap-3
            rounded-2xl
            bg-[#07152E]
            text-[15px]
            font-black
            text-white
            shadow-[0_12px_25px_rgba(7,21,46,0.16)]
            transition duration-300
            hover:-translate-y-0.5
            hover:bg-[#F7B548]
            hover:text-[#07152E]
            disabled:cursor-not-allowed
            disabled:opacity-60
          "
        >
          {loading
            ? "جاري إنشاء الحساب..."
            : "إنشاء الحساب"}

          {!loading && (
            <ArrowLeft size={18} />
          )}
        </button>
      </form>

      {/* Login Link */}
      <Link
        href="/login"
        className="
          mt-6 flex h-[50px] w-full
          items-center justify-center
          rounded-2xl
          border border-[#07152E]/20
          bg-[#F7F8FA]
          text-[14px]
          font-black
          text-[#07152E]
          transition duration-300
          hover:bg-[#07152E]
          hover:text-white
        "
      >
        لدي حساب بالفعل
      </Link>
    </AuthShell>
  );
}