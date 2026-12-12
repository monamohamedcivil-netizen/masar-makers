"use server";

import { loadLatestGratitudeAward, WINNER_ENVELOPE_IMAGE } from "@/lib/gratitude/load";
import { toView, type GratitudeView } from "@/lib/gratitude/types";
import { createClient } from "@/lib/supabase/server";

async function viewerIsAdmin() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return false;
    const { data } = await supabase.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
    return !!data && data.is_active !== false && ["admin", "super_admin"].includes(String(data.role));
  } catch {
    return false;
  }
}

/**
 * جوائز الامتنان لزرار الهدايا (لأي زائر):
 * - draft: لا شيء.
 * - closed: مقفولة بدون أسماء.
 * - live: مقفولة بدون أسماء، والأدمن يستلم الأسماء ويقدر يفتح.
 * - revealed: مفتوحة بالأسماء للجميع.
 */
export async function getGratitudeView(): Promise<GratitudeView | null> {
  try {
    const award = await loadLatestGratitudeAward();
    if (!award || award.status === "draft") return null;

    if (award.status === "revealed") {
      return toView(award, { full: true, canOpen: true, revealed: true, winnerImage: WINNER_ENVELOPE_IMAGE });
    }

    if (award.status === "live" && (await viewerIsAdmin())) {
      return toView(award, { full: true, canOpen: true, revealed: false, winnerImage: WINNER_ENVELOPE_IMAGE });
    }

    return toView(award, { full: false, canOpen: false, revealed: false });
  } catch {
    return null;
  }
}
