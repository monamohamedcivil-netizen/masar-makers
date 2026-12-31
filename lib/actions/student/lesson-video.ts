"use server";

import {
  createClient,
  createAdminClient,
} from "@/lib/supabase/server";
import { createBunnyEmbedUrl } from "@/lib/bunny/stream";
import { createResourceDownloadToken } from "@/lib/lesson-resources/download-token";

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

type Result<T = unknown> =
  | { success: true; data: T; message: string }
  | { success: false; message: string };

const ACTIVE_ENROLLMENT_STATUSES =
  new Set([
    "active",
    "approved",
    "enrolled",
    "confirmed",
    "completed",
  ]);

function normalize(
  value: unknown,
) {
  return typeof value === "string"
    ? value.trim().toLowerCase()
    : "";
}

function getDisplayName(
  user: {
    email?: string | null;
    user_metadata?: Record<
      string,
      unknown
    >;
  },
) {
  const metadata =
    user.user_metadata ?? {};

  const candidates = [
    metadata.full_name,
    metadata.name,
    metadata.display_name,
    metadata.english_name,
  ];

  for (const candidate of candidates) {
    if (
      typeof candidate === "string" &&
      candidate.trim()
    ) {
      return candidate.trim();
    }
  }

  return (
    user.email
      ?.split("@")[0]
      ?.trim() ||
    "Masar Makers Student"
  );
}

export type StudentLessonResource = {
  id: string;
  title: string;
  type: string | null;
  scope: "lesson" | "section";
  downloadToken: string;
};

export type StudentLessonPlayback = {
  lessonId: string;
  courseId: string;
  title: string;
  description: string | null;
  videoProvider: "bunny" | "youtube";
  embedUrl: string;
  tokenExpiresAt: number;
  initialPositionSeconds: number;
  initialProgressPercent: number;
  alreadyCompleted: boolean;
  lessonResources: StudentLessonResource[];
  sectionResources: StudentLessonResource[];
  watermark: {
    name: string;
    email: string;
    sessionCode: string;
  };
};

export async function getStudentLessonPlayback(
  lessonId: string,
): Promise<Result<StudentLessonPlayback>> {
  try {
    const normalizedLessonId =
      lessonId?.trim();

    if (!normalizedLessonId) {
      return {
        success: false,
        message:
          "رقم الدرس غير موجود.",
      };
    }

    const supabase =
      await createClient();
const adminSupabase =
  createAdminClient();
    const {
      data: { user },
      error: authError,
    } =
      await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        message:
          "يجب تسجيل الدخول لمشاهدة الدرس.",
      };
    }

    const {
  data: lesson,
  error: lessonError,
} = await adminSupabase
  .from("lessons")
      .select(`
        id,
        course_id,
        title,
        description,
        video_provider,
        video_asset_id,
        video_status,
        course_part,
        is_preview,
        status,
        courses (
          station_id
        )
      `)
      .eq(
        "id",
        normalizedLessonId,
      )
      .maybeSingle();

    if (lessonError) {
      return {
        success: false,
        message:
          lessonError.message,
      };
    }

    if (!lesson) {
      return {
        success: false,
        message:
          "الدرس غير موجود.",
      };
    }

    if (
      normalize(lesson.status) !==
      "published"
    ) {
      return {
        success: false,
        message:
          "هذا الدرس غير منشور حاليًا.",
      };
    }

    const videoProvider: "bunny" | "youtube" | null =
      normalize(lesson.video_provider) === "youtube"
        ? "youtube"
        : normalize(lesson.video_provider) === "bunny"
          ? "bunny"
          : null;

    if (
      !videoProvider ||
      !lesson.video_asset_id ||
      (videoProvider === "youtube" &&
        !YOUTUBE_ID_PATTERN.test(
          lesson.video_asset_id,
        ))
    ) {
      return {
        success: false,
        message:
          "لم تتم إضافة فيديو لهذا الدرس بعد.",
      };
    }

    if (
      videoProvider === "bunny" &&
      ![
        "ready",
        "playable",
      ].includes(
        normalize(
          lesson.video_status,
        ),
      )
    ) {
      return {
        success: false,
        message:
          "الفيديو ما زال قيد التجهيز. حاولي مرة أخرى بعد قليل.",
      };
    }

    let hasAccess =
      Boolean(
        lesson.is_preview,
      );

    if (!hasAccess) {
      const lessonCourse = Array.isArray(lesson.courses)
        ? lesson.courses[0]
        : lesson.courses;

      const stationId =
        lessonCourse?.station_id ?? null;

      let accessCourseIds = [lesson.course_id];

      if (stationId) {
        const {
  data: stationCourses,
  error: stationCoursesError,
} = await adminSupabase
  .from("courses")
          .select("id")
          .eq("station_id", stationId);

        if (stationCoursesError) {
          return {
            success: false,
            message: stationCoursesError.message,
          };
        }

        const stationCourseIds = (stationCourses ?? [])
          .map((course) => course.id)
          .filter((id): id is string => Boolean(id));

        if (stationCourseIds.length) {
          accessCourseIds = stationCourseIds;
        }
      }

      const {
  data: lessonJourneyLinks,
  error: lessonJourneyLinksError,
} = await adminSupabase
  .from("lesson_journeys")
        .select(`
          journey_id,
          journeys (
            journey_type,
            is_active
          )
        `)
        .eq("lesson_id", lesson.id);

      if (lessonJourneyLinksError) {
        return {
          success: false,
          message: lessonJourneyLinksError.message,
        };
      }

      const assignedJourneyTypes = new Set(
        (lessonJourneyLinks ?? [])
          .map((link) => {
            const journey = Array.isArray(link.journeys)
              ? link.journeys[0]
              : link.journeys;

            return journey?.is_active === false
              ? ""
              : normalize(journey?.journey_type);
          })
          .filter(Boolean),
      );

      const isOneDayType = (value: string) =>
        value === "workshop" ||
        value === "one_day" ||
        value === "one-day" ||
        value === "one_day_workshop" ||
        value === "one-day-workshop";

      const isFreeType = (value: string) =>
        value === "free" ||
        value === "free_session" ||
        value === "free-session";

      const lessonIsFree =
        [...assignedJourneyTypes].some(isFreeType);

      const {
        data: enrollments,
        error: enrollmentError,
      } = await supabase
        .from("enrollments")
        .select("status,journey_type,course_id,action_key")
        .eq("user_id", user.id)
        .in("course_id", accessCourseIds);

      if (enrollmentError) {
        return {
          success: false,
          message: enrollmentError.message,
        };
      }

      const coursePart = normalize(lesson.course_part) || "single";

      /*
       * Free and One-Day access is lesson-specific.
       * These keys must match the action_key created by the course buttons:
       *   free:lesson:<lessonId>
       *   workshop:lesson:<lessonId>
       */
      const freeLessonActionKey =
        `free:lesson:${lesson.id}`;
      const oneDayLessonActionKey =
        `workshop:lesson:${lesson.id}`;

      if (!hasAccess) {
        hasAccess = (enrollments ?? []).some((enrollment) => {
        if (
          !ACTIVE_ENROLLMENT_STATUSES.has(
            normalize(enrollment.status),
          )
        ) {
          return false;
        }

        const journeyType = normalize(enrollment.journey_type);
        const enrollmentActionKey =
          typeof enrollment.action_key === "string"
            ? enrollment.action_key.trim()
            : "";

        const isOneDay = isOneDayType(journeyType);
        const isFree = isFreeType(journeyType);
        const isProfessionalEnrollment = !isOneDay && !isFree;

        const lessonAllowsOneDay =
          [...assignedJourneyTypes].some(isOneDayType);

        const lessonAllowsFree = lessonIsFree;

        const lessonAllowsProfessional =
          assignedJourneyTypes.size === 0 ||
          [...assignedJourneyTypes].some(
            (type) => !isOneDayType(type) && !isFreeType(type),
          );

        if (isFree) {
          return (
            lessonAllowsFree &&
            enrollmentActionKey === freeLessonActionKey
          );
        }

        if (isOneDay) {
          return (
            lessonAllowsOneDay &&
            enrollmentActionKey === oneDayLessonActionKey
          );
        }

        if (!isProfessionalEnrollment || !lessonAllowsProfessional) {
          return false;
        }

        const grantsAll =
          journeyType === "integrated" ||
          journeyType === "professional" ||
          journeyType === "career_path" ||
          journeyType === "";

        if (coursePart === "fundamentals") {
          return (
            grantsAll ||
            journeyType === "fundamental" ||
            journeyType === "fundamentals"
          );
        }

        if (coursePart === "advanced") {
          return grantsAll || journeyType === "advanced";
        }

        return true;
      });
      }
    }

    if (!hasAccess) {
      return {
        success: false,
        message:
          "هذا الدرس متاح للمشتركين فقط.",
      };
    }

    /*
     * المرفقات لا تُرسل كرابط Storage عام لأن bucket خاص.
     * ننشئ Signed URL مؤقتًا فقط بعد نجاح نفس فحص صلاحية الدرس.
     */
    const coursePart =
      normalize(lesson.course_part) ||
      "single";

    const {
      data: lessonResourceRows,
      error: lessonResourcesError,
    } = await adminSupabase
      .from("lesson_resources")
      .select(`
        id,
        title,
        resource_type,
        resource_scope,
        file_path
      `)
      .eq("resource_scope", "lesson")
      .eq("lesson_id", lesson.id)
      .not("file_path", "is", null)
      .order("created_at", {
        ascending: true,
      });

    if (lessonResourcesError) {
      return {
        success: false,
        message:
          lessonResourcesError.message,
      };
    }

    const {
      data: sectionResourceRows,
      error: sectionResourcesError,
    } = await adminSupabase
      .from("lesson_resources")
      .select(`
        id,
        title,
        resource_type,
        resource_scope,
        file_path
      `)
      .eq("resource_scope", "section")
      .eq("course_id", lesson.course_id)
      .eq("course_part", coursePart)
      .not("file_path", "is", null)
      .order("created_at", {
        ascending: true,
      });

    if (sectionResourcesError) {
      return {
        success: false,
        message:
          sectionResourcesError.message,
      };
    }

    // Captured here: TypeScript does not keep the "user is not null" check inside the hoisted function below.
    const viewerUserId = user.id;

    async function signResources(
      rows:
        | typeof lessonResourceRows
        | typeof sectionResourceRows,
      scope: "lesson" | "section",
    ): Promise<StudentLessonResource[]> {
      const resources =
        await Promise.all(
          (rows ?? []).map(
            async (resource) => {
              const path =
                typeof resource.file_path === "string"
                  ? resource.file_path.trim()
                  : "";

              if (!path) {
                return null;
              }

              return {
                id: resource.id,
                title:
                  resource.title ||
                  "مرفق",
                type:
                  resource.resource_type ??
                  null,
                scope,
                // Link is created only when «تحميل» is pressed.
                downloadToken:
                  createResourceDownloadToken(
                    String(resource.id),
                    viewerUserId,
                  ),
              } satisfies StudentLessonResource;
            },
          ),
        );

      return resources.filter(
        (
          resource,
        ): resource is StudentLessonResource =>
          Boolean(resource),
      );
    }

    const [
      lessonResources,
      sectionResources,
    ] = await Promise.all([
      signResources(
        lessonResourceRows,
        "lesson",
      ),
      signResources(
        sectionResourceRows,
        "section",
      ),
    ]);

    const {
      data: progress,
      error: progressError,
    } = await supabase
      .from("lesson_progress")
      .select(`
        completed,
        progress_percent,
        last_position_seconds
      `)
      .eq(
        "user_id",
        user.id,
      )
      .eq(
        "lesson_id",
        lesson.id,
      )
      .maybeSingle();

    if (progressError) {
      console.error(
        "LOAD LESSON PROGRESS ERROR",
        progressError,
      );
    }

    /*
     * Bunny: رابط مضمّن موقّع بصلاحية 10 دقائق.
     * YouTube: رابط youtube-nocookie ثابت (لا توقيع)، والفيديو نفسه
     * عام أو غير مدرج على YouTube. العلامة المائية تُعرض من المنصة.
     */
    const embed =
      videoProvider === "youtube"
        ? {
            url: `https://www.youtube-nocookie.com/embed/${lesson.video_asset_id}?enablejsapi=1&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&fs=0&start=${Math.max(
              0,
              Math.floor(
                Number(
                  progress?.last_position_seconds ??
                    0,
                ),
              ),
            )}`,
            expires: 0,
          }
        : createBunnyEmbedUrl(
            lesson.video_asset_id,
            10 * 60,
          );

    const displayName =
      getDisplayName(user);

    const email =
      user.email?.trim() ||
      "student@masarmakers.com";

    /*
     * كود الطالب في العلامة المائية (منى 31/12/2026):
     * MM + سنة وشهر المشاهدة (بتوقيت السعودية) + رقم الطالب الثابت في المنصة (masar_id) من 4 خانات.
     * مثال: طالب رقمه 1 بيتفرج في يناير 2027 → MM-27010001.
     */
    const { data: registryRow } =
      await adminSupabase
        .from("student_registry")
        .select("masar_id")
        .eq("user_id", user.id)
        .maybeSingle();

    const viewMonth = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Riyadh",
      year: "2-digit",
      month: "2-digit",
    }).formatToParts(new Date());
    const yy = viewMonth.find((part) => part.type === "year")?.value ?? "00";
    const mm = viewMonth.find((part) => part.type === "month")?.value ?? "00";
    const masarId = Number(registryRow?.masar_id ?? 0);
    const studentNumber =
      masarId > 0
        ? String(masarId).padStart(4, "0")
        : user.id.replace(/-/g, "").slice(0, 4).toUpperCase();

    const sessionCode = `MM-${yy}${mm}${studentNumber}`;

    return {
      success: true,
      data: {
        lessonId:
          lesson.id,
        courseId:
          lesson.course_id,
        title:
          lesson.title,
        description:
          lesson.description ??
          null,
        videoProvider,
        embedUrl:
          embed.url,
        tokenExpiresAt:
          embed.expires,
        initialPositionSeconds:
          Math.max(
            0,
            Number(
              progress?.last_position_seconds ??
                0,
            ),
          ),
        initialProgressPercent:
          Math.max(
            0,
            Math.min(
              100,
              Number(
                progress?.progress_percent ??
                  0,
              ),
            ),
          ),
        alreadyCompleted:
          Boolean(
            progress?.completed,
          ),
        lessonResources,
        sectionResources,
        watermark: {
          name:
            displayName,
          email,
          sessionCode,
        },
      },
      message:
        "تم تجهيز الدرس.",
    };
  } catch (error) {
    console.error(
      "GET STUDENT LESSON PLAYBACK ERROR",
      error,
    );

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "تعذر تشغيل الدرس.",
    };
  }
}