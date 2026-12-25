"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Bell,
  BellRing,
  Check,
  Gift,
  Megaphone,
  PlayCircle,
  Rocket,
  X,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { offerIdFromUrl, offersScreenAvailable, openOffersScreen } from "@/components/offers/useOffers";

type Locale = "ar" | "en";

const labels = {
  ar: {
    center: "مركز الإشعارات",
    notifications: "الإشعارات",
    close: "إغلاق",
    markAll: "تحديد الكل كمقروء",
    actionError: "تعذر تنفيذ الإجراء",
    empty: "لا توجد إشعارات",
    loadError: "تعذر تحميل الإشعارات حاليًا.",
    updateError: "تعذر تحديث الإشعارات.",
  },
  en: {
    center: "Notification Center",
    notifications: "Notifications",
    close: "Close",
    markAll: "Mark all as read",
    actionError: "Unable to complete the action",
    empty: "No notifications",
    loadError: "Unable to load notifications right now.",
    updateError: "Unable to update notifications.",
  },
} as const;

type DisplayNotification = {
  notificationId: string;
  title: string;
  body: string;
  type: string;
  actionUrl: string | null;
  createdAt: string;
  isRead: boolean;
};

type NotificationRpcRow = {
  notification_id: string;
  is_read: boolean;
  read_at: string | null;
  received_at: string;
  title: string;
  body: string;
  type: string;
  action_url: string | null;
  notification_created_at: string;
};

type PortalPosition = {
  top: number;
  left?: number;
  right?: number;
};

export default function NotificationCenter() {
  const router = useRouter();

  const [locale, setLocale] = useState<Locale>("ar");
  const [notifications, setNotifications] =
    useState<DisplayNotification[]>([]);
  const [open, setOpen] = useState(false);
  /*
   * الإشعارات اللي كانت جديدة لما القائمة اتفتحت: بتتعلّم مقروءة فورًا،
   * وبتفضل مميزة كـ«جديدة» لحد ما القائمة تتقفل. كل الإشعارات (المقروءة كمان)
   * بتفضل ظاهرة في القائمة علشان الطالب يرجع لأي إشعار قديم (منى 21/12/2026).
   */
  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionPending, setActionPending] =
    useState(false);
  const [error, setError] = useState("");

  const [portalPosition, setPortalPosition] =
    useState<PortalPosition>({
      top: 0,
    });

  const containerRef =
    useRef<HTMLDivElement>(null);

  const triggerRef =
    useRef<HTMLButtonElement>(null);

  const popupRef =
    useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedLocale =
      window.localStorage.getItem(
        "masar-locale",
      ) as Locale | null;

    if (
      savedLocale === "ar" ||
      savedLocale === "en"
    ) {
      setLocale(savedLocale);
    }

    const handleLocaleChange = (
      event: Event,
    ) => {
      const customEvent =
        event as CustomEvent<{
          locale?: Locale;
        }>;

      const nextLocale =
        customEvent.detail?.locale;

      if (
        nextLocale === "ar" ||
        nextLocale === "en"
      ) {
        setLocale(nextLocale);
      }
    };

    window.addEventListener(
      "masar:locale-change",
      handleLocaleChange,
    );

    return () => {
      window.removeEventListener(
        "masar:locale-change",
        handleLocaleChange,
      );
    };
  }, []);

  const text = labels[locale];
  const isArabic = locale === "ar";

  const loadNotifications =
    useCallback(async () => {
      setLoading(true);
      setError("");

      try {
        const supabase =
          createClient();

        const {
          data: { user },
          error: userError,
        } =
          await supabase.auth.getUser();

        if (userError) {
          throw userError;
        }

        if (!user) {
          setNotifications([]);
          return;
        }

        const {
          data,
          error: rpcError,
        } = await supabase.rpc(
          "get_my_notifications",
          {
            p_limit: 50,
          },
        );

        if (rpcError) {
          throw rpcError;
        }

        const formatted = (
          (data ?? []) as NotificationRpcRow[]
        )
          .map((row) => ({
            notificationId:
              row.notification_id,
            title: row.title,
            body: row.body,
            type: row.type,
            actionUrl:
              row.action_url,
            createdAt:
              row.notification_created_at,
            isRead: row.is_read === true,
          }));

        setNotifications(formatted);
      } catch (loadError) {
        console.error(
          "Failed to load notifications:",
          loadError,
        );

        const message =
          typeof loadError === "object" &&
          loadError !== null &&
          "message" in loadError &&
          typeof loadError.message ===
            "string"
            ? loadError.message
            : text.loadError;

        setError(message);
      } finally {
        setLoading(false);
      }
    }, [text.loadError]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    // focus + visibilitychange fire together when returning to the tab:
    // refresh at most once a minute instead of twice each time.
    let lastRefresh = Date.now();
    const refresh = () => {
      if (Date.now() - lastRefresh < 60_000) return;
      lastRefresh = Date.now();
      void loadNotifications();
    };

    const handleVisibilityChange =
      () => {
        if (
          document.visibilityState ===
          "visible"
        ) {
          refresh();
        }
      };

    window.addEventListener(
      "focus",
      refresh,
    );

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange,
    );

    return () => {
      window.removeEventListener(
        "focus",
        refresh,
      );

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange,
      );
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const updatePosition = () => {
      const trigger =
        triggerRef.current;

      if (!trigger) {
        return;
      }

      const rect =
        trigger.getBoundingClientRect();

      const popupWidth = Math.min(
        380,
        window.innerWidth - 24,
      );

      if (isArabic) {
        const right =
          window.innerWidth -
          rect.right;

        setPortalPosition({
          top: rect.bottom + 8,
          right: Math.max(
            12,
            Math.min(
              right,
              window.innerWidth -
                popupWidth -
                12,
            ),
          ),
        });
      } else {
        setPortalPosition({
          top: rect.bottom + 8,
          left: Math.max(
            12,
            Math.min(
              rect.left,
              window.innerWidth -
                popupWidth -
                12,
            ),
          ),
        });
      }
    };

    updatePosition();

    window.addEventListener(
      "resize",
      updatePosition,
    );

    window.addEventListener(
      "scroll",
      updatePosition,
      true,
    );

    return () => {
      window.removeEventListener(
        "resize",
        updatePosition,
      );

      window.removeEventListener(
        "scroll",
        updatePosition,
        true,
      );
    };
  }, [open, isArabic]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const closeOnOutsideClick = (
      event: MouseEvent,
    ) => {
      const target =
        event.target as Node;

      const clickedTrigger =
        containerRef.current?.contains(
          target,
        );

      const clickedPopup =
        popupRef.current?.contains(
          target,
        );

      if (
        !clickedTrigger &&
        !clickedPopup
      ) {
        setOpen(false);
      }
    };

    document.addEventListener(
      "mousedown",
      closeOnOutsideClick,
    );

    return () => {
      document.removeEventListener(
        "mousedown",
        closeOnOutsideClick,
      );
    };
  }, [open]);

  const markAsRead = async (
    notificationId: string,
  ): Promise<boolean> => {
    const supabase =
      createClient();

    const {
      data,
      error: rpcError,
    } = await supabase.rpc(
      "mark_my_notification_read",
      {
        p_notification_id:
          notificationId,
      },
    );

    if (rpcError) {
      console.error(
        "Failed to mark notification as read:",
        rpcError,
      );

      setError(
        rpcError.message,
      );

      return false;
    }

    if (data !== true) {
      setError(
        text.updateError,
      );

      return false;
    }

    setNotifications(
      (current) =>
        current.map((item) =>
          item.notificationId === notificationId
            ? { ...item, isRead: true }
            : item,
        ),
    );

    return true;
  };

  const openNotification = async (
    notification: DisplayNotification,
  ) => {
    if (actionPending) {
      return;
    }

    setActionPending(true);
    setError("");

    // لو مقروءة بالفعل نفتحها على طول.
    const marked = notification.isRead
      ? true
      : await markAsRead(
          notification.notificationId,
        );

    setActionPending(false);

    if (!marked) {
      return;
    }

    setOpen(false);

    // إشعار بيفتح صورة عرض منبثق (?offer=<id>): لو الشاشة موجودة في الصفحة دي نفتحها مكانها.
    const offerId = offerIdFromUrl(notification.actionUrl);
    if (offerId && offersScreenAvailable()) {
      openOffersScreen(offerId);
      return;
    }

    // روابط برة صفحات المنصة (زي تذكير «أكمل اشتراكك» اللي بيحوّل للواتساب): تنقّل كامل مش router.push.
    if (notification.actionUrl && /^(https?:\/\/|\/api\/)/i.test(notification.actionUrl)) {
      window.location.assign(notification.actionUrl);
      return;
    }

    if (notification.actionUrl) {
      /*
       * Do not refresh immediately after navigation.
       * Refreshing the current route can finish before
       * router.push(), so the notification disappears
       * without opening its target page.
       */
      router.push(
        notification.actionUrl,
      );
    }
  };

  const markAllAsRead =
    async () => {
      if (
        unseenCount === 0 ||
        actionPending
      ) {
        return;
      }

      setActionPending(true);
      setError("");

      const supabase =
        createClient();

      const {
        data,
        error: rpcError,
      } = await supabase.rpc(
        "mark_all_my_notifications_read",
      );

      if (rpcError) {
        console.error(
          "Failed to mark all notifications as read:",
          rpcError,
        );

        setError(
          rpcError.message,
        );

        setActionPending(false);

        return;
      }

      if (
        typeof data !== "number"
      ) {
        setError(
          text.updateError,
        );

        setActionPending(false);

        return;
      }

      setNotifications((current) =>
        current.map((item) => ({ ...item, isRead: true })),
      );
      setActionPending(false);
    };

  // فتح القائمة = الطالب شاف الإشعارات: تتحول لمقروءة تلقائيًا وتفضل في القائمة.
  useEffect(() => {
    if (!open || loading) return;
    const fresh = notifications
      .filter((item) => !item.isRead)
      .map((item) => item.notificationId);
    if (fresh.length === 0) return;

    setSeenIds((current) => [...current, ...fresh]);
    setNotifications((current) =>
      current.map((item) =>
        fresh.includes(item.notificationId) ? { ...item, isRead: true } : item,
      ),
    );

    const supabase = createClient();
    void Promise.all(
      fresh.map((id) =>
        supabase.rpc("mark_my_notification_read", {
          p_notification_id: id,
        }),
      ),
    ).then((results) => {
      const failed = results.find((r) => r.error);
      if (failed?.error) {
        console.error("Failed to auto-mark notifications as read:", failed.error);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loading, notifications]);

  // لما القائمة تتقفل: الإشعارات تفضل موجودة بس بشكل «مقروء».
  useEffect(() => {
    if (open || seenIds.length === 0) return;
    setSeenIds([]);
  }, [open, seenIds]);

  /* العداد على الجرس: الإشعارات اللي لسه ما اتقرأتش. */
  const unseenCount = notifications.filter(
    (item) => !item.isRead,
  ).length;

  const notificationPopup = (
    <div
      ref={popupRef}
      dir={
        isArabic
          ? "rtl"
          : "ltr"
      }
      style={{
        top: portalPosition.top,
        ...(isArabic
          ? {
              right:
                portalPosition.right ??
                12,
            }
          : {
              left:
                portalPosition.left ??
                12,
            }),
      }}
      className="
        fixed
        z-[99999]
        w-[380px]
        max-w-[calc(100vw-24px)]
        overflow-hidden
        border
        border-[#DCE3EC]
        bg-white
        shadow-[0_25px_70px_rgba(7,21,46,0.22)]
      "
    >
      <div className="flex items-center justify-between bg-[#07152E] px-5 py-2 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#F7B548]/15 text-[#F7B548]">
            <BellRing
              size={16}
            />
          </div>

          <h2 className="text-[16px] font-black">
            {text.notifications}
          </h2>
        </div>

        <button
          type="button"
          onClick={() =>
            setOpen(false)
          }
          aria-label={
            text.close
          }
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
        >
          <X size={16} />
        </button>
      </div>

      {unseenCount >
        0 && (
        <div
          className={`flex border-b border-[#E7EBF0] px-4 py-2 ${
            isArabic
              ? "justify-end"
              : "justify-start"
          }`}
        >
          <button
            type="button"
            onClick={() =>
              void markAllAsRead()
            }
            disabled={
              actionPending
            }
            className="flex items-center gap-1.5 text-[10px] font-black text-[#B87808] transition hover:text-[#07152E] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Check
              size={13}
            />
            {text.markAll}
          </button>
        </div>
      )}

      <div className="max-h-[420px] overflow-y-auto p-3">
        {loading ? (
          <div className="flex min-h-[180px] items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#DCE3EC] border-t-[#F7B548]" />
          </div>
        ) : error ? (
          <div className="flex min-h-[180px] items-center justify-center px-6 text-center">
            <div>
              <p className="text-[11px] font-bold text-red-600">
                {
                  text.actionError
                }
              </p>

              <p className="mt-2 break-words text-[9px] text-slate-500">
                {error}
              </p>
            </div>
          </div>
        ) : notifications.length ===
          0 ? (
          <div className="flex min-h-[200px] flex-col items-center justify-center px-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F1F3F6] text-slate-400">
              <Bell
                size={22}
              />
            </div>

            <h3 className="mt-3 text-[14px] font-black text-[#07152E]">
              {text.empty}
            </h3>
          </div>
        ) : (
          <div className="space-y-2">
            {notifications.map(
              (item) => (
                <button
                  key={
                    item.notificationId
                  }
                  type="button"
                  disabled={
                    actionPending
                  }
                  onClick={() =>
                    void openNotification(
                      item,
                    )
                  }
                  className="block w-full disabled:cursor-wait disabled:opacity-70"
                >
                  <NotificationItem
                    item={
                      item
                    }
                    highlight={
                      !item.isRead ||
                      seenIds.includes(item.notificationId)
                    }
                    locale={
                      locale
                    }
                  />
                </button>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      ref={containerRef}
      dir={
        isArabic
          ? "rtl"
          : "ltr"
      }
      className="relative"
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          const nextOpen =
            !open;

          setOpen(
            nextOpen,
          );

          if (nextOpen) {
            void loadNotifications();
          }
        }}
        aria-label={
          text.center
        }
        aria-expanded={
          open
        }
        className="group flex h-16 items-center gap-3 rounded-full transition"
      >
        <span className="hidden text-[18px] font-black text-[#07152E] lg:block">
          {text.center}
        </span>

        <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-[#07152E] text-white shadow-md transition duration-300 group-hover:bg-[#F7B548] group-hover:text-[#07152E]">
          <Bell
            size={16}
          />

          {unseenCount >
            0 && (
            <span
              className={`absolute -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-red-500 px-1 text-[9px] font-black text-white ${
                isArabic
                  ? "-right-1"
                  : "-left-1"
              }`}
            >
              {unseenCount >
              99
                ? "99+"
                : unseenCount}
            </span>
          )}
        </span>
      </button>

      {open &&
      typeof document !==
        "undefined"
        ? createPortal(
            notificationPopup,
            document.body,
          )
        : null}
    </div>
  );
}

function NotificationItem({
  item,
  locale,
  highlight,
}: {
  item: DisplayNotification;
  locale: Locale;
  /* جديد (أو لسه متشاف دلوقتي): خلفية ذهبي ونقطة. المقروء القديم: أبيض هادي. */
  highlight: boolean;
}) {
  const isArabic =
    locale === "ar";

  return (
    <div
      className={`relative flex gap-3 rounded-[16px] border px-3 py-3 transition duration-200 ${
        highlight
          ? "border-[#F7B548]/45 bg-[#FFF9EC] shadow-[0_6px_18px_rgba(247,181,72,0.08)]"
          : "border-[#E7EBF0] bg-white hover:bg-slate-50"
      } ${
        isArabic
          ? "text-right"
          : "text-left"
      }`}
    >
      {highlight ? (
        <span
          className={`absolute top-2 h-2 w-2 rounded-full bg-[#F7B548] ${
            isArabic
              ? "right-2"
              : "left-2"
          }`}
        />
      ) : null}

      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          highlight ? "bg-[#F7B548] text-[#07152E]" : "bg-slate-100 text-slate-500"
        }`}
      >
        <NotificationIcon
          type={item.type}
        />
      </div>

      <div className="min-w-0 flex-1">
        <h3 className={`line-clamp-1 text-[12px] font-black ${highlight ? "text-[#07152E]" : "text-slate-600"}`}>
          {item.title}
        </h3>

        <p className="mt-1 line-clamp-2 text-[10px] font-medium leading-5 text-slate-500">
          {item.body}
        </p>

        <p className={`mt-1.5 text-[9px] font-bold ${highlight ? "text-[#B87808]" : "text-slate-400"}`}>
          {formatNotificationDate(
            item.createdAt,
            locale,
          )}
        </p>
      </div>
    </div>
  );
}

function NotificationIcon({
  type,
}: {
  type: string;
}) {
  if (
    type === "journey" ||
    type ===
      "journey_available" ||
    type ===
      "journey_update"
  ) {
    return (
      <Rocket size={18} />
    );
  }

  if (type === "gift") {
    return (
      <Gift size={18} />
    );
  }

  if (
    type ===
      "free_session" ||
    type ===
      "new_content" ||
    type ===
      "live_session"
  ) {
    return (
      <PlayCircle
        size={18}
      />
    );
  }

  return (
    <Megaphone size={18} />
  );
}

function formatNotificationDate(
  dateValue: string,
  locale: Locale,
) {
  const date =
    new Date(dateValue);

  return new Intl.DateTimeFormat(
    locale === "ar"
      ? "ar-SA"
      : "en-US",
    {
      dateStyle: "medium",
      timeStyle: "short",
    },
  ).format(date);
}