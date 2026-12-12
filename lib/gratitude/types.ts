/* جوائز الامتنان: أنواع مشتركة بين السيرفر والمتصفح. */

export type GratitudeStatus = "draft" | "closed" | "live" | "revealed";
export type GratitudeTier = "gold" | "bronze";

export type GratitudeMember = {
  id: string;
  tier: GratitudeTier;
  userId: string | null;
  name: string;
  country: string;
  sortOrder: number;
};

export type GratitudeAward = {
  id: string;
  season: string;
  status: GratitudeStatus;
  envelopeTitle: string;
  envelopeReasons: string[];
  winnerUserId: string | null;
  winnerName: string;
  winnerCountry: string;
  winnerPrizes: string[];
  goldTitle: string;
  goldCaption: string;
  goldPrizes: string[];
  bronzeTitle: string;
  bronzeCaption: string;
  bronzePrizes: string[];
  members: GratitudeMember[];
};

/**
 * ما يصل للمتصفح في زرار الهدايا.
 * وهي مقفولة: الأسماء والفائز لا تُرسل أصلًا (members فاضية و winnerName فاضي).
 */
export type GratitudeView = Omit<GratitudeAward, "winnerUserId"> & {
  /** يقدر يفتح الظرف والرسائل (الأدمن وقت العرض المباشر أو التجربة). */
  canOpen: boolean;
  /** مكشوفة للجميع: الكروت تظهر مفتوحة مباشرة. */
  revealed: boolean;
  goldCount: number;
  bronzeCount: number;
  /** صورة الظرف المفتوح (فيها اسم الفائز) — تُرسل فقط لما يكون مسموح بالفتح. */
  winnerImage: string;
};

export const GRATITUDE_STATUS_LABEL: Record<GratitudeStatus, string> = {
  draft: "مخفية (تجربة فقط)",
  closed: "ظاهرة ومقفولة",
  live: "عرض مباشر (أنا بس أفتح)",
  revealed: "مكشوفة للجميع",
};

export const GRATITUDE_STATUS_HINT: Record<GratitudeStatus, string> = {
  draft: "لا يراها أي طالب أو زائر. تقدري تجربي الفتح من زر «تجربة العرض» هنا فقط.",
  closed: "الكل يشوف الظرف والرسالتين مقفولين في زرار الهدايا، ومحدش يقدر يفتحهم. الأسماء لا تُرسل للمتصفح.",
  live: "الكل يشوفها مقفولة، وإنتي بس (وإنتي مسجلة دخول كأدمن) تقدري تفتحيها من زرار الهدايا قدام الطلاب.",
  revealed: "الكروت التلاتة مفتوحة بالأسماء لكل الطلاب والزوار.",
};

export function toLines(value: unknown): string[] {
  if (Array.isArray(value)) return value.map((v) => String(v ?? "").trim()).filter(Boolean);
  return [];
}

export function rowToAward(row: Record<string, unknown>, memberRows: Array<Record<string, unknown>>): GratitudeAward {
  const s = (v: unknown) => String(v ?? "").trim();
  const status = s(row.status) as GratitudeStatus;
  return {
    id: s(row.id),
    season: s(row.season),
    status: ["draft", "closed", "live", "revealed"].includes(status) ? status : "draft",
    envelopeTitle: s(row.envelope_title),
    envelopeReasons: toLines(row.envelope_reasons),
    winnerUserId: s(row.winner_user_id) || null,
    winnerName: s(row.winner_name),
    winnerCountry: s(row.winner_country),
    winnerPrizes: toLines(row.winner_prizes),
    goldTitle: s(row.gold_title),
    goldCaption: s(row.gold_caption),
    goldPrizes: toLines(row.gold_prizes),
    bronzeTitle: s(row.bronze_title),
    bronzeCaption: s(row.bronze_caption),
    bronzePrizes: toLines(row.bronze_prizes),
    members: memberRows
      .map((m) => ({
        id: s(m.id),
        tier: (s(m.tier) === "bronze" ? "bronze" : "gold") as GratitudeTier,
        userId: s(m.user_id) || null,
        name: s(m.display_name),
        country: s(m.country),
        sortOrder: Number(m.sort_order) || 0,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "ar")),
  };
}

export function toView(
  award: GratitudeAward,
  opts: { full: boolean; canOpen: boolean; revealed: boolean; winnerImage?: string },
): GratitudeView {
  const { winnerUserId: _ignored, ...rest } = award;
  void _ignored;
  const goldCount = award.members.filter((m) => m.tier === "gold").length;
  const bronzeCount = award.members.filter((m) => m.tier === "bronze").length;
  return {
    ...rest,
    winnerName: opts.full ? award.winnerName : "",
    winnerCountry: opts.full ? award.winnerCountry : "",
    winnerPrizes: opts.full ? award.winnerPrizes : [],
    members: opts.full ? award.members : [],
    canOpen: opts.canOpen,
    revealed: opts.revealed,
    goldCount,
    bronzeCount,
    winnerImage: opts.full ? opts.winnerImage ?? "" : "",
  };
}
