// إثراء الوحدة 4 — نسخ الراصّة، طرق المرور، التراجعية، النجاعة، الملخّص والأخطاء الشائعة (ليس من الكتاب).
import { XP, XH, XREM, XNOTE, XTIP, XTABLE, XOL, XCS, TRACE, FIG, GROWTH, MC, TF, SHORT, CLASSIFY, ORDER, ADD, proved, stackOf } from "../dsl.mjs";

const st = (values, name = "st") => stackOf(name, "int", values);
const inMain = body => "public static void Main()\n{\n" + body.split("\n").map(l => (l ? "    " + l : l)).join("\n") + "\n}";

// ── الفئة من الداخل ───────────────────────────────────────────────────────────────────────────────────────────────────
const MY_STACK = (push = "        Temp.SetNext(Head);\n        Head = Temp;") => `
public class MyStack<T>
{
    private Node<T> Head;
    public MyStack()
    {
        this.Head = null;
    }
    public void Push(T x)
    {
        Node<T> Temp = new Node<T>(x);
${push}
    }
    public T Pop()
    {
        T x = Head.GetValue();
        Head = Head.GetNext();
        return x;
    }
}`;
const MY_NEW = "MyStack<int> s = new MyStack<int>();\n";

// ── نسخ مؤشّر ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const REFERENCE = inMain(`${st([8, 5], "s")}
Stack<int> t = s;
t.Pop();
Console.WriteLine(s);`);
const COPY_STACK = `
public static Stack<int> CopyStack(Stack<int> s1)
{
    Stack<int> s2 = new Stack<int>();
    while (!s1.IsEmpty())
        s2.Push(s1.Pop());
    Stack<int> s3 = new Stack<int>();
    while (!s2.IsEmpty())
    {
        s1.Push(s2.Top());
        s3.Push(s2.Pop());
    }
    return s3;
}`;
const EMPTY_IT = `
public static int CountAll(Stack<int> st)
{
    int count = 0;
    while (!st.IsEmpty())
    {
        st.Pop();
        count++;
    }
    return count;
}`;

// ── مرور مع إرجاع القيم ───────────────────────────────────────────────────────────────────────────────────────────────
const CONTAINS = `
public static bool Contains(Stack<int> st, int num)
{
    Stack<int> temp = new Stack<int>();
    bool found = false;
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        if (x == num)
            found = true;
        temp.Push(x);
    }
    while (!temp.IsEmpty())
        st.Push(temp.Pop());
    return found;
}`;
const CONTAINS_EARLY = `
public static bool Contains(Stack<int> st, int num)
{
    Stack<int> temp = new Stack<int>();
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        if (x == num)
            return true;
        temp.Push(x);
    }
    while (!temp.IsEmpty())
        st.Push(temp.Pop());
    return false;
}`;
const CONTAINS_RUN = (v, num) => st(v) + `\nConsole.WriteLine(Contains(st, ${num}));\nConsole.WriteLine(st);`;
const GET_BOTTOM = `
public static int GetBottom(Stack<int> st)
{
    Stack<int> temp = new Stack<int>();
    while (!st.IsEmpty())
        temp.Push(st.Pop());
    int bottom = temp.Top();
    while (!temp.IsEmpty())
        st.Push(temp.Pop());
    return bottom;
}`;
const BOTTOM_RUN = v => st(v) + "\nConsole.WriteLine(GetBottom(st));\nConsole.WriteLine(st);";

// ── النجاعة: برامج تعدّ عمليات الإخراج ─────────────────────────────────────────────────────────────────────────────────
const FILL = "    Stack<int> st = new Stack<int>();\n    for (int i = 1; i <= n; i++)\n        st.Push(i);\n    int pops = 0;\n";
const ONE_PASS = `
public static int OnePass(int n)
{
${FILL}    while (!st.IsEmpty())
    {
        st.Pop();
        pops++;
    }
    return pops;
}`;
const TWO_PASSES = `
public static int ThereAndBack(int n)
{
${FILL}    Stack<int> temp = new Stack<int>();
    while (!st.IsEmpty())
    {
        temp.Push(st.Pop());
        pops++;
    }
    while (!temp.IsEmpty())
    {
        st.Push(temp.Pop());
        pops++;
    }
    return pops;
}`;
const SORTING = `
public static int SortStack(int n)
{
${FILL}    Stack<int> res = new Stack<int>();
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        pops++;
        while (!res.IsEmpty() && res.Top() > x)
        {
            st.Push(res.Pop());
            pops++;
        }
        res.Push(x);
    }
    return pops;
}`;

// ── تراجعية ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const SUM_REC = `
public static int Sum(Stack<int> st)
{
    if (st.IsEmpty())
        return 0;
    int x = st.Pop();
    int sum = x + Sum(st);
    st.Push(x);
    return sum;
}`;
const SUM_REC_LOST = SUM_REC.replace("    st.Push(x);\n", "");
const SUM_RUN = v => st(v) + "\nConsole.WriteLine(Sum(st));\nConsole.WriteLine(st);";
const PRINT_REC = `
public static void PrintAll(Stack<int> st)
{
    if (st.IsEmpty())
        return;
    int x = st.Pop();
    PrintAll(st);
    Console.Write(x + " ");
    st.Push(x);
}`;

// ── أخطاء شائعة ───────────────────────────────────────────────────────────────────────────────────────────────────────
const TWO_POPS = `
public static int SumPositive(Stack<int> st)
{
    int sum = 0;
    while (!st.IsEmpty())
    {
        if (st.Pop() > 0)
            sum += st.Pop();
    }
    return sum;
}`;
const REACH = `
public static void PopUntil(Stack<int> st, int num)
{
    while (st.Top() != num)
        st.Pop();
}`;
const HALF_COPY = `
public static Stack<int> Copy(Stack<int> st)
{
    Stack<int> temp = new Stack<int>();
    while (!st.IsEmpty())
        temp.Push(st.Pop());
    return temp;
}`;
const ASSIGN = `
public static int Count(Stack<int> st)
{
    Stack<int> temp = CopyStack(st);
    int count = 0;
    while (!st.IsEmpty())
    {
        st.Pop();
        count++;
    }
    st = temp;
    return count;
}`;
const SHRINK = `
public static int Total(Stack<int> st)
{
    int sum = 0;
    for (int i = 0; i < GetSize(st); i++)
        sum += st.Pop();
    return sum;
}`;
const GET_SIZE = `
public static int GetSize(Stack<int> st)
{
    Stack<int> temp = CopyStack(st);
    int size = 0;
    while (!temp.IsEmpty())
    {
        size++;
        temp.Pop();
    }
    return size;
}`;
const PAIRS = `
public static int CountEqualPairs(Stack<int> st)
{
    int count = 0;
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        if (x == st.Top())
            count++;
    }
    return count;
}`;
const PAIRS_OK = PAIRS.replace("if (x == st.Top())", "if (!st.IsEmpty() && x == st.Top())");
const MIN_ZERO = `
public static int Smallest(Stack<int> st)
{
    int min = 0;
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        if (x < min)
            min = x;
    }
    return min;
}`;

export default [
  { in: [1, 1], after: "start", blocks: [
    ADD("d01", XREM("قبل أن تبدأ", "**في نهاية الوحدة ستعرف كيف:** (1) تتتبّع برنامجًا فيه راصّة وترسمها بعد كل أمر؛ (2) تكتب عملية تمرّ على راصّة وتعيدها كما كانت؛ (3) تشرح كيف تُبنى الراصّة من سلسلة خلايا؛ (4) تستعمل راصّة لفحص الأقواس؛ (5) تحدّد نجاعة عملية على راصّة. **تحتاج من قبل:** العمليات التراجعية (الوحدة 1)، درجة النجاعة (الوحدة 2)، سلسلة الخلايا (الوحدة 3).")),
  ] },

  { page: {
    num: 90, title: "`Push` و `Pop` من الداخل",
    objective: "أن تشرح كيف تغيّر `Push` و `Pop` المؤشّر `Head`، سطرًا بعد سطر.",
    keywords: ["Push", "Pop", "Head", "ترتيب الأوامر"],
    blocks: [
      XH("ثلاثة أسطر في كل عملية", 2),
      XTABLE(["السطر", "ماذا يحدث"], [
        ["`Node<T> Temp = new Node<T>(x);`", "نبني خلية جديدة، وما زالت خارج الراصّة."],
        ["`Temp.SetNext(Head);`", "الخلية الجديدة تشير إلى الرأس القديم."],
        ["`Head = Temp;`", "الخلية الجديدة تصير هي الرأس."],
      ], { caption: "العملية `Push`" }),
      XTABLE(["السطر", "ماذا يحدث"], [
        ["`T x = Head.GetValue();`", "نحفظ قيمة الرأس قبل أن نتركه."],
        ["`Head = Head.GetNext();`", "ينتقل الرأس إلى الخلية التالية."],
        ["`return x;`", "نعيد القيمة التي حفظناها."],
      ], { caption: "العملية `Pop`" }),
      TRACE({
        title: "داخل الراصّة: إدخال وإخراج", code: MY_STACK(), run: MY_NEW + "s.Push(5);\ns.Push(8);\nConsole.WriteLine(s.Pop());", input: "إدخال، إدخال، إخراج",
        given: "الأوامر: `s.Push(5);` ثم `s.Push(8);` ثم `s.Pop()`.", description: "سمّينا الفئة هنا `MyStack` حتى نرى ما يحدث داخلها. راقب المؤشّر `Head` في كل سطر.",
        cases: [{ label: "الخلية الأخيرة تخرج", run: MY_NEW + "s.Push(4);\nConsole.WriteLine(s.Pop());", given: "راصّة فيها قيمة واحدة. بعد `Pop` يصير `Head` هو `null`، أي أنّ الراصّة فارغة." }],
      }),
      XNOTE("لماذا كل عملية `O(1)`؟", "`Push` و `Pop` تغيّران الرأس فقط، ولا توجد فيهما حلقة. راصّة فيها مليون قيمة تحتاج إلى عدد الأسطر نفسه."),
      proved(MC("طالب بدّل ترتيب السطرين في `Push`: كتب أولًا `Head = Temp;` ثم `Temp.SetNext(Head);`. ماذا يحدث؟", ["لا فرق، لأنّ السطرين يُنفَّذان على كل حال", "الراصّة تصير مقلوبة", "*الخلية الجديدة تشير إلى نفسها، وتضيع كل القيم القديمة", "يظهر خطأ في الترجمة"], "بعد السطر الأول صار `Head` هو الخلية الجديدة نفسها. السطر الثاني يجعلها تشير إلى نفسها. لا يبقى مؤشّر إلى الرأس القديم، فلا شيء ينقلب: القيم القديمة ضاعت. والمترجم لا يكتشف ذلك.", { hints: ["ارسم خليتين. إلى أين يشير `Head` بعد السطر الأول؟"] }),
        { code: MY_STACK("        Head = Temp;\n        Temp.SetNext(Head);"), run: MY_NEW + "s.Push(5);\ns.Push(8);\nConsole.Write(s.Pop() + \" \" + s.Pop());", out: "8 8", loose: true }),
      TF("في الراصّة ثلاث قيم. العملية `Pop` تغيّر المؤشّر `Next` في الخلية الثانية.", false, "`Pop` تنقل `Head` فقط. لا يتغيّر أي مؤشّر داخل الخلايا."),
    ],
  }, in: 3 },

  { page: {
    num: 90, title: "الراصّة والتراجعية: تدريب",
    objective: "أن تتتبّع عملية تراجعية على راصّة، وأن تعرف متى تعود القيم إلى مكانها.",
    keywords: ["تراجعية", "مجموع", "إرجاع القيم", "ترتيب"],
    blocks: [
      XH("كل استدعاء يحمل قيمة واحدة", 2),
      XP("كومة كتب على طاولة، وصفّ من الأصدقاء. كل صديق يأخذ الكتاب العلوي وينادي الذي بعده. حين تفرغ الطاولة يعيد كل صديق كتابه، والأخير يعيد أولًا. فتعود الكومة كما كانت."),
      TRACE({
        title: "`Sum` التراجعية تعيد الراصّة كما كانت", code: SUM_REC, run: SUM_RUN([7, 5]), input: "`[7,5]`", given: "الراصّة `st = [7,5]`، والاستدعاء `Sum(st)`.",
        description: "راقب المتغيّر `x`: لكل استدعاء `x` خاص به. متى يُنفَّذ السطر `st.Push(x);`؟",
        cases: [{ label: "قيمة واحدة", run: SUM_RUN([4]), given: "الراصّة `st = [4]`." }, { label: "راصّة فارغة", run: SUM_RUN([]), given: "الراصّة `st` فارغة: شرط التوقّف يعمل فورًا." }],
      }),
      XTABLE(["الاستدعاء", "`x`", "الراصّة بعد الإخراج", "يعيد", "الراصّة بعد الإرجاع"], [
        ["الأول", "`7`", "`[5]`", "`7 + 5 = 12`", "`[7,5]`"],
        ["الثاني", "`5`", "`[]`", "`5 + 0 = 5`", "`[5]`"],
        ["الثالث", "لا يوجد", "`[]`", "`0`", "`[]`"],
      ], { caption: "ثلاثة استدعاءات للراصّة `[7,5]`" }),
      proved(MC("حذفنا السطر `st.Push(x);` من العملية `Sum`. ماذا يحدث للراصّة `[7,5]`؟", ["*المجموع صحيح، والراصّة تصير فارغة", "المجموع خاطئ، والراصّة تبقى كما كانت", "المجموع صحيح، والراصّة تصير مقلوبة", "العملية لا تتوقّف"], "المجموع يُحسب من `x`، وهو لا يتعلّق بهذا السطر. شرط التوقّف ما زال يعمل. لكن كل قيمة خرجت لم ترجع، فلا يبقى شيء."),
        { code: SUM_REC_LOST, run: st([7, 5]) + "\nint r = Sum(st);\nConsole.Write(r + \" \" + st);", out: "12 []", loose: true }),
      XH("قبل الاستدعاء أم بعده؟", 2),
      XCS(PRINT_REC),
      proved(SHORT("ماذا تطبع `PrintAll(st)` للراصّة `st = [1,2,3]`؟ اكتب الأعداد وبينها فراغ.", "3 2 1", "الطباعة تأتي بعد الاستدعاء التراجعي. لذلك القيمة التي في القاع تُطبع أولًا.", { hints: ["ما الذي يُنفَّذ أولًا: الطباعة أم الاستدعاء التالي؟", "أي استدعاء يصل إلى سطر الطباعة أولًا؟"] }),
        { code: PRINT_REC, run: st([1, 2, 3]) + "\nPrintAll(st);", out: "3 2 1 ", loose: true }),
      XNOTE("النجاعة", "لكل قيمة استدعاء واحد فيه إخراج واحد وإدخال واحد، فالنجاعة `O(n)`. لاحظ أيضًا: الاستدعاء الذي يجد الراصّة فارغة هو الاستدعاء رقم `n + 1`، وتحته في الذاكرة `n` استدعاءات تنتظر."),
    ],
  }, in: 4 },

  { lesson: { num: 90, title: "الراصّة: نسخ ومرور ونجاعة", pages: [
    {
      num: 91, title: "نسخ مؤشّر أم راصّة ثانية؟",
      objective: "أن تعرف لماذا لا ينسخ الأمر `t = s` الراصّة، ومتى تحتاج إلى `CopyStack`.",
      keywords: ["نسخ", "مرجع", "CopyStack", "بارامتر"],
      blocks: [
        XH("اسمان لراصّة واحدة", 2),
        XP("للجهاز نفسه يمكن أن يكون جهازا تحكّم. من يغيّر القناة بأحدهما يغيّرها للجميع. كذلك الأمر `t = s`: يعطي اسمًا ثانيًا **للراصّة نفسها**، ولا يبني راصّة جديدة."),
        TRACE({ title: "`t = s`: كم راصّة في الرسم؟", code: REFERENCE, description: "أخرجنا قيمة عن طريق `t`. انظر إلى `s` بعد هذا السطر." }),
        XTABLE(["", "`t = s`", "`t = CopyStack(s)`"], [["كم راصّة في الذاكرة؟", "واحدة", "اثنتان"], ["`t.Pop()` تغيّر `s`؟", "نعم", "لا"], ["عدد الخطوات", "`O(1)`", "`O(n)`"]]),
        XH("كذلك عند استدعاء عملية", 3),
        XP("حين نستدعي `CountAll(st)` تتلقّى العملية مؤشّرًا إلى الراصّة نفسها، لا نسخة عنها. لذلك كل `Pop` داخل العملية تُخرج قيمة من راصّة المستدعي."),
        XCS(EMPTY_IT),
        proved(MC("الراصّة `st = [6,2,9]`. نفّذنا `Stack<int> t = st;` ثم `CountAll(t);`. ماذا يطبع الآن `Console.WriteLine(st);`؟", ["`[6,2,9]`", "`[9,2,6]`", "`[2,9]`", "*`[]`"], "`t` و `st` اسمان للراصّة نفسها، والعملية أفرغتها. لا توجد نسخة تحفظ القيم، ولا ينقلب شيء لأنّ القيم لم تُنقل. `[2,9]` تصحّ لو أخرجنا قيمة واحدة فقط.", { hints: ["كم مرة كُتب `new` في الأمرين؟"] }),
          { code: EMPTY_IT, run: st([6, 2, 9]) + "\nStack<int> t = st;\nCountAll(t);\nConsole.Write(st);", out: "[]" }),
        proved(SHORT("وماذا يطبع `Console.WriteLine(st);` إذا كتبنا `Stack<int> t = CopyStack(st);` بدل `t = st`؟ اكتبه كما يُطبع، بلا فراغات.", "[6,2,9]", "العملية أفرغت النسخة `t` فقط."),
          { code: EMPTY_IT, lib: COPY_STACK, run: st([6, 2, 9]) + "\nStack<int> t = CopyStack(st);\nCountAll(t);\nConsole.Write(st);", out: "[6,2,9]" }),
      ],
    },
    {
      num: 92, title: "ثلاث طرق للمرور على الراصّة",
      objective: "أن تختار طريقة المرور بحسب المطلوب، وأن تعرف متى يجوز `return` داخل الحلقة.",
      keywords: ["مرور", "راصّة مساعدة", "إرجاع القيم", "return", "متغيّر منطقي"],
      blocks: [
        XH("ماذا يبقى في الراصّة؟", 2),
        XTABLE(["الطريقة", "هل تبقى الراصّة كما كانت؟", "هل يجوز `return` داخل الحلقة؟"], [
          ["نُخرج القيم ولا نحفظها", "لا، تفرغ", "نعم، لكن القيم التي خرجت تضيع"],
          ["نعمل على نسخة من `CopyStack`", "نعم", "نعم، لأنّ الأصل كامل"],
          ["ننقل إلى `temp` ثم نعيد", "نعم", "لا، حتى تنتهي حلقة الإرجاع"],
        ]),
        FIG("الطريقة الثالثة على `[6,4,2]`", [
          { kind: "stack", items: [6, 4, 2], label: "قبل: `st`" }, { kind: "stack", items: [2, 4, 6], label: "في الوسط: `temp`، والراصّة `st` فارغة" }, { kind: "stack", items: [6, 4, 2], label: "بعد: `st` كما كانت" },
        ]),
        XCS(`
          Stack<int> temp = new Stack<int>();
          while (!st.IsEmpty())
          {
              int x = st.Pop();
              // هنا الفحص أو الجمع
              temp.Push(x);
          }
          while (!temp.IsEmpty())
              st.Push(temp.Pop());
          // هنا فقط نكتب return`),
        XH("البحث مع إرجاع القيم", 3),
        TRACE({
          title: "`Contains`: نحفظ الجواب في متغيّر", code: CONTAINS, run: CONTAINS_RUN([9, 4, 7], 4), input: "موجودة في الوسط", given: "الراصّة `st = [9,4,7]`، والاستدعاء `Contains(st, 4)`.",
          description: "وجدنا القيمة في الدورة الثانية، لكنّ الحلقة تكمل. الجواب محفوظ في `found`.",
          cases: [{ label: "غير موجودة", run: CONTAINS_RUN([9, 4], 5), given: "الراصّة `st = [9,4]`، والاستدعاء `Contains(st, 5)`." }, { label: "راصّة فارغة", run: CONTAINS_RUN([], 5), given: "الراصّة `st` فارغة." }],
        }),
        XP("طالبة أرادت أن توفّر الوقت، فكتبت `return true;` فور أن وجدت القيمة:"),
        XCS(CONTAINS_EARLY),
        proved(MC("كيف تصير الراصّة `st = [9,4,7]` بعد الاستدعاء `Contains(st, 4)` للعملية التي كتبتها الطالبة؟", ["`[9,4,7]`", "*`[7]`", "`[4,7]`", "`[]`"], "خرجت 9 ثم 4، ثم انتهت العملية قبل حلقة الإرجاع. بقيت 7 فقط. القيمة 4 خرجت أيضًا قبل الفحص، لذلك لا تبقى في الراصّة.", { hints: ["كم مرة نُفّذ الأمر `st.Pop()`؟"] }),
          { code: CONTAINS_EARLY, run: st([9, 4, 7]) + "\nbool b = Contains(st, 4);\nConsole.Write(st);", out: "[7]" }),
        CLASSIFY("المطلوب في كل بند أن تبقى الراصّة كما كانت. هل الحل يحقّق ذلك؟", ["يحافظ عليها", "لا يحافظ عليها"], [["ننسخ بـ `CopyStack` ونُفرغ النسخة", 0], ["نكتب `t = st` ونُفرغ `t`", 1], ["ننقل كل القيم إلى `temp` ثم نعيدها", 0], ["ننقل كل القيم إلى `temp` ونعيد `temp` من العملية", 1]], "`t = st` ليست نسخة. ومن ينقل ولا يعيد القيم يترك الراصّة الأصلية فارغة."),
      ],
    },
    {
      num: 93, title: "كم نقلة نحتاج؟ الترتيب والقاع",
      objective: "أن تتوقّع ترتيب القيم بعد كل نقلة، وأن تصل إلى القيمة التي في القاع.",
      keywords: ["ترتيب", "قلب", "قاع الراصّة", "نقلة"],
      blocks: [
        XH("كل نقلة تقلب الترتيب", 2),
        FIG("ننقل `[5,3,1]` ثلاث مرات", [{ kind: "stack", items: [5, 3, 1], label: "البداية" }, { kind: "stack", items: [1, 3, 5], label: "نقلة واحدة: مقلوبة" }, { kind: "stack", items: [5, 3, 1], label: "نقلتان: كما كانت" }, { kind: "stack", items: [1, 3, 5], label: "ثلاث نقلات: مقلوبة" }]),
        XTIP("قاعدة سريعة", "عدد **زوجي** من النقلات يحفظ الترتيب. عدد **فردي** يقلبه. لذلك إرجاع القيم يحتاج إلى نقلتين، وقلب الراصّة نفسها يحتاج إلى ثلاث نقلات وراصّتين مساعدتين."),
        XH("الوصول إلى القاع", 2),
        XP("لا توجد عملية تعيد قيمة القاع. ننقل كل القيم إلى `temp`، فيصير القاع هو رأس `temp`. نقرأه، ثم نعيد القيم."),
        TRACE({
          title: "`GetBottom` خطوة بخطوة", code: GET_BOTTOM, run: BOTTOM_RUN([5, 3, 1]), input: "`[5,3,1]`", given: "الراصّة `st = [5,3,1]`، والاستدعاء `GetBottom(st)`. العملية تشترط ألا تكون الراصّة فارغة.",
          description: "بعد الحلقة الأولى انظر إلى رأس `temp`.", cases: [{ label: "قيمة واحدة", run: BOTTOM_RUN([8]), given: "الراصّة `st = [8]`: الرأس هو القاع." }],
        }),
        MC("لماذا نكتب `temp.Top()` في `GetBottom` ولا نكتب `temp.Pop()`؟", ["لأنّ `Pop` تعيد قيمة أخرى", "لأنّ `Top` أسرع", "*لأنّ `Pop` تُضيع قيمة القاع", "لأنّ `Pop` لا تعمل على راصّة مساعدة"], "العمليتان تعيدان القيمة نفسها ونجاعتهما `O(1)`. الفرق أنّ `Pop` تُخرج القيمة، فتضيع قيمة القاع من الراصّة الأصلية."),
        proved(SHORT("نقلنا `a = [2,4,6]` إلى راصّة فارغة `b`، ثم نقلنا `b` إلى راصّة فارغة `c`، ثم أدخلنا 8 إلى `c`. ماذا يطبع `Console.WriteLine(c);`؟ اكتبه بلا فراغات.", "[8,2,4,6]", "بعد نقلتين عاد الترتيب `[2,4,6]`، ثم دخلت 8 إلى الرأس.", { hints: ["اكتب محتوى `b` من الرأس بعد النقلة الأولى."] }),
          { code: inMain(st([2, 4, 6], "a") + "\nStack<int> b = new Stack<int>();\nStack<int> c = new Stack<int>();\nwhile (!a.IsEmpty())\n    b.Push(a.Pop());\nwhile (!b.IsEmpty())\n    c.Push(b.Pop());\nc.Push(8);\nConsole.Write(c);"), out: "[8,2,4,6]" }),
        ORDER("نريد إدخال القيمة `x` إلى قاع الراصّة `st`، وتبقى القيم الأخرى بترتيبها. رتّب الخطوات:", ["ننقل كل قيم `st` إلى `temp`", "نُدخل `x` إلى `st` وهي فارغة", "نعيد كل القيم من `temp` إلى `st`"], "القيمة التي تدخل راصّة فارغة تصير في القاع. لو أدخلناها قبل النقل أو بعد الإرجاع لصارت في الرأس."),
      ],
    },
    {
      num: 94, title: "نجاعة العمليات على الراصّة",
      objective: "أن تحدّد درجة نجاعة عملية على راصّة وتعلّل ذلك بعدد عمليات الإخراج.",
      keywords: ["نجاعة", "O(n)", "O(n²)", "عدد الإخراجات"],
      blocks: [
        XH("عُدّ كم مرة تخرج كل قيمة", 2),
        XP("كل عملية من عمليات الفئة هي `O(1)`، ما عدا `ToString`. لذلك نسأل: كم مرة تعمل الحلقة؟ وماذا يوجد داخلها؟"),
        XTABLE(["العملية", "النجاعة", "السبب"], [
          ["`CopyStack`", "`O(n)`", "كل قيمة تخرج مرتين: حلقتان متتاليتان."],
          ["`GetSize` مع `CopyStack`", "`O(n)`", "نسخ ثم مرور واحد على النسخة."],
          ["`Exists`", "`O(n)`", "حتى لو وُجدت القيمة في الرأس، النسخ نفسه يمرّ على كل القيم."],
          ["`IsBracketBalanced`", "`O(n)`", "هنا `n` هو طول النص: كل رمز يدخل الراصّة مرة على الأكثر ويخرج مرة على الأكثر."],
        ], { caption: "عمليات رأيتها حتى الآن، لراصّة فيها `n` قيم" }),
        GROWTH({
          title: "كم مرة نفّذنا `Pop`؟", what: "عدد عمليات الإخراج", ns: [2, 4, 8, 16, 32], description: "البرنامج الثالث يرتّب راصّة بمساعدة راصّة ثانية: قبل إدخال قيمة إلى الراصّة الثانية يعيد منها كل القيم الأكبر. المعطى هنا هو أسوأ حالة.",
          programs: [{ name: "مرور واحد", order: "O(n)", code: ONE_PASS }, { name: "نقل ثم إرجاع", order: "O(n)", code: TWO_PASSES }, { name: "ترتيب براصّة ثانية", order: "O(n²)", code: SORTING }],
          note: "النقل والإرجاع يضاعفان العدد، لكنّ الدرجة تبقى خطية. في الترتيب: حين يتضاعف `n` يصير العدد نحو أربعة أضعاف.",
        }),
        MC("عملية فيها حلقة تعمل `n` مرات، وفي كل دورة تستدعي `CopyStack` لراصّة فيها `n` قيم. ما درجة نجاعتها؟", ["`O(1)`", "`O(n)`", "`O(2n)`", "*`O(n²)`"], "الاستدعاء داخل الحلقة ليس خطوة واحدة: كل نسخ يحتاج إلى `O(n)`، وهو يتكرّر `n` مرات. `O(n)` يصحّ لو كان النسخ قبل الحلقة، لا داخلها."),
        XNOTE("احذر عملية مخفية داخل الحلقة", "الاستدعاء `GetSize(st)` يبدو أمرًا واحدًا، لكنه `O(n)`. إن كُتب داخل حلقة تعمل `n` مرات صار المجموع `O(n²)`. احسب الطول مرة واحدة قبل الحلقة واحفظه في متغيّر."),
        TF("عملية فيها حلقتان متتاليتان، وكل واحدة تمرّ على الراصّة كلها، نجاعتها `O(n²)`.", false, "الحلقتان متتاليتان لا متداخلتان: `n + n = 2n`، أي `O(n)`."),
      ],
    },
  ] } },

  { in: [5, 1], after: "b30", blocks: [
    ADD("d01", XNOTE("هل بقيت الراصّة الأصلية؟", "في `Pineapple` نعم: الحلقة الثانية أعادت القيم. في `Grapes` و `Peach` لا: لا توجد حلقة إرجاع، فالراصّة التي أُعطيت للعملية تصير فارغة. اسأل نفسك هذا السؤال في كل تتبّع.")),
  ] },
  { in: [5, 2], after: "b15", blocks: [
    ADD("d01", XNOTE("شرط مسبق", "`Banana` تبدأ بالأمر `st.Top()`، لذلك تشترط ألا تكون الراصّة فارغة. مع راصّة فارغة يتوقّف البرنامج بخطأ `NullReferenceException`.")),
  ] },
  { in: [5, 4], after: "b19", blocks: [
    ADD("d01", XNOTE("ماذا يبقى في الراصّتين؟", "هذا الحل يُفرغ `s1` و `s2`. إن طُلب الحفاظ عليهما، نعمل على نسختين من `CopyStack`. النجاعة لا تتغيّر: `O(n + m)`، حيث `n` و `m` طولا الراصّتين.")),
  ] },

  { lesson: { num: 94, title: "ملخص الوحدة وأخطاء شائعة", pages: [
    {
      num: 91, title: "ملخص الوحدة",
      objective: "أن تراجع الراصّة وعملياتها في صفحة واحدة.",
      keywords: ["ملخص", "راصّة", "نجاعة", "LIFO"],
      blocks: [
        XH("الراصّة في سطور", 2),
        XOL([
          "**الراصّة:** مبنى يدخل ويخرج كل شيء فيه من الرأس. آخر من يدخل أول من يخرج (`LIFO`).",
          "**من الداخل:** سلسلة خلايا، والمؤشّر `Head` يشير إلى الرأس.",
          "**الشرط:** لا نستدعي `Pop` أو `Top` إلا إذا كانت الراصّة غير فارغة.",
          "**النقل:** نقلة واحدة تقلب الترتيب، ونقلتان تعيدانه.",
        ]),
        XTABLE(["العملية", "ما تفعله", "النجاعة"], [
          ["`Push(x)`", "تُدخل `x` إلى الرأس", "`O(1)`"],
          ["`Pop()`", "تُخرج قيمة الرأس وتعيدها", "`O(1)`"],
          ["`Top()`", "تعيد قيمة الرأس وتتركها", "`O(1)`"],
          ["`IsEmpty()`", "هل الراصّة فارغة؟", "`O(1)`"],
          ["`ToString()`", "نص فيه كل القيم من الرأس", "`O(n)`"],
          ["`CopyStack(s)`", "عملية خارجية: تبني نسخة وتحافظ على الأصل", "`O(n)`"],
        ]),
        XTABLE(["كيف أعرف؟", "ماذا أفعل"], [
          ["كُتب في السؤال «يجب الحفاظ على الراصّة»", "أعمل على نسخة، أو أنقل إلى `temp` ثم أعيد"],
          ["المطلوب جواب نعم أو لا مع الحفاظ على الراصّة", "أحفظ الجواب في متغيّر منطقي، وأكتب `return` بعد الإرجاع"],
          ["أحتاج إلى آخر شيء مرّ بي (قوس، صفحة، خطوة)", "أستعمل راصّة"],
        ]),
      ],
    },
    {
      num: 92, title: "أخطاء شائعة",
      objective: "أن تكتشف الأخطاء المتكرّرة في برامج الراصّة وتصحّحها.",
      keywords: ["أخطاء شائعة", "أين الخطأ", "NullReferenceException", "تصحيح"],
      blocks: [
        XH("خمسة أخطاء، ومعها التصحيح", 2),
        proved(XNOTE("1. `Pop` مرتين في دورة واحدة", "المطلوب مجموع القيم الموجبة. للراصّة `[5,3,8,1]` يعيد الكود الخاطئ 4 بدل 17: كل `Pop` تُخرج قيمة **جديدة**، فالقيمة التي فُحصت ليست التي جُمعت."),
          { code: TWO_POPS, run: st([5, 3, 8, 1]) + "\nConsole.Write(SumPositive(st));", out: "4", loose: true }),
        XCS(`
          // خطأ
          if (st.Pop() > 0)
              sum += st.Pop();

          // صحيح: نُخرج مرة واحدة ونحفظ القيمة
          int x = st.Pop();
          if (x > 0)
              sum += x;`),
        proved(XNOTE("2. ننسى أن الراصّة قد تفرغ", "نُخرج القيم حتى نصل إلى `num`. إن لم تكن `num` في الراصّة، تفرغ الراصّة وتتوقّف `Top` بخطأ `NullReferenceException`. فحص `IsEmpty` يأتي **أولًا** في الشرط."),
          { code: REACH, run: st([5, 3]) + "\nPopUntil(st, 9);", out: "", allowError: true, loose: true }),
        XCS(`
          // خطأ
          while (st.Top() != num)
              st.Pop();

          // صحيح
          while (!st.IsEmpty() && st.Top() != num)
              st.Pop();`),
        proved(XNOTE("3. نقلة واحدة ليست نسخة", "العملية تنقل `[1,2,3]` إلى `temp` وتعيدها. النتيجة `[3,2,1]`: مقلوبة. والأسوأ أنّ الراصّة الأصلية صارت فارغة."),
          { code: HALF_COPY, run: st([1, 2, 3]) + "\nStack<int> c = Copy(st);\nConsole.Write(c + \" \" + st);", out: "[3,2,1] []", loose: true }),
        XCS(`
          // خطأ
          while (!st.IsEmpty())
              temp.Push(st.Pop());
          return temp;

          // صحيح: نقلة ثانية تعيد القيم إلى الأصل وتبني النسخة
          Stack<int> copy = new Stack<int>();
          while (!st.IsEmpty())
              temp.Push(st.Pop());
          while (!temp.IsEmpty())
          {
              st.Push(temp.Top());
              copy.Push(temp.Pop());
          }
          return copy;`),
        proved(XNOTE("4. `st = temp` في نهاية العملية", "الأمر يغيّر المتغيّر المحلّي `st` فقط: صار يشير إلى راصّة أخرى. الراصّة عند المستدعي تبقى فارغة. للراصّة `[4,7]` تعيد العملية 2، ثم تُطبع الراصّة `[]`."),
          { code: ASSIGN, lib: COPY_STACK, run: st([4, 7]) + "\nint r = Count(st);\nConsole.Write(r + \" \" + st);", out: "2 []", loose: true }),
        XCS(`
          Stack<int> temp = CopyStack(st);

          // خطأ: نُفرغ الأصل
          while (!st.IsEmpty()) { st.Pop(); count++; }
          st = temp;

          // صحيح: نُفرغ النسخة ولا نمسّ الأصل
          while (!temp.IsEmpty()) { temp.Pop(); count++; }`),
        proved(XNOTE("5. الطول يصغر أثناء الحلقة", "نريد جمع 6 قيم، والشرط يحسب الطول من جديد في كل دورة. الطول ينزل و `i` يصعد، فيلتقيان في الوسط. للراصّة `[1,1,1,1,1,1]` النتيجة 3 بدل 6."),
          { code: SHRINK, lib: [GET_SIZE, COPY_STACK], run: st([1, 1, 1, 1, 1, 1]) + "\nConsole.Write(Total(st));", out: "3", loose: true }),
        XCS(`
          // خطأ
          for (int i = 0; i < GetSize(st); i++)
              sum += st.Pop();

          // صحيح
          while (!st.IsEmpty())
              sum += st.Pop();`),
        XH("أين الخطأ؟", 2),
        XCS(PAIRS),
        proved(MC("العملية تعدّ القيم التي تساوي القيمة التي تحتها مباشرة. متى تتوقّف بخطأ؟", ["فقط حين تكون الراصّة فارغة", "فقط حين لا توجد قيمتان متساويتان", "*لكل راصّة غير فارغة", "لا تتوقّف بخطأ أبدًا"], "بعد إخراج القيمة الأخيرة تفرغ الراصّة، ثم يُستدعى `st.Top()`. هذا يحدث لكل راصّة غير فارغة. الراصّة الفارغة لا تدخل الحلقة أصلًا. التصحيح: `if (!st.IsEmpty() && x == st.Top())`.", { hints: ["نفّذ العملية على راصّة فيها قيمة واحدة."] }),
          { code: PAIRS, run: st([5, 5]) + "\nConsole.Write(CountEqualPairs(st));", out: "", allowError: true, loose: true }),
        XCS(MIN_ZERO),
        proved(SHORT("العملية `Smallest` تبحث عن أصغر قيمة. ماذا تعيد للراصّة `[7,3,5]`؟", "0", "كل القيم أكبر من 0، فلا يتغيّر `min` أبدًا. التصحيح: نبدأ من قيمة موجودة في الراصّة، `int min = st.Top();`. الآن تشترط العملية ألا تكون الراصّة فارغة.", { hints: ["ما قيمة `min` قبل الحلقة؟ وهل يتحقّق الشرط مرة واحدة؟"] }),
          { code: MIN_ZERO, run: st([7, 3, 5]) + "\nConsole.Write(Smallest(st));", out: "0" }),
        proved(TF("بعد إضافة الفحص `!st.IsEmpty()` إلى شرط `CountEqualPairs`، الاستدعاء للراصّة `[5,5,5]` يعيد 2.", true, "نقارن كل قيمة بالتي تحتها: زوجان متساويان. القيمة الأخيرة لا شيء تحتها."),
          { code: PAIRS_OK, run: st([5, 5, 5]) + "\nConsole.Write(CountEqualPairs(st));", out: "2", loose: true }),
      ],
    },
  ] } },
];
