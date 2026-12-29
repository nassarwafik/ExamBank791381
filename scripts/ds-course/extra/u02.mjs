// إثراء الوحدة 2 — تحليل النجاعة: منحنيات النموّ (ليس من الكتاب). الأعداد لا تُكتب باليد: كل برنامج يعدّ خطواته ويطبعها.
import { XP, XH, XNOTE, XTABLE, GROWTH, MC, SHORT, proved } from "../dsl.mjs";

const ONE = `
static int First(int n)
{
    int count = 1;   // قراءة خلية واحدة
    return count;
}`;
const LOG = `
static int Halves(int n)
{
    int count = 0;
    while (n > 1)
    {
        count++;
        n = n / 2;
    }
    return count;
}`;
const LINEAR = `
static int OneLoop(int n)
{
    int count = 0;
    for (int i = 0; i < n; i++)
        count++;
    return count;
}`;
const SQUARE = `
static int TwoLoops(int n)
{
    int count = 0;
    for (int i = 0; i < n; i++)
        for (int j = 0; j < n; j++)
            count++;
    return count;
}`;
const TRIANGLE = `
static int HalfSquare(int n)
{
    int count = 0;
    for (int i = 0; i < n; i++)
        for (int j = i + 1; j < n; j++)
            count++;
    return count;
}`;
const TWO_IN_ROW = `
static int LoopThenLoop(int n)
{
    int count = 0;
    for (int i = 0; i < n; i++)
        count++;
    for (int j = 0; j < n; j++)
        count++;
    return count;
}`;
const FIB_CALLS = `
static int FibCalls(int n)
{
    if (n <= 2)
        return 1;
    return 1 + FibCalls(n - 1) + FibCalls(n - 2);
}`;

export default [
  { page: {
    num: 90, title: "منحنيات النموّ: الأعداد تتكلّم",
    objective: "أن تقارن برامج بعدد خطواتها الفعلي، وأن تعرف درجة النجاعة من شكل نموّها.",
    keywords: ["منحنى", "نموّ", "مقارنة", "عدد الخطوات", "الوقت الحقيقي"],
    blocks: [
      XH("كم خطوة تزيد إذا كبر المعطى؟", 2),
      XP("تصوّر أنك تبحث عن اسم في دفتر أسماء. إن قرأت الأسماء واحدًا واحدًا، فدفتر أكبر بمرتين يحتاج وقتًا أطول بمرتين. وإن فتحت من الوسط كل مرة، فدفتر أكبر بمرتين يحتاج **خطوة واحدة** إضافية. درجة النجاعة تصف هذا النموّ."),
      GROWTH({
        title: "أربع درجات على رسم واحد", what: "عدد الخطوات", ns: [2, 4, 8, 16, 32, 64],
        description: "حرّك `n` واقرأ عدد خطوات كل برنامج. أخفِ المنحنى التربيعي لترى الفرق بين المنحنيات الأخرى.",
        programs: [{ name: "خلية واحدة", order: "O(1)", code: ONE }, { name: "تنصيف", order: "O(log n)", code: LOG }, { name: "حلقة واحدة", order: "O(n)", code: LINEAR }, { name: "حلقتان متداخلتان", order: "O(n²)", code: SQUARE }],
        note: "كل عدد هنا طبعه البرنامج نفسه بعد أن عدّ خطواته. افتح «البرامج التي عدّت» لتقرأها.",
      }),
      XTABLE(["عندما يتضاعف `n`", "درجة النجاعة", "مثال من المادة"], [["لا يتغيّر العدد", "`O(1)`", "`Top` و`Push` في الراصّة"], ["يزيد خطوة واحدة", "`O(log n)`", "البحث الثنائي"], ["يتضاعف", "`O(n)`", "المرور على سلسلة خلايا"], ["يصير 4 أضعاف", "`O(n²)`", "حلقتان متداخلتان على المصفوفة"]]),
      XH("حلقتان: متتاليتان أم متداخلتان؟", 2),
      GROWTH({
        title: "متتاليتان، ومتداخلتان، ونصف التداخل", what: "عدد الخطوات", ns: [2, 4, 8, 16, 32],
        programs: [{ name: "حلقة بعد حلقة", order: "O(n)", code: TWO_IN_ROW }, { name: "حلقة داخل حلقة", order: "O(n²)", code: SQUARE }, { name: "الداخلية تبدأ من `i + 1`", order: "O(n²)", code: TRIANGLE }],
        note: "المنحنى الثالث أقلّ من الثاني بنحو النصف، لكنه يتضاعف مثله نحو أربع مرات حين يتضاعف `n`. العامل الثابت لا يغيّر الدرجة.",
      }),
      proved(SHORT("كم خطوة تنفّذ `HalfSquare(10)`؟", "45", "`9 + 8 + … + 1 = 45`، أي `n * (n - 1) / 2`.", { hints: ["كم مرة تعمل الحلقة الداخلية حين `i = 0`؟ وحين `i = 1`؟"] }), { code: TRIANGLE, run: "Console.Write(HalfSquare(10));", out: "45" }),
      XH("استدعاءان في كل خطوة", 2),
      GROWTH({
        title: "عدد استدعاءات فيبوناتشي التراجعية", what: "عدد الاستدعاءات", ns: [4, 8, 12, 16, 20],
        programs: [{ name: "حلقة واحدة", order: "O(n)", code: LINEAR }, { name: "`Fib` التراجعية", order: "O(2ⁿ)", code: FIB_CALLS }],
        note: "`O(2ⁿ)` حدّ أعلى: العدد الحقيقي ينمو نحو 1.6 ضعف مع كل زيادة لـ `n` بواحد. حتى هكذا يصير الحساب غير عملي بسرعة.",
      }),
      XNOTE("عدد الخطوات ليس وقتًا بالثواني", "الوقت الحقيقي يتعلّق بالحاسوب وباللغة وبما يعمل معه. لذلك قد يكون برنامج `O(n)` أبطأ من برنامج `O(n²)` حين يكون `n` صغيرًا. عدد الخطوات يخبرنا **كيف** يكبر الوقت، وهذا ما يحسم حين يكبر المعطى."),
      MC("قِسنا برنامجًا: 100 خطوة عند `n = 10`، و400 خطوة عند `n = 20`، و1600 خطوة عند `n = 40`. ما درجة نجاعته على الأرجح؟", ["`O(n)`", "*`O(n²)`", "`O(log n)`", "`O(2ⁿ)`"], "في كل مرة تضاعف `n` صار العدد أربعة أضعاف، وهذه علامة النموّ التربيعي."),
    ],
  }, in: 4 },
];
