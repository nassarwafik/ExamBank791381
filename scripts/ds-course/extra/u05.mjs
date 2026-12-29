// إثراء الوحدة 5 — طرق المرور على الدور، القلب بالتراجعية، النجاعة، الملخّص والأخطاء الشائعة (ليس من الكتاب).
import { XP, XH, XREM, XNOTE, XTIP, XTABLE, XOL, XCS, TRACE, FIG, GROWTH, MC, TF, CLASSIFY, SHORT, ADD, proved, queueOf } from "../dsl.mjs";

const LOSE = `
public static int SumAndEmpty(Queue<int> q)
{
    int sum = 0;
    while (!q.IsEmpty())
        sum += q.Remove();
    return sum;
}`;
const RESTORE = `
public static int SumAndRestore(Queue<int> q)
{
    Queue<int> Temp = new Queue<int>();
    int sum = 0;
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        sum += x;
        Temp.Insert(x);
    }
    while (!Temp.IsEmpty())
        q.Insert(Temp.Remove());
    return sum;
}`;
const ROTATE = `
public static int SumByRotation(Queue<int> q, int size)
{
    int sum = 0;
    for (int i = 0; i < size; i++)
    {
        int x = q.Remove();
        sum += x;
        q.Insert(x);
    }
    return sum;
}`;
const REFERENCE = `
public static void Main()
{
    Queue<int> Q1 = new Queue<int>();
    Q1.Insert(6);
    Q1.Insert(1);
    Queue<int> Q2 = Q1;
    Q2.Remove();
    Console.WriteLine(Q1);
}`;
const run = (call, v, name = "q") => queueOf(name, "int", v) + "\nConsole.WriteLine(" + call + ");\nConsole.WriteLine(" + name + ");";

const qu = (values, name = "q") => queueOf(name, "int", values);
// ── البحث مع إرجاع القيم ───────────────────────────────────────────────────────────────────────────────────────────────
const CONTAINS = `
public static bool Contains(Queue<int> q, int num)
{
    Queue<int> temp = new Queue<int>();
    bool found = false;
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        if (x == num)
            found = true;
        temp.Insert(x);
    }
    while (!temp.IsEmpty())
        q.Insert(temp.Remove());
    return found;
}`;
const CONTAINS_RUN = (v, num) => qu(v) + `\nConsole.WriteLine(Contains(q, ${num}));\nConsole.WriteLine(q);`;

// ── القلب بالتراجعية ───────────────────────────────────────────────────────────────────────────────────────────────────
const REVERSE_REC = `
public static void Reverse(Queue<int> q)
{
    if (q.IsEmpty())
        return;
    int x = q.Remove();
    Reverse(q);
    q.Insert(x);
}`;
const REVERSE_RUN = v => qu(v) + "\nReverse(q);\nConsole.WriteLine(q);";
const SUM_REC = `
public static int Sum(Queue<int> q)
{
    if (q.IsEmpty())
        return 0;
    int x = q.Remove();
    int sum = x + Sum(q);
    q.Insert(x);
    return sum;
}`;

// ── النجاعة: برامج تعدّ عمليات الإخراج ─────────────────────────────────────────────────────────────────────────────────
const FILL = "    Queue<int> q = new Queue<int>();\n    for (int i = 1; i <= n; i++)\n        q.Insert(i);\n    int removes = 0;\n";
const ONE_PASS = `
public static int OnePass(int n)
{
${FILL}    while (!q.IsEmpty())
    {
        q.Remove();
        removes++;
    }
    return removes;
}`;
const THREE_STEPS = `
public static int CountingGame(int n)
{
${FILL}    while (!q.IsEmpty())
    {
        q.Insert(q.Remove());
        q.Insert(q.Remove());
        q.Remove();
        removes += 3;
    }
    return removes;
}`;
const ALL_TURNS = `
public static int AllTurns(int n)
{
${FILL}    for (int turn = 1; turn <= n; turn++)
    {
        for (int i = 1; i <= n; i++)
        {
            q.Insert(q.Remove());
            removes++;
        }
        q.Insert(q.Remove());
        removes++;
    }
    return removes;
}`;

// ── أخطاء شائعة ───────────────────────────────────────────────────────────────────────────────────────────────────────
const LAST_BAD = `
public static int CountEqualPairs(Queue<int> q)
{
    int count = 0;
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        if (x == q.Head())
            count++;
    }
    return count;
}`;
const STACK_HELPER = `
public static int Sum(Queue<int> q)
{
    Stack<int> temp = new Stack<int>();
    int sum = 0;
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        sum += x;
        temp.Push(x);
    }
    while (!temp.IsEmpty())
        q.Insert(temp.Pop());
    return sum;
}`;
const GET_SIZE = `
public static int GetSize(Queue<int> q)
{
    Queue<int> temp = new Queue<int>();
    int size = 0;
    while (!q.IsEmpty())
    {
        temp.Insert(q.Remove());
        size++;
    }
    while (!temp.IsEmpty())
        q.Insert(temp.Remove());
    return size;
}`;
const SHRINK = `
public static void RemoveOdd(Queue<int> q)
{
    for (int i = 0; i < GetSize(q); i++)
    {
        int x = q.Remove();
        if (x % 2 == 0)
            q.Insert(x);
    }
}`;
const MERGE_SHORT = `
public static Queue<int> Merge(Queue<int> q1, Queue<int> q2)
{
    Queue<int> res = new Queue<int>();
    while (!q1.IsEmpty() && !q2.IsEmpty())
    {
        if (q1.Head() < q2.Head())
            res.Insert(q1.Remove());
        else
            res.Insert(q2.Remove());
    }
    return res;
}`;
const TWO_REMOVES = `
public static int MaxValue(Queue<int> q)
{
    int max = q.Head();
    while (!q.IsEmpty())
    {
        if (q.Remove() > max)
            max = q.Remove();
    }
    return max;
}`;

export default [
  { in: [1, 1], after: "start", blocks: [
    ADD("d01", XREM("قبل أن تبدأ", "**في نهاية الوحدة ستعرف كيف:** (1) تتتبّع برنامجًا فيه دور وترسمه بعد كل أمر؛ (2) تختار طريقة مرور تحافظ على الدور؛ (3) تشرح لماذا يحتاج الدور إلى مؤشّرين؛ (4) تقلب دورًا بمساعدة راصّة؛ (5) تقرّر متى يناسبك دور ومتى تناسبك راصّة. **تحتاج من قبل:** سلسلة الخلايا (الوحدة 3)، والراصّة ونسخها بالعملية `CopyStack` (الوحدة 4)، ودرجة النجاعة (الوحدة 2).")),
  ] },
  { in: [4, 1], after: "end", blocks: [
    ADD("d01", XTIP("متى تفيدنا `Move`؟", "الطالب لم يكتب أوامر خاطئة. هذه هي بالضبط الطريقة التي **نحافظ** بها على دور: ننقل القيم إلى دور مساعد، ثم نعيدها بترتيبها. لا تصلح `Move` لقلب الدور، لكنها تصلح للحفاظ عليه.")),
  ] },
  { in: [5, 1], after: "b10", blocks: [
    ADD("d01", XP("هذا كود العملية المساعدة `Names`. لاحظ الحلقة الأخيرة: هي التي تعيد الزبائن إلى الدور.")),
    ADD("d02", XCS(`
      public static string Names(Queue<Customer> Q)
      {
          Queue<Customer> T = new Queue<Customer>();
          string s = "[";
          while (!Q.IsEmpty())
          {
              Customer c = Q.Remove();
              s += c.GetName();
              if (!Q.IsEmpty()) s += ",";
              T.Insert(c);
          }
          while (!T.IsEmpty())
              Q.Insert(T.Remove());
          return s + "]";
      }`)),
  ] },
  { in: [6, 1], after: "b28", blocks: [
    ADD("d01", XNOTE("ماذا يبقى في `q1` و `q2`؟", "`Watermelon` تُفرغ الدورين المعطيين. إن طُلب الحفاظ عليهما، نعمل على نسختين من `CopyQueue`. النجاعة تبقى `O(n + m)`، حيث `n` و `m` طولا الدورين.")),
  ] },
  { in: [6, 2], after: "b16", blocks: [
    ADD("d01", XNOTE("شرط مسبق", "`Banana` تبدأ بالأمر `q.Head()`، لذلك تشترط ألا يكون الدور فارغًا.")),
  ] },

  { page: {
    num: 90, title: "القلب بالتراجعية: الدور ليس كالراصّة",
    objective: "أن ترى كيف تقلب الراصّة ترتيب الدور، وأن تفهم لماذا تقلب العملية التراجعية الدور ولا تقلب الراصّة.",
    keywords: ["قلب الدور", "تراجعية", "راصّة", "Reverse"],
    blocks: [
      XH("لماذا تقلب الراصّة ترتيب الدور؟", 2),
      FIG("ثلاث صور من `ReverseQueue`", [
        { kind: "queue", items: [1, 2, 3], label: "قبل: الدور، والرأس 1" },
        { kind: "stack", items: [3, 2, 1], label: "في الوسط: كل القيم في الراصّة. آخر من دخل هو 3، فهو الرأس" },
        { kind: "queue", items: [3, 2, 1], label: "بعد: 3 خرجت أولًا من الراصّة، فدخلت أولًا إلى الدور" },
      ]),
      XH("قلب بلا راصّة", 2),
      XP("يمكن أن نقلب الدور بعملية تراجعية. كل استدعاء يحفظ قيمة واحدة في `x`، والاستدعاءات نفسها تتراكم كراصّة: آخر استدعاء بدأ هو أول من ينتهي."),
      TRACE({
        title: "`Reverse` التراجعية", code: REVERSE_REC, run: REVERSE_RUN([7, 9, 4]), input: "`[7,9,4]`", given: "الدور `q = [7,9,4]`، والاستدعاء `Reverse(q)`.", description: "أي قيمة تعود إلى الدور أولًا؟ توقّع قبل أن تضغط.",
        cases: [{ label: "قيمة واحدة", run: REVERSE_RUN([5]), given: "الدور `q = [5]`." }, { label: "دور فارغ", run: REVERSE_RUN([]), given: "الدور `q` فارغ: شرط التوقّف يعمل فورًا." }],
      }),
      XTABLE(["", "راصّة: `Pop` ثم استدعاء ثم `Push`", "دور: `Remove` ثم استدعاء ثم `Insert`"], [
        ["أول قيمة ترجع", "قيمة القاع", "القيمة التي كانت في النهاية"],
        ["إلى أين ترجع القيمة؟", "إلى الرأس، فوق ما رجع قبلها", "إلى النهاية، خلف ما رجع قبلها"],
        ["النتيجة", "المبنى كما كان", "المبنى مقلوب"],
      ], { caption: "الأوامر نفسها، ونتيجة مختلفة" }),
      XP("طالبة كتبت مجموع قيم الدور على نمط العملية التي عرفتها للراصّة:"),
      XCS(SUM_REC),
      proved(MC("الدور `q = [1,2,3]`. ماذا تعيد `Sum(q)`، وكيف يصير الدور؟", ["تعيد 6، والدور `[1,2,3]`", "*تعيد 6، والدور `[3,2,1]`", "تعيد 6، والدور `[]`", "تعيد 3، والدور `[3,2,1]`"], "المجموع صحيح. كل قيمة ترجع، فالدور ليس فارغًا. لكن 3 ترجع أولًا ثم 2 ثم 1، وكل واحدة تدخل إلى النهاية. هذه العملية تحافظ على راصّة ولا تحافظ على دور.", { hints: ["أي استدعاء يصل أولًا إلى السطر `q.Insert(x);`؟"] }),
        { code: SUM_REC, run: qu([1, 2, 3]) + "\nint r = Sum(q);\nConsole.Write(r + \" \" + q);", out: "6 [3,2,1]", loose: true }),
      MC("نقلنا السطر `q.Insert(x);` في `Reverse` إلى ما قبل الاستدعاء `Reverse(q);`. ماذا يحدث لدور غير فارغ؟", ["الدور يبقى كما كان", "الدور يصير مقلوبًا كما في السابق", "الدور يصير فارغًا", "*الاستدعاءات لا تنتهي"], "القيمة تعود قبل الاستدعاء، فطول الدور لا ينقص أبدًا ولا نصل إلى شرط التوقّف. كل استدعاء ينقل الرأس إلى النهاية فقط، ثم يستدعي العملية على دور بالطول نفسه.", { hints: ["ما طول الدور في الاستدعاء الأول؟ وفي الثاني؟"] }),
      XNOTE("النجاعة", "الطريقتان `O(n)`. بالتراجعية كل قيمة تخرج مرة وتدخل مرة. مع الراصّة كل قيمة تخرج مرتين وتدخل مرتين، والدرجة لا تتغيّر. وكلتاهما تحتاج إلى مكان في الذاكرة لـ `n` قيم: في الراصّة، أو في الاستدعاءات المفتوحة."),
    ],
  }, in: 4 },

  { lesson: { num: 90, title: "المرور على الدور بأربع طرق", pages: [
    {
      num: 91, title: "من يفقد القيم ومن يحافظ عليها؟",
      objective: "أن تختار طريقة المرور المناسبة بحسب ما يُطلب: هل يجب أن يبقى الدور كما كان؟",
      keywords: ["مرور", "الحفاظ على الدور", "دور مساعد", "إرجاع القيم", "تدوير"],
      blocks: [
        XH("السؤال نفسه، أربع طرق", 2),
        XP("الدور لا يسمح لنا أن ننظر إلى القيم التي خلف الرأس. لنرى القيمة الثانية علينا أن نُخرج الأولى. لذلك كل مرور على الدور يُخرج القيم، والسؤال المهمّ: **ماذا نفعل بما أخرجناه؟**"),
        XH("الطريقة 1: مرور يُفرغ الدور", 3),
        TRACE({ title: "`SumAndEmpty`: القيم تضيع", code: LOSE, run: run("SumAndEmpty(q)", [4, 7, 2]), input: "`[4,7,2]`", given: "الدور `q = [4,7,2]`، والرأس هو 4.", description: "المجموع صحيح، لكن الدور فارغ في النهاية.", cases: [{ label: "دور فارغ", run: run("SumAndEmpty(q)", []), given: "الدور `q` فارغ: المجموع 0." }] }),
        XH("الطريقتان 2 و3: دور مساعد، ثم إرجاع القيم", 3),
        TRACE({ title: "`SumAndRestore`: نحفظ القيم ثم نعيدها", code: RESTORE, run: run("SumAndRestore(q)", [4, 7, 2]), input: "`[4,7,2]`", given: "الدور `q = [4,7,2]`، والرأس هو 4.", description: "الحلقة الأولى تنقل القيم إلى `Temp`، والثانية تعيدها. الترتيب محفوظ لأن الدور يُخرج القيم بترتيب دخولها.", cases: [{ label: "قيمة واحدة", run: run("SumAndRestore(q)", [5]), given: "الدور `q = [5]`." }] }),
        XH("الطريقة 4: التدوير، حين نعرف الطول", 3),
        TRACE({ title: "`SumByRotation`: كل قيمة تخرج وتعود إلى النهاية", code: ROTATE, run: run("SumByRotation(q, 3)", [4, 7, 2]), given: "الدور `q = [4,7,2]` وطوله 3.", description: "بعد عدد دورات يساوي الطول تمامًا يعود الرأس إلى مكانه. لا حاجة إلى دور مساعد." }),
        XTABLE(["الطريقة", "هل يبقى الدور كما كان؟", "ذاكرة إضافية", "متى تناسب؟"], [
          ["مرور يُفرغ الدور", "لا", "لا شيء", "عندما لا نحتاج الدور بعد ذلك"],
          ["دور مساعد", "لا، حتى نعيد القيم", "`n` قيم", "عندما نبني دورًا جديدًا (تصفية، تقسيم)"],
          ["دور مساعد ثم إرجاع القيم", "نعم", "`n` قيم", "عندما لا نعرف الطول"],
          ["التدوير", "نعم", "لا شيء", "عندما نعرف الطول `n`"],
        ]),
        XNOTE("النجاعة", "الطرق الأربع كلها `O(n)`: كل قيمة تدخل وتخرج عددًا ثابتًا من المرات. الفرق في الذاكرة وفي حال الدور عند النهاية، لا في درجة النجاعة."),
        CLASSIFY("كيف يبدو الدور الأصلي بعد انتهاء العملية؟", ["كما كان", "فارغ"], [["مرور يُخرج القيم ويجمعها فقط", 1], ["نقل إلى `Temp` ثم إرجاع", 0], ["تدوير بعدد دورات يساوي الطول", 0], ["نقل القيم إلى `Temp` بلا إرجاع", 1]], "ما لم نُدخل القيم من جديد إلى الدور الأصلي، يبقى فارغًا."),
        proved(SHORT("الدور `q = [1,2,3,4]` والرأس هو 1. نفّذنا التدوير `SumByRotation(q, 2)` بدل 4. ما محتوى الدور الآن؟ اكتبه من الرأس هكذا: `[1,2,3,4]`.", "[3,4,1,2]", "خرجت 1 ثم 2 وعادتا إلى النهاية. عدد دورات أقلّ من الطول يترك الدور مُزاحًا.", { hints: ["نفّذ دورة واحدة وارسم الدور بعدها."] }), { code: ROTATE, run: queueOf("q", "int", [1, 2, 3, 4]) + "\nint s = SumByRotation(q, 2);\nConsole.Write(q);", out: "[3,4,1,2]" }),
      ],
    },
    {
      num: 92, title: "نسخ الدور: مؤشّر ثانٍ أم دور ثانٍ؟",
      objective: "أن تميّز بين اسم ثانٍ للدور نفسه وبين نسخة مستقلّة.",
      keywords: ["نسخ الدور", "مرجع", "CopyQueue"],
      blocks: [
        XH("`Q2 = Q1` لا ينسخ الدور", 2),
        XP("الأمر `Q2 = Q1` يعطي اسمًا ثانيًا للدور نفسه. من يُخرج قيمة عن طريق `Q2` يُخرجها من `Q1` أيضًا. لنسخة مستقلّة نكتب `Q2 = CopyQueue(Q1)`، كما تعلّمنا في «بناء دور وطوله ونسخه»."),
        TRACE({ title: "`Q2 = Q1`: كم دورًا في الرسم؟", code: REFERENCE, description: "أخرجنا قيمة عن طريق `Q2`. انظر إلى `Q1` بعد هذا السطر." }),
        proved(MC("نفّذنا على الدور `Q1 = [3,8]`: `Queue<int> Q2 = Q1;` ثم `Q2.Insert(5);` ثم `Q1.Remove();`. ماذا يطبع `Console.WriteLine(Q2);`؟", ["`[3,8,5]`", "*`[8,5]`", "`[8]`", "`[3,8]`"], "الدور واحد، وله اسمان. دخلت 5 إلى نهايته وخرجت 3 من رأسه. `[3,8,5]` ينسى الإخراج عن طريق `Q1`، و `[8]` ينسى الإدخال عن طريق `Q2`، و `[3,8]` ينسى الأمرين.", { hints: ["ارسم دورًا واحدًا، واكتب بجانبه الاسمين."] }),
          { code: "public static void Main()\n{\n    Queue<int> Q1 = new Queue<int>();\n    Q1.Insert(3);\n    Q1.Insert(8);\n    Queue<int> Q2 = Q1;\n    Q2.Insert(5);\n    Q1.Remove();\n    Console.Write(Q2);\n}", out: "[8,5]" }),
      ],
    },
    {
      num: 93, title: "دور مساعد: القالب والجواب المبكّر",
      objective: "أن تكتب مرورًا يعيد الدور كما كان، وأن تعرف أين تضع `return`.",
      keywords: ["قالب", "دور مساعد", "return", "متغيّر منطقي"],
      blocks: [
        XH("ثلاث لحظات", 2),
        FIG("`q` و `temp` أثناء المرور على `[2,4,6]`", [
          { kind: "queue", items: [2, 4, 6], label: "قبل: `q`، والرأس 2" }, { kind: "queue", items: [6], label: "في الوسط: `q` بعد إخراج قيمتين" }, { kind: "queue", items: [2, 4], label: "في الوسط: `temp`" }, { kind: "queue", items: [2, 4, 6], label: "بعد: `q` كما كان، و `temp` فارغ" },
        ]),
        XCS(`
          Queue<int> temp = new Queue<int>();
          while (!q.IsEmpty())
          {
              int x = q.Remove();
              // هنا نفحص x أو نجمعه
              temp.Insert(x);
          }
          while (!temp.IsEmpty())
              q.Insert(temp.Remove());
          // هنا فقط نكتب return`),
        XTABLE(["الطريقة", "هل يجوز `return` داخل الحلقة؟"], [
          ["مرور على نسخة من `CopyQueue`", "نعم: الأصل كامل طوال الوقت"],
          ["دور مساعد ثم إرجاع", "لا: القيم موزّعة بين الدورين"],
          ["تدوير بعدد الطول", "لا: الرأس لم يرجع بعد إلى مكانه"],
        ], { caption: "إذا كان يجب الحفاظ على الدور" }),
        TRACE({
          title: "`Contains` تحفظ الجواب وتكمل", code: CONTAINS, run: CONTAINS_RUN([5, 8, 3], 8), input: "موجودة في الوسط", given: "الدور `q = [5,8,3]`، والاستدعاء `Contains(q, 8)`.", description: "متى يصير `found` هو `true`؟ ومتى تعود العملية؟",
          cases: [{ label: "غير موجودة", run: CONTAINS_RUN([5, 3], 8), given: "الدور `q = [5,3]`، والاستدعاء `Contains(q, 8)`." }, { label: "دور فارغ", run: CONTAINS_RUN([], 8), given: "الدور `q` فارغ." }],
        }),
        proved(SHORT("حذفنا المتغيّر `found` وكتبنا داخل الحلقة `if (x == num) return true;`. الدور `q = [5,8,3,1]`. ماذا يبقى في `q` بعد `Contains(q, 8)`؟ اكتبه من الرأس بلا فراغات.", "[3,1]", "خرجت 5 و8، ثم انتهت العملية قبل حلقة الإرجاع. حتى القيمة 8 خرجت من الدور.", { hints: ["كم قيمة خرجت قبل `return`؟"] }),
          { code: CONTAINS.replace("            found = true;", "            return true;").replace("    bool found = false;\n", "").replace("return found;", "return false;"), run: qu([5, 8, 3, 1]) + "\nbool b = Contains(q, 8);\nConsole.Write(q);", out: "[3,1]" }),
        proved(MC("ما الذي يجب أن نغيّره في `Contains` حتى تعيد كم مرة تظهر `num`، ويبقى الدور كما كان؟", ["نكتب `return count;` داخل الحلقة عند كل ظهور", "نحذف حلقة الإرجاع، لأنّ العدّاد يكفي", "*`found` يصير عدّادًا `count`، وكل ظهور يزيده بواحد", "نُدخل إلى `temp` فقط القيم التي تساوي `num`"], "المرور نفسه يصلح، ويتغيّر فقط ما نحفظه. `return` داخل الحلقة ينهي العملية عند أول ظهور ويترك قيمًا في `temp`. بلا حلقة الإرجاع يبقى الدور فارغًا. وإن أدخلنا إلى `temp` قيم `num` فقط تضيع القيم الأخرى."),
          { code: CONTAINS.replace("bool Contains", "int CountOf").replace("bool found = false;", "int count = 0;").replace("found = true;", "count++;").replace("return found;", "return count;"), run: qu([4, 7, 4]) + "\nint r = CountOf(q, 4);\nConsole.Write(r + \" \" + q);", out: "2 [4,7,4]", loose: true }),
      ],
    },
    {
      num: 94, title: "نجاعة العمليات على الدور",
      objective: "أن تحدّد نجاعة عملية على دور، وأن تنتبه إلى حلقة تدوير داخل حلقة.",
      keywords: ["نجاعة", "O(n)", "O(n²)", "تدوير"],
      blocks: [
        XH("كم مرة تخرج كل قيمة؟", 2),
        XTABLE(["العملية", "النجاعة", "السبب"], [
          ["`Insert`", "`O(1)`", "المؤشّر `Last` يوصلنا إلى النهاية مباشرة."],
          ["`Remove` و `Head`", "`O(1)`", "نعمل مع خلية الرأس فقط."],
          ["`CopyQueue`", "`O(n)`", "حلقتان متتاليتان، وكل قيمة تخرج مرتين."],
          ["`ReverseQueue`", "`O(n)`", "كل قيمة تدخل الراصّة مرة وتخرج منها مرة."],
          ["`ExpressCashier`", "`O(n)`", "مروران متتاليان على الزبائن."],
          ["حلقة تعمل `n` مرات، وفي كل دورة تدوير كامل", "`O(n²)`", "`n` دورات، وفي كل واحدة `n` عمليات إخراج."],
        ], { caption: "دور فيه `n` قيم" }),
        GROWTH({
          title: "كم مرة نفّذنا `Remove`؟", what: "عدد عمليات الإخراج", ns: [2, 4, 8, 16, 32],
          programs: [{ name: "مرور واحد", order: "O(n)", code: ONE_PASS }, { name: "تدوير مع k = 3", order: "O(n)", code: THREE_STEPS }, { name: "مرور كامل لكل إزاحة", order: "O(n²)", code: ALL_TURNS }],
          note: "حين يكون `k` عددًا ثابتًا مثل 3، فالدرجة `O(n)`. إذا كان `k` كبيرًا مثل `n`، تصير `O(n²)`.",
        }),
        XNOTE("ماذا لو لم يكن في الفئة المؤشّر `Last`؟", "كل `Insert` كانت ستمرّ على السلسلة كلها حتى تصل إلى النهاية، أي `O(n)`. وبناء دور فيه `n` قيم كان سيصير `O(n²)`."),
        MC("عملية فيها حلقة تعمل `n` مرات، وفي كل دورة تُخرج قيمة واحدة وتستدعي `GetSize(q)`. ما درجة نجاعتها؟", ["`O(n)`، لأنّ فيها حلقة واحدة فقط", "`O(1)`، لأنّ `Remove` هي `O(1)`", "*`O(n²)`، لأنّ `GetSize` نفسها تمرّ على الدور", "`O(log n)`، لأنّ الدور يصغر في كل دورة"], "الحلقة التي نراها واحدة، لكن داخل `GetSize` توجد حلقات أخرى. الدور يصغر بقيمة واحدة في كل دورة، والمجموع `n + (n-1) + … + 1` هو `O(n²)`.", { hints: ["ما نجاعة `GetSize` وحدها؟"] }),
        TF("نقل دور فيه `n` قيم إلى دور مساعد ثم إرجاعها نجاعته `O(n²)`، لأنّ فيه حلقتين.", false, "الحلقتان متتاليتان: `n + n = 2n`، أي `O(n)`."),
      ],
    },
  ] } },

  { lesson: { num: 94, title: "ملخص الوحدة وأخطاء شائعة", pages: [
    {
      num: 91, title: "ملخص الوحدة",
      objective: "أن تراجع الدور وعملياته في صفحة واحدة.",
      keywords: ["ملخص", "دور", "نجاعة", "FIFO"],
      blocks: [
        XH("الدور في سطور", 2),
        XOL([
          "**الدور:** مبنى ندخل إلى نهايته ونُخرج من رأسه. أول من يدخل أول من يخرج (`FIFO`).",
          "**من الداخل:** سلسلة خلايا بمؤشّرين: `First` إلى الرأس، و `Last` إلى النهاية.",
          "**الشرط:** لا نستدعي `Remove` أو `Head` إلا إذا كان الدور غير فارغ.",
          "**النقل:** من دور إلى دور يحفظ الترتيب. المرور عبر راصّة يقلبه.",
        ]),
        XTABLE(["العملية", "ما تفعله", "النجاعة"], [
          ["`Insert(x)`", "تُدخل `x` إلى النهاية", "`O(1)`"],
          ["`Remove()`", "تُخرج قيمة الرأس وتعيدها", "`O(1)`"],
          ["`Head()`", "تعيد قيمة الرأس وتتركها", "`O(1)`"],
          ["`IsEmpty()`", "هل الدور فارغ؟", "`O(1)`"],
          ["`ToString()`", "نص فيه كل القيم من الرأس", "`O(n)`"],
          ["`CopyQueue(q)`", "عملية خارجية: تبني نسخة وتحافظ على الأصل", "`O(n)`"],
        ]),
        XTABLE(["كيف أعرف؟", "ماذا أفعل"], [
          ["العمل بحسب ترتيب الوصول (زبائن، طباعة)", "أستعمل دورًا"],
          ["المطلوب ترتيب معكوس", "أستعين براصّة"],
          ["كُتب في السؤال «يجب الحفاظ على الدور»", "نسخة، أو دور مساعد ثم إرجاع، أو تدوير بعدد الطول"],
          ["قيمة خرجت ويجب أن تنتظر مرة أخرى", "أعيدها إلى النهاية بـ `Insert`"],
        ]),
      ],
    },
    {
      num: 92, title: "أخطاء شائعة",
      objective: "أن تكتشف الأخطاء المتكرّرة في برامج الدور وتصحّحها.",
      keywords: ["أخطاء شائعة", "أين الخطأ", "حلقة لا تنتهي", "تصحيح"],
      blocks: [
        XH("خمسة أخطاء، ومعها التصحيح", 2),
        proved(XNOTE("1. ننظر إلى الرأس بعد أن فرغ الدور", "نقارن كل قيمة بالتي بعدها. بعد إخراج القيمة الأخيرة لا يوجد رأس، فتتوقّف `Head` بخطأ `NullReferenceException`. هذا يحدث لكل دور غير فارغ."),
          { code: LAST_BAD, run: qu([4, 4]) + "\nConsole.Write(CountEqualPairs(q));", out: "", allowError: true, loose: true }),
        XCS(`
          int x = q.Remove();

          // خطأ
          if (x == q.Head())
              count++;

          // صحيح
          if (!q.IsEmpty() && x == q.Head())
              count++;`),
        XNOTE("2. تدوير بلا نهاية", "كل قيمة تخرج وتعود فورًا، فالدور لا يفرغ أبدًا والحلقة لا تنتهي. في التدوير نكرّر بعدد **الطول**، ونحسب الطول قبل الحلقة."),
        XCS(`
          // خطأ
          while (!q.IsEmpty())
              q.Insert(q.Remove());

          // صحيح
          int n = GetSize(q);
          for (int i = 0; i < n; i++)
              q.Insert(q.Remove());`),
        proved(XNOTE("3. راصّة مساعدة بدل دور مساعد", "نحسب المجموع ثم نعيد القيم. المجموع صحيح، لكن الدور `[1,2,3]` يصير `[3,2,1]`، لأنّ المرور عبر راصّة يقلب الترتيب."),
          { code: STACK_HELPER, run: qu([1, 2, 3]) + "\nint r = Sum(q);\nConsole.Write(r + \" \" + q);", out: "6 [3,2,1]", loose: true }),
        XCS(`
          // خطأ
          Stack<int> temp = new Stack<int>();

          // صحيح
          Queue<int> temp = new Queue<int>();`),
        proved(XNOTE("4. الطول يتغيّر أثناء الحلقة", "نحذف الأعداد الفردية بالتدوير، والشرط يحسب الطول من جديد في كل دورة. للدور `[1,3,5,7]` يبقى `[5,7]`: تتوقّف الحلقة قبل أن نرى كل القيم."),
          { code: SHRINK, lib: GET_SIZE, run: qu([1, 3, 5, 7]) + "\nRemoveOdd(q);\nConsole.Write(q);", out: "[5,7]", loose: true }),
        XCS(`
          // خطأ
          for (int i = 0; i < GetSize(q); i++)

          // صحيح: نحسب الطول مرة واحدة
          int n = GetSize(q);
          for (int i = 0; i < n; i++)`),
        proved(XNOTE("5. ننسى ما بقي في الدور الثاني", "في الدمج تتوقّف الحلقة حين يفرغ **أحد** الدورين. دمج `[1,2]` مع `[5,8,9]` يعطي `[1,2]` فقط، والقيم 5 و8 و9 تُنسى."),
          { code: MERGE_SHORT, run: qu([1, 2], "q1") + "\n" + qu([5, 8, 9], "q2") + "\nConsole.Write(Merge(q1, q2));", out: "[1,2]", loose: true }),
        XCS(`
          // نضيف بعد الحلقة الأولى، وقبل return
          while (!q1.IsEmpty())
              res.Insert(q1.Remove());
          while (!q2.IsEmpty())
              res.Insert(q2.Remove());`),
        XH("أين الخطأ؟", 2),
        XCS(TWO_REMOVES),
        proved(SHORT("المطلوب أكبر قيمة. ماذا تعيد `MaxValue` للدور `q = [3,9,4,1]`؟", "4", "تخرج 3 ولا تحقّق الشرط. تخرج 9 وتحقّقه، لكن الأمر التالي يُخرج 4 ويحفظها. التصحيح: `int x = q.Remove();` مرة واحدة، ثم نستعمل `x`.", { hints: ["كم `Remove` توجد في الدورة الواحدة؟", "أي قيمة تُحفظ في `max` بعد أن تحقّق 9 الشرط؟"] }),
          { code: TWO_REMOVES, run: qu([3, 9, 4, 1]) + "\nConsole.Write(MaxValue(q));", out: "4" }),
        proved(MC("ماذا يحدث في الاستدعاء `MaxValue(q)` للدور `q = [3,9]`؟", ["تعيد 9", "تعيد 3", "*يتوقّف البرنامج بخطأ", "الحلقة لا تنتهي"], "تخرج 3 ثم 9. القيمة 9 تحقّق الشرط، فتُستدعى `Remove` مرة أخرى على دور فارغ. الحلقة فحصت الدور مرة واحدة، وداخلها إخراجان."),
          { code: TWO_REMOVES, run: qu([3, 9]) + "\nConsole.Write(MaxValue(q));", out: "", allowError: true, loose: true }),
      ],
    },
  ] } },
];
