import { getMasarPassport, type MasarPassportData } from "./masar-passport";
import { createBulkPassportSource, liveSource } from "./passport-source";

/*
 * فحص مؤقت: يقارن أرقام الجواز بالطريقة الأصلية (طالب طالب) والطريقة المجمّعة.
 * يشتغل بس لما الأدمن يفتح /admin/students?verify=passport.
 */

const FIELDS: Array<keyof MasarPassportData> = [
  "totalPoints",
  "bonusPoints",
  "drawEntries",
  "drawWins",
  "availableDrawEntries",
  "completedCourses",
  "enrolledCourses",
  "professionalEnrollments",
  "professionalCompletions",
  "oneDayEnrollments",
  "viewedFreeJourneys",
  "surveyCount",
  "projectCount",
  "featuredProjectCount",
  "referralCount",
  "rewardCourses",
  "earnedRewards",
  "redeemedRewards",
  "availableRewards",
  "rewardBalance",
  "rewardProgress",
  "lastRewardCourseId",
  "currentLevel",
];

export type PassportMismatch = { userId: string; field: string; live: unknown; bulk: unknown };

export async function comparePassportSources(userIds: string[]) {
  const bulk = await createBulkPassportSource();
  const mismatches: PassportMismatch[] = [];
  let checked = 0;
  let failed = 0;

  // الطريقة الأصلية تقيلة، فبنشغّل 5 طلاب في نفس الوقت بس.
  for (let i = 0; i < userIds.length; i += 5) {
    await Promise.all(
      userIds.slice(i, i + 5).map(async (userId) => {
        try {
          const [a, b] = await Promise.all([
            getMasarPassport(userId, liveSource),
            getMasarPassport(userId, bulk),
          ]);
          checked += 1;
          for (const f of FIELDS) {
            if (JSON.stringify(a[f] ?? null) !== JSON.stringify(b[f] ?? null)) {
              mismatches.push({ userId, field: String(f), live: a[f], bulk: b[f] });
            }
          }
        } catch {
          failed += 1;
        }
      }),
    );
  }

  return { checked, failed, mismatches };
}
