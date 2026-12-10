import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import Script from "next/script";

import Story2Projects from "@/components/landing/story2/Story2Projects";
import Story2Reviews, { type Story2Review } from "@/components/landing/story2/Story2Reviews";
import Story2SignupForm from "@/components/landing/story2/Story2SignupForm";
import { getHomeProjects } from "@/lib/projects/home-projects";

import "./story2.css";

/* صفحة هبوط إعلان القصة 2 «إيه اللي بيميز Masar Makers؟» — هدفها إنشاء حساب على المنصة. */

export const dynamic = "force-dynamic";

// Meta Pixel (نفس بيكسل صفحة Civil 3D): زيارة عند فتح الصفحة، و CompleteRegistration من الفورم بعد نجاح التسجيل.
const META_PIXEL_ID = "4537026766517408";

export const metadata: Metadata = {
  title: "إيه اللي بيميز Masar Makers؟ | صناع المسار",
  description:
    "كورسات حصرية لمهندسي الطرق، رحلات احتراف بمسار واضح ومشروع تطبيقي في كل محطة. سجّل حسابك وابدأ على منصة Masar Makers.",
  openGraph: {
    title: "إيه اللي بيميز Masar Makers؟",
    description: "لا تتعلم كورس فقط… ابنِ مسيرتك المهنية!",
    images: ["/images/paths/road-design.jpg"],
  },
};

// المشاريع المختارة بالترتيب: عبدالرحمن (2D→3D)، عماد (BIM بفيديو)، عماد (CSD البصرة بفيديو).
const PROJECT_IDS = [
  "29b00a85-cf02-4e64-a3fd-e9726f5774ef",
  "d53f4f2c-4b71-4140-8972-cb649fcb7bd7",
  "40879e9a-5ff1-4268-9fbd-af28c2a54328",
];

const COURSES = ["Civil 3D", "Civil Site Design", "Smart Project Deliverables", "Vehicle Tracking", "BIM Roads"];

const STOPS = [
  { name: "Civil 3D", icon: "civil3d.png", text: "تصميم الطريق من المسار والقطاعات لحد المخرجات." },
  { name: "Civil Site Design", icon: "csd.png", text: "تصميم أسرع للطرق والتقاطعات وتسوية الموقع." },
  { name: "Smart Project Deliverables", icon: "spd.png", text: "اللوحات والتفاصيل ومخرجات المشروع للتسليم." },
  { name: "Vehicle Tracking", icon: "vehicle-tracking.png", text: "حركة المركبات والدوارات ومواقف السيارات." },
  { name: "BIM Roads", icon: "bim-roads.png", text: "نموذج ثلاثي الأبعاد لشبكة الطرق المتكاملة." },
];

const GATES = [
  { cls: "blue", badge: "⚡ الأسرع", img: "oneday.jpg", title: "رحلة اليوم الواحد", text: "محاضرات وورش متخصصة تساعدك على اكتساب مهارة محددة أو حل مشكلة عملية في وقت قصير." },
  { cls: "gold feat", badge: "★ الأكثر طلبًا", img: "professional.jpg", title: "رحلة الاحتراف المتكاملة", text: "ابدأ من الصفر حتى الاحتراف عبر مسارات تدريبية متكاملة تشمل الكورسات والمشاريع والتطبيق العملي." },
  { cls: "green", badge: "🎁 مجاني", img: "free.jpg", title: "الرحلات المجانية", text: "استكشف المنصة وتعلم مجانًا من خلال محاضرات مجانية ومحتوى مفتوح لجميع المهندسين." },
];

// آراء حقيقية من تقييمات المتدربين المعروضة على الصفحة الرئيسية للمنصة.
const REVIEWS: Story2Review[] = [
  {
    name: "م. Ashraf Mohammed",
    tag: "Civil 3D · السعودية",
    text: "من أجمل ما يميز هذه الدورة أنها لم تكن مجرد شرح لأدوات البرنامج أو تعليمات لكيفية استخدامه، بل كانت تجربة تعليمية متكاملة.\n\nما يميز الدكتورة هو قدرتها على نقل المعرفة بطريقة تتجاوز الجانب التقني، فلم يقتصر المحتوى على كيفية العمل بالبرنامج، بل امتد إلى فهم المفاهيم الهندسية، ومنهجية العمل، وطريقة التفكير والتحليل، وربط الجانب النظري بالتطبيق العملي، والتعامل مع التحديات والمشكلات التي قد تواجهنا في سوق العمل.\nكما أن أسلوب الشرح، وتسلسل المعلومات، والاهتمام بإيصال الفكرة قبل شرح الأداة، يعكس حرصاً حقيقياً على بناء مهارة وفهم لدى المتدرب، وليس مجرد تعليمه تنفيذ الأوامر.\nكل الشكر والتقدير للدكتورة على هذا العطاء المميز، وعلى تقديم محتوى تعليمي يضيف قيمة حقيقية للمتدرب، ويمنحه ثقة أكبر في التطبيق والممارسة المهنية.\n\nدورة لا تعلمك فقط كيف تستخدم البرنامج، بل كيف تفهمه، وكيف تفكر، وكيف توظفه باحترافية في عملك.",
  },
  { name: "م. Hossam Tarek", tag: "Civil 3D · السعودية", text: "البدايه ممتازه محاضره مليئه بالمعلومات شرح للامانه منظم جدا مقارنه بحضور اكثر من كورس علي منصات اخري" },
  { name: "م. عبدالرحمن محمد طه", tag: "BIM Roads · السعودية", text: "الكورس كان ممتاز وفرق معايا جدًا في تطوير خبراتي. شكرًا للدكتورة على مجهودها الرائع في الشرح. المشروع ده من ثمار اللي اتعلمته." },
  { name: "م. عماد عباس مهدي العلي", tag: "Civil 3D · العراق", text: "سلام عليكم. بدون مبالغة شعرت بشغف كبير وتشوق عالي لكورس السيفل ثري دي من اول محاضرة للاحتراف ما شاء الله عليك دكتورة. كفيتي ووفيتي. اسال الله دوام التوفيق والنجاح." },
  { name: "م. Saad", tag: "Vehicle Tracking · السعودية", text: "بصراحة الكورس جدا ممتاز والشرح اكثر من رائع من دكتورة منى الواحد استفاد كتير من الكورس ربنا يجعله في ميزان حسناتكم 🌹💪💪" },
  { name: "م. عماد عباس مهدي العلي", tag: "CSD · العراق", text: "الشكر والتقدير الى الدكتوره منى على الاسلوب الواضح والسلس، وخاصة ان المعلومات توصل بشكل مبسط وسهل.\nكانت حريصه على الشرح خطوة خطوة وبادق التفاصيل، والاجابة على كل الاسئلة، واتمنى لها النجاح الدائم والتوفيق." },
];

function Gate({ g }: { g: (typeof GATES)[number] }) {
  return (
    <div className={`s2-gate ${g.cls}`}>
      <span className="s2-bdg">{g.badge}</span>
      <div className="s2-arch">
        <div className="fr" />
        <div className="op">
          <Image src={`/images/journeys/${g.img}`} alt={g.title} fill sizes="200px" />
        </div>
        <div className="col l" />
        <div className="col r" />
        <div className="cap l" />
        <div className="cap r" />
        <div className="base l" />
        <div className="base r" />
        <div className="th" />
      </div>
      <h3>{g.title}</h3>
      <p>{g.text}</p>
    </div>
  );
}

export default async function Story2Page() {
  let projects: Awaited<ReturnType<typeof getHomeProjects>> = [];
  try {
    const all = await getHomeProjects();
    projects = PROJECT_IDS.map((id) => all.find((p) => p.id === id)).filter(
      (p): p is (typeof all)[number] => Boolean(p),
    );
  } catch {
    projects = [];
  }

  return (
    <main className="s2" dir="rtl">
      <header className="s2-head">
        <div className="s2-wrap s2-head-in">
          <div className="s2-brand">
            Masar <b>Makers</b>
          </div>
          <div className="s2-side">
            <Link className="s2-go" href="/">
              انتقل للمنصة ←
            </Link>
            <Image src="/images/landing/story2/logo.webp" alt="شعار Masar Makers" width={46} height={46} priority />
          </div>
        </div>
      </header>

      <div className="s2-story">
        <div className="s2-wrap">
          <span className="s2-ep">الحلقة 2 · قصص استكشاف رحلاتنا التعليمية</span>
          <h1>
            إيه اللي بيميز <span className="s2-gold">Masar Makers</span> عن غيرها من منصات الكورسات التانية؟
          </h1>
          <ul className="s2-points">
            <li>
              <span>
                <b>كورسات حصرية ومهارات مش هتلاقيها في مكان تاني:</b>{" "}
                {COURSES.map((c, i) => (
                  <span key={c}>
                    {i ? " · " : ""}
                    <bdi>{c}</bdi>
                  </span>
                ))}
              </span>
            </li>
            <li>
              <span>
                <b>
                  كورس <bdi>Civil Site Design</bdi> حصري وبالعربي:
                </b>{" "}
                الجهة الوحيدة في الشرق الأوسط اللي بتقدمه وباللغة العربية، ومعاه نسخة مجانية من البرنامج لمدة 90 يوم،
                وشهادة معتمدة من الشركة المنتجة للبرنامج <bdi>Civil Survey Applications</bdi> والموزع المعتمد في الشرق
                الأوسط <bdi>Present Trade</bdi>، وعروض وخصومات حصرية للمشتركين عند شراء البرنامج.
              </span>
            </li>
            <li>
              <span>
                <b>بنحترم وقتك:</b> كل دقيقة في المحاضرة ليها قيمة، من غير حشو ولا تكرار.
              </span>
            </li>
            <li>
              <span>
                <b>خبرة عملية حقيقية:</b> تطبيق على شبكة طرق كاملة بمنهجية واضحة، من الأساسيات لحد الاحتراف.
              </span>
            </li>
            <li>
              <span>
                <b>أكتر من طريقة للتعلم:</b> رحلات الاحتراف المتكاملة، ورحلات اليوم الواحد، والمحاضرات المجانية.
              </span>
            </li>
            <li>
              <span>
                <b>شهادات وبادجات ونقاط ومكافآت:</b> نقاط على مشروعك ورحلتك واستبيانك، وفرص أكتر في السحب الشهري.
              </span>
            </li>
            <li>
              <span>
                <b>مساعد المنصة:</b> اسأله عن الكورسات والمحتوى والأسعار وأنظمة الاشتراك، ويرشّحلك الرحلة المناسبة.
              </span>
            </li>
          </ul>
          <p className="s2-slogan">«لا تتعلم كورس فقط… ابنِ مسيرتك المهنية!»</p>
        </div>
      </div>

      <section className="s2-sec" id="signup">
        <div className="s2-wrap">
          <div className="s2-signup">
            <div className="s2-intro">
              <h2>
                سجّل حسابك
                <br />
                <span>وابدأ رحلتك على المنصة.</span>
              </h2>
              <ul>
                <li>محاضرات مجانية من كل كورس في مسار الطرق</li>
                <li>مساعد المنصة يرشّحلك تبدأ منين</li>
                <li>من غير أي بيانات دفع</li>
              </ul>
            </div>
            <Story2SignupForm />
          </div>
        </div>
      </section>

      <div className="s2-path">
        <Image src="/images/paths/road-design.jpg" alt="" fill sizes="100vw" className="s2-path-bg" />
        <div className="s2-path-shade" />
        <div className="s2-wrap s2-path-in">
          <h2>
            مسار <span>تصميم الطرق</span>
          </h2>
          <p className="s2-sub s2-sub-light">من أول تصميم الطريق لحد نموذج BIM للمشروع كله.</p>
          <div className="s2-road">
            <svg viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true">
              <path d="M30 40 C 160 40, 200 150, 300 150 S 450 40, 500 40 S 650 150, 700 150 S 850 40, 970 40" fill="none" stroke="#2b3d5e" strokeWidth="26" strokeLinecap="round" />
              <path d="M30 40 C 160 40, 200 150, 300 150 S 450 40, 500 40 S 650 150, 700 150 S 850 40, 970 40" fill="none" stroke="#F7B548" strokeWidth="3" strokeDasharray="16 14" />
            </svg>
            <div className="s2-stops">
              {STOPS.map((s) => (
                <div className="s2-stop" key={s.name}>
                  <div className="s2-pin">
                    <Image src={`/images/courses/icons/${s.icon}`} alt={s.name} width={46} height={46} />
                  </div>
                  <div className="s2-stop-tx">
                    <h3>{s.name}</h3>
                    <p>{s.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="s2-sec">
        <div className="s2-wrap">
          <h2 className="s2-h2">
            طرق <span className="s2-gold">التعلم</span>
          </h2>
          <p className="s2-sub">اختار الطريقة اللي تناسب وقتك وهدفك.</p>
          <div className="s2-gates">
            {GATES.map((g) => (
              <Gate key={g.title} g={g} />
            ))}
          </div>
        </div>
      </section>

      {projects.length ? (
        <section className="s2-sec s2-sec-tight">
          <div className="s2-wrap">
            <h2 className="s2-h2">
              بعض من <span className="s2-gold">قصص نجاح متدربينا</span>
            </h2>
            <p className="s2-sub">اضغط على أي مشروع تشوف تفاصيله وصوره والفيديو بتاعه.</p>
            <Story2Projects projects={projects} />
          </div>
        </section>
      ) : null}

      <section className="s2-sec s2-sec-tight">
        <div className="s2-wrap">
          <h2 className="s2-h2">
            بعض من <span className="s2-gold">آراء متدربينا</span>
          </h2>
          <p className="s2-sub">من تقييمات المتدربين على المنصة بعد الكورس.</p>
          <Story2Reviews reviews={REVIEWS} />
        </div>
      </section>

      <section className="s2-sec s2-sec-tight">
        <div className="s2-wrap">
          <div className="s2-signup">
            <div className="s2-intro">
              <h2>
                جاهز تبدأ؟
                <br />
                <span>سجّل حسابك على المنصة.</span>
              </h2>
              <p>أول محاضرة مستنياك أول ما تدخل، ومن غير أي بيانات دفع.</p>
            </div>
            <Story2SignupForm />
          </div>
        </div>
      </section>

      <Script id="s2-pixel" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${META_PIXEL_ID}');fbq('track','PageView');fbq('track','ViewContent',{content_name:'story2'});`}
      </Script>

      <footer className="s2-foot">
        <Link href="/" dir="ltr">
          www.masarmakers.com
        </Link>
        <br />© Masar Makers · صناع المسار
      </footer>
    </main>
  );
}
