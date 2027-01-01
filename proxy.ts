import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(
  request: NextRequest
) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
      استبعاد ملفات Next والصور والملفات الثابتة،
      وحالة السحب الشهري العامة (بتتقري كل ثانية وقت السحب ومش محتاجة تسجيل دخول).
    */
    "/((?!_next/static|_next/image|favicon.ico|api/monthly-draw/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};