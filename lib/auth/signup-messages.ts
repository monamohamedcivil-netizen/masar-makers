/*
 * شروط كلمة المرور + تعريب رسائل خطأ التسجيل.
 * مشتركة بين صفحة التسجيل (/register) وفورم صفحة القصة 2 (/lp/story2).
 */

/* شروط كلمة المرور (نفس سياسة Supabase: حرف صغير + حرف كبير + رقم) */
export const PASSWORD_RULES: Array<{ label: string; test: (p: string) => boolean }> = [
  { label: "8 أحرف على الأقل", test: (p) => p.length >= 8 },
  { label: "حرف إنجليزي صغير (a-z)", test: (p) => /[a-z]/.test(p) },
  { label: "حرف إنجليزي كبير (A-Z)", test: (p) => /[A-Z]/.test(p) },
  { label: "رقم واحد على الأقل (0-9)", test: (p) => /[0-9]/.test(p) },
];

/* تعريب رسائل خطأ التسجيل اللي بترجع بالإنجليزي */
export function arabicSignUpError(raw: string) {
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
