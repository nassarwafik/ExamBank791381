// بنك تمارين الوحدة 5 — الدور (أسئلة أصلية، ليست من الكتاب).
import { XP, XH, XCS, MC, SHORT, SOLUTION, BANK, EXERCISE, proved, queueOf } from "../dsl.mjs";

const qu = (values, name = "q") => queueOf(name, "int", values);
const show = "\nConsole.WriteLine(q);";
/** An edge case: its output lines are the answer (when there is one), then the queue or queues after the call. */
const T = (given, run, out) => {
  const [first, ...after] = out.split("\n");
  return { given, run, out: out + "\n", ...(after.length ? { result: "`" + first + "`، " + (after.length > 1 ? "وبعد العملية: " : "والدور بعدها ") + after.map(x => "`" + x + "`").join(" و ") } : {}) };
};
const RESTORE = "    while (!temp.IsEmpty())\n        q.Insert(temp.Remove());";
const COPY_QUEUE = `
public static Queue<int> CopyQueue(Queue<int> Q1)
{
    Queue<int> Q2 = new Queue<int>();
    while (!Q1.IsEmpty())
        Q2.Insert(Q1.Remove());
    Queue<int> Q3 = new Queue<int>();
    while (!Q2.IsEmpty())
    {
        Q1.Insert(Q2.Head());
        Q3.Insert(Q2.Remove());
    }
    return Q3;
}`;

// ── مبتدئ ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const COUNT_EVEN = `
public static int CountEven(Queue<int> q)
{
    Queue<int> temp = new Queue<int>();
    int count = 0;
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        if (x % 2 == 0)
            count++;
        temp.Insert(x);
    }
${RESTORE}
    return count;
}`;
const COUNT_RUN = v => qu(v) + "\nConsole.WriteLine(CountEven(q));" + show;
const GET_LAST = `
public static int GetLast(Queue<int> q)
{
    Queue<int> temp = new Queue<int>();
    int last = q.Head();
    while (!q.IsEmpty())
    {
        last = q.Remove();
        temp.Insert(last);
    }
${RESTORE}
    return last;
}`;
const LAST_RUN = v => qu(v) + "\nConsole.WriteLine(GetLast(q));" + show;
const POSITION = `
public static int PositionOf(Queue<int> q, int x)
{
    Queue<int> temp = new Queue<int>();
    int place = 0;
    int result = -1;
    while (!q.IsEmpty())
    {
        int y = q.Remove();
        place++;
        if (y == x && result == -1)
            result = place;
        temp.Insert(y);
    }
${RESTORE}
    return result;
}`;
const POSITION_RUN = (v, x) => qu(v) + `\nConsole.WriteLine(PositionOf(q, ${x}));` + show;

// ── متوسط ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const REMOVE_NEGATIVE = `
public static void RemoveNegatives(Queue<int> q)
{
    Queue<int> temp = new Queue<int>();
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        if (x >= 0)
            temp.Insert(x);
    }
${RESTORE}
}`;
const REMOVE_ROTATE = `
public static void RemoveNegatives(Queue<int> q, int n)
{
    for (int i = 0; i < n; i++)
    {
        int x = q.Remove();
        if (x >= 0)
            q.Insert(x);
    }
}`;
const REMOVE_RUN = v => qu(v) + "\nRemoveNegatives(q);" + show;
const INSERT_AFTER = `
public static void InsertAfter(Queue<int> q, int x, int y)
{
    Queue<int> temp = new Queue<int>();
    while (!q.IsEmpty())
    {
        int current = q.Remove();
        temp.Insert(current);
        if (current == x)
            temp.Insert(y);
    }
${RESTORE}
}`;
const AFTER_RUN = (v, x, y) => qu(v) + `\nInsertAfter(q, ${x}, ${y});` + show;
const ABOVE = `
public static int CountAboveAverage(Queue<int> q)
{
    if (q.IsEmpty())
        return 0;
    Queue<int> temp = new Queue<int>();
    double sum = 0;
    int size = 0;
    while (!q.IsEmpty())
    {
        sum += q.Head();
        size++;
        temp.Insert(q.Remove());
    }
    double average = sum / size;
    int count = 0;
    while (!temp.IsEmpty())
    {
        int x = temp.Remove();
        if (x > average)
            count++;
        q.Insert(x);
    }
    return count;
}`;
const ABOVE_RUN = v => qu(v) + "\nConsole.WriteLine(CountAboveAverage(q));" + show;

// ── متقدّم ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const MERGE = `
public static Queue<int> MergeSorted(Queue<int> q1, Queue<int> q2)
{
    Queue<int> a = CopyQueue(q1);
    Queue<int> b = CopyQueue(q2);
    Queue<int> res = new Queue<int>();
    while (!a.IsEmpty() && !b.IsEmpty())
    {
        if (a.Head() <= b.Head())
            res.Insert(a.Remove());
        else
            res.Insert(b.Remove());
    }
    while (!a.IsEmpty())
        res.Insert(a.Remove());
    while (!b.IsEmpty())
        res.Insert(b.Remove());
    return res;
}`;
const MERGE_RUN = (a, b) => qu(a, "q1") + "\n" + qu(b, "q2") + "\nConsole.WriteLine(MergeSorted(q1, q2));\nConsole.WriteLine(q1);\nConsole.WriteLine(q2);";
const REVERSE_FIRST = `
public static void ReverseFirst(Queue<int> q, int k, int n)
{
    Stack<int> s = new Stack<int>();
    for (int i = 0; i < k; i++)
        s.Push(q.Remove());
    while (!s.IsEmpty())
        q.Insert(s.Pop());
    for (int i = 0; i < n - k; i++)
        q.Insert(q.Remove());
}`;
const FIRST_RUN = (v, k) => qu(v) + `\nReverseFirst(q, ${k}, ${v.length});` + show;
const ALTERNATING = `
public static bool IsAlternating(Queue<int> q)
{
    Queue<int> temp = new Queue<int>();
    bool ok = true;
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        if (!q.IsEmpty())
        {
            bool upDown = x > 0 && q.Head() < 0;
            bool downUp = x < 0 && q.Head() > 0;
            if (!upDown && !downUp)
                ok = false;
        }
        temp.Insert(x);
    }
${RESTORE}
    return ok;
}`;
const ALTERNATING_RUN = v => qu(v) + "\nConsole.WriteLine(IsAlternating(q));" + show;

// ── مستوى البجروت ─────────────────────────────────────────────────────────────────────────────────────────────────────
const JOB = `
public class Job
{
    private string name;
    private int minutes;
    public Job(string name, int minutes)
    {
        this.name = name;
        this.minutes = minutes;
    }
    public string GetName() { return name; }
    public int GetMinutes() { return minutes; }
    public void SetMinutes(int minutes) { this.minutes = minutes; }
}`;
const FINISH = `
public static Queue<string> FinishOrder(Queue<Job> q, int t)
{
    Queue<string> res = new Queue<string>();
    while (!q.IsEmpty())
    {
        Job j = q.Remove();
        if (j.GetMinutes() <= t)
            res.Insert(j.GetName());
        else
        {
            j.SetMinutes(j.GetMinutes() - t);
            q.Insert(j);
        }
    }
    return res;
}`;
const FINISH_RUN = (jobs, t) => "Queue<Job> q = new Queue<Job>();\n" + jobs.map(([n, m]) => `q.Insert(new Job("${n}", ${m}));`).join("\n") + `\nConsole.WriteLine(FinishOrder(q, ${t}));`;
const COMPRESS = `
public static Queue<int> Compress(Queue<int> q)
{
    Queue<int> temp = CopyQueue(q);
    Queue<int> res = new Queue<int>();
    while (!temp.IsEmpty())
    {
        int x = temp.Remove();
        int count = 1;
        while (!temp.IsEmpty() && temp.Head() == x)
        {
            temp.Remove();
            count++;
        }
        res.Insert(x);
        res.Insert(count);
    }
    return res;
}`;
const COMPRESS_RUN = v => qu(v) + "\nConsole.WriteLine(Compress(q));" + show;
const SECRET = `
public static void Secret(Queue<int> q, int n)
{
    Stack<int> s = new Stack<int>();
    for (int i = 0; i < n; i++)
    {
        int x = q.Remove();
        if (x > 0)
            q.Insert(x);
        else
            s.Push(x);
    }
    while (!s.IsEmpty())
        q.Insert(s.Pop());
}`;
const SECRET_RUN = v => qu(v) + `\nSecret(q, ${v.length});\nConsole.Write(q);`;

export default [
  { lesson: { num: 95, title: "بنك التمارين", pages: [
    {
      num: 91, title: "تمارين للمبتدئ",
      objective: "أن تكتب مرورًا بسيطًا على دور وتعيده كما كان.",
      keywords: ["عدّ", "القيمة الأخيرة", "موقع قيمة"],
      blocks: BANK(
        EXERCISE({
          level: "مبتدئ", title: "كم عددًا زوجيًا؟", ask: "اكتب العملية `CountEven` التي تعيد كم عددًا زوجيًا يوجد في الدور.",
          signature: "public static int CountEven(Queue<int> q)", input: "دور أعداد صحيحة `q`، وقد يكون فارغًا. مثال: `[4,7,2]`", output: "عدد القيم الزوجية. في المثال: 2", keep: true,
          hints: ["كيف تعرف أنّ عددًا زوجي؟", "كل قيمة تخرج من `q` يجب أن تذهب إلى مكان ما. إلى أين؟", "حلقة تنقل إلى `temp` وتعدّ، وحلقة تعيد. أين تكتب `return`؟"],
          steps: ["نُخرج كل قيمة إلى `x`. إن كانت زوجية نزيد العدّاد.", "نُدخل `x` إلى `temp` دائمًا، زوجية كانت أم فردية.", "نعيد القيم إلى `q`. الترتيب محفوظ، لأنّ الدور لا يقلبه.", "نعيد العدّاد."],
          code: COUNT_EVEN, trace: { run: COUNT_RUN([4, 7, 2]), given: "الدور `q = [4,7,2]`، والاستدعاء `CountEven(q)`." },
          efficiency: "`O(n)`: كل قيمة تخرج مرتين، مرة من `q` ومرة من `temp`.",
          tests: [T("دور فارغ", COUNT_RUN([]), "0\n[]"), T("لا يوجد زوجي: `[3,5]`", COUNT_RUN([3, 5]), "0\n[3,5]"), T("صفر وسالب: `[0,-4,-3]`", COUNT_RUN([0, -4, -3]), "2\n[0,-4,-3]")],
          mistakes: ["إدخال القيم الزوجية فقط إلى `temp`: القيم الفردية تضيع.", "كتابة `q.Remove() % 2 == 0` ثم `temp.Insert(q.Remove())`: في كل دورة تخرج قيمتان."],
        }),
        EXERCISE({
          level: "مبتدئ", title: "القيمة الأخيرة", ask: "اكتب العملية `GetLast` التي تعيد القيمة التي في **نهاية** الدور.",
          signature: "public static int GetLast(Queue<int> q)", input: "دور `q` غير فارغ. مثال: `[6,1,8]`", output: "القيمة التي في النهاية. في المثال: 8", keep: true,
          hints: ["هل توجد في الفئة عملية تعيد القيمة الأخيرة؟", "مُرّ على كل القيم. أي قيمة هي آخر ما خرج؟", "احفظ كل قيمة خارجة في المتغيّر نفسه. ماذا يبقى فيه بعد الحلقة؟"],
          steps: ["نُخرج القيم واحدة واحدة، ونحفظ كل واحدة في `last` فوق السابقة.", "ننقل كل قيمة إلى `temp`.", "بعد الحلقة في `last` القيمة الأخيرة. نعيد القيم، ثم نعيد `last`."],
          code: GET_LAST, prove: { run: LAST_RUN([6, 1, 8]), out: "8\n[6,1,8]\n" },
          efficiency: "`O(n)`: المؤشّر `Last` موجود داخل الفئة، لكنه `private`. من الخارج لا نصل إلى النهاية إلا بعد إخراج كل القيم.",
          tests: [T("قيمة واحدة: `[5]`", LAST_RUN([5]), "5\n[5]"), T("قيم متساوية: `[2,2]`", LAST_RUN([2, 2]), "2\n[2,2]")],
          mistakes: ["كتابة `q.Last`: المؤشّر خاص بالفئة، والبرنامج لا يُترجم.", "استدعاء `q.Head()` بعد الحلقة: الدور فارغ، والبرنامج يتوقّف بخطأ."],
        }),
        EXERCISE({
          level: "مبتدئ", title: "مكانك في الدور", ask: "اكتب العملية `PositionOf` التي تعيد مكان القيمة `x` في الدور. مكان الرأس هو 1.",
          signature: "public static int PositionOf(Queue<int> q, int x)", input: "دور `q` وعدد `x`. مثال: `[9,4,7,4]` و `x = 4`", output: "مكان أول ظهور للقيمة `x`، أو `-1` إن لم توجد. في المثال: 2", keep: true,
          hints: ["كم متغيّرًا تحتاج: واحد للمكان الحالي وواحد للجواب؟", "ابدأ بالجواب `-1`، وغيّره حين تجد `x`.", "إذا ظهرت `x` مرة ثانية يجب ألا يتغيّر الجواب. كيف تعرف أنّك وجدتها من قبل؟"],
          steps: ["`place` يزيد بواحد مع كل قيمة تخرج.", "حين نجد `x` والجواب ما زال `-1`، نحفظ المكان في `result`.", "نكمل المرور حتى النهاية، ونعيد القيم.", "نعيد `result`."],
          code: POSITION, trace: { run: POSITION_RUN([9, 4, 4], 4), given: "الدور `q = [9,4,4]`، والاستدعاء `PositionOf(q, 4)`." },
          efficiency: "`O(n)`: حتى لو كانت `x` في الرأس، نمرّ على كل القيم كي نحافظ على الدور.",
          tests: [T("دور فارغ، `x = 4`", POSITION_RUN([], 4), "-1\n[]"), T("غير موجودة: `[1,2]`، `x = 9`", POSITION_RUN([1, 2], 9), "-1\n[1,2]"), T("في الرأس: `[4,4]`، `x = 4`", POSITION_RUN([4, 4], 4), "1\n[4,4]")],
          mistakes: ["كتابة `return place;` داخل الحلقة: القيم التي خرجت تضيع.", "نسيان الفحص `result == -1`: الجواب يصير مكان الظهور **الأخير**."],
        }),
      ),
    },
    {
      num: 92, title: "تمارين متوسطة",
      objective: "أن تحذف من دور وتُدخل إليه بشرط، وأن تستعمل حلقة الإرجاع لعمل إضافي.",
      keywords: ["حذف بشرط", "إدخال بشرط", "متوسّط"],
      blocks: BANK(
        EXERCISE({
          level: "متوسط", title: "حذف الأعداد السالبة", ask: "اكتب العملية `RemoveNegatives` التي تحذف من الدور كل عدد سالب. القيم الباقية تحافظ على ترتيبها.",
          signature: "public static void RemoveNegatives(Queue<int> q)", input: "دور `q`، وقد يكون فارغًا.", output: "الدور `q` بلا أعداد سالبة.", keep: false, keepNote: "لكن ترتيب القيم الباقية لا يتغيّر.",
          before: [{ kind: "queue", items: [5, -2, 0, -7, 3], label: "قبل" }], after: [{ kind: "queue", items: [5, 0, 3], label: "بعد" }],
          hints: ["كيف تحذف قيمة من وسط الدور؟", "أخرج كل القيم. أيها يستحق أن يرجع؟", "انقل إلى `temp` كل قيمة تحقّق شرط البقاء. هل الصفر عدد سالب؟"],
          steps: ["نُخرج كل القيم من `q`.", "نُدخل إلى `temp` القيم التي هي 0 أو أكبر.", "نعيد ما في `temp` إلى `q`."],
          code: REMOVE_NEGATIVE, trace: { run: REMOVE_RUN([5, -2, 0]), given: "الدور `q = [5,-2,0]`، والاستدعاء `RemoveNegatives(q)`." },
          efficiency: "`O(n)`: كل قيمة تخرج من `q` مرة، ومن `temp` مرة على الأكثر.",
          tests: [T("دور فارغ", REMOVE_RUN([]), "[]"), T("كلها سالبة: `[-1,-2]`", REMOVE_RUN([-1, -2]), "[]"), T("سالبان متجاوران: `[4,-1,-2,6]`", REMOVE_RUN([4, -1, -2, 6]), "[4,6]")],
          mistakes: ["كتابة `x > 0`: الصفر يُحذف أيضًا.", "حلقة واحدة فقط: القيم تبقى في `temp`، و `q` فارغ."],
          alternative: { why: "إذا عرفنا الطول `n` نستعمل التدوير بلا دور مساعد: كل قيمة تخرج، ومن يستحق البقاء يعود إلى النهاية.", code: REMOVE_ROTATE, run: qu([5, -2, 0, -7, 3]) + "\nRemoveNegatives(q, 5);" + show, out: "[5,0,3]\n" },
        }),
        EXERCISE({
          level: "متوسط", title: "إدخال بعد كل ظهور", ask: "اكتب العملية `InsertAfter` التي تُدخل القيمة `y` بعد **كل** ظهور للقيمة `x` في الدور.",
          signature: "public static void InsertAfter(Queue<int> q, int x, int y)", input: "دور `q` وعددان `x` و `y`.", output: "الدور `q` وبعد كل `x` توجد `y`.", keep: false, keepNote: "القيم القديمة تبقى كلها وبترتيبها.",
          before: [{ kind: "queue", items: [4, 7, 4], label: "قبل" }], after: [{ kind: "queue", items: [4, 9, 7, 4, 9], label: "بعد `InsertAfter(q, 4, 9)`" }],
          hints: ["هل يمكن أن تُدخل إلى وسط الدور مباشرة؟", "في أثناء النقل إلى `temp` أنت دائمًا في نهاية `temp`. ماذا يعني هذا؟", "أدخل القيمة الحالية إلى `temp` أولًا. متى تُدخل بعدها قيمة ثانية؟"],
          steps: ["ننقل كل قيمة إلى `temp`.", "إذا كانت القيمة تساوي `x`، نُدخل بعدها فورًا `y`.", "نعيد ما في `temp` إلى `q`."],
          code: INSERT_AFTER, prove: { run: AFTER_RUN([4, 7, 4], 4, 9), out: "[4,9,7,4,9]\n" },
          efficiency: "`O(n)`: الدور قد يكبر حتى `2n` قيم على الأكثر، وهذا ما زال خطيًا.",
          tests: [T("`x` غير موجودة: `[1,2]`، `x = 5`", AFTER_RUN([1, 2], 5, 9), "[1,2]"), T("دور فارغ", AFTER_RUN([], 5, 9), "[]"), T("`y` تساوي `x`: `[3]`، القيمتان 3", AFTER_RUN([3], 3, 3), "[3,3]")],
          mistakes: ["إدخال `y` إلى `q` نفسه أثناء المرور: `y` تصل إلى النهاية، وإن كانت تساوي `x` لا تنتهي الحلقة.", "إدخال `y` قبل القيمة الحالية: الترتيب يصير `y` ثم `x`."],
        }),
        EXERCISE({
          level: "متوسط", title: "أكبر من المتوسّط", ask: "اكتب العملية `CountAboveAverage` التي تعيد كم قيمة في الدور أكبر من متوسّط قيمه.",
          signature: "public static int CountAboveAverage(Queue<int> q)", input: "دور `q`. مثال: `[2,9,4]`، ومتوسّطه 5", output: "عدد القيم الأكبر من المتوسّط. في المثال: 1. دور فارغ: 0.", keep: true,
          hints: ["هل يمكن أن تعدّ وأنت لم تعرف المتوسّط بعد؟", "تحتاج إلى مرورين. الأول يحسب، والثاني يعدّ.", "حلقة الإرجاع هي مرور ثانٍ جاهز. ماذا تضيف إليها؟"],
          steps: ["دور فارغ: نعيد 0، حتى لا نقسم على 0.", "المرور الأول: نجمع ونعدّ، وننقل إلى `temp`.", "نحسب المتوسّط من نوع `double`.", "المرور الثاني: نعيد القيم إلى `q`، ونعدّ منها ما هو أكبر من المتوسّط."],
          code: ABOVE, trace: { run: ABOVE_RUN([2, 9, 4]), given: "الدور `q = [2,9,4]`، والاستدعاء `CountAboveAverage(q)`." },
          efficiency: "`O(n)`: مروران متتاليان. من يحسب المتوسّط من جديد لكل قيمة يصل إلى `O(n²)`.",
          tests: [T("دور فارغ", ABOVE_RUN([]), "0\n[]"), T("كلها متساوية: `[5,5,5]`", ABOVE_RUN([5, 5, 5]), "0\n[5,5,5]"), T("متوسّط فيه كسر: `[1,2]`", ABOVE_RUN([1, 2]), "1\n[1,2]")],
          mistakes: ["متوسّط من نوع `int` ومجموع من نوع `int`: للدور `[-1,0]` تعطي القسمة 0 بدل `-0.5`، فلا تُعدّ القيمة 0.", "نسيان الدور الفارغ: قسمة على 0."],
        }),
      ),
    },
    {
      num: 93, title: "تمارين متقدّمة",
      objective: "أن تعمل على دورين معًا، وأن تجمع بين دور وراصّة.",
      keywords: ["دمج", "قلب جزئي", "تناوب"],
      blocks: BANK(
        EXERCISE({
          level: "متقدّم", title: "دمج مع الحفاظ على الدورين", ask: "معطى دوران مرتّبان تصاعديًا من الرأس. اكتب العملية `MergeSorted` التي تعيد دورًا **جديدًا** مرتّبًا فيه كل القيم، ويبقى الدوران كما كانا (في الوحدة 8 تمرين دمج يُفرغ الدورين؛ هنا هذا ممنوع). يجوز استعمال `CopyQueue`.",
          signature: "public static Queue<int> MergeSorted(Queue<int> q1, Queue<int> q2)", input: "دوران مرتّبان `q1` و `q2`. قد يكون أحدهما فارغًا.", output: "دور جديد مرتّب، والقيم المتكرّرة تبقى كلها.", keep: true, keepNote: "الدوران معًا.",
          before: [{ kind: "queue", items: [2, 6], label: "`q1`" }, { kind: "queue", items: [3, 4, 9], label: "`q2`" }], after: [{ kind: "queue", items: [2, 3, 4, 6, 9], label: "الدور الجديد" }], figure: "المثال",
          hints: ["أي قيمتين فقط يمكن أن تكون إحداهما الأصغر من بين كل القيم؟", "قارن الرأسين بـ `Head`، وأخرج الأصغر. متى تتوقّف هذه الحلقة؟", "بعد أن يفرغ أحد الدورين، ماذا تفعل بما بقي في الآخر؟"],
          steps: ["ننسخ الدورين ونعمل على النسختين `a` و `b`.", "ما دام الاثنان غير فارغين، ننقل الأصغر من بين الرأسين إلى `res`.", "ننقل ما بقي في `a`، ثم ما بقي في `b`. واحد منهما على الأقل فارغ.", "نعيد `res`."],
          code: MERGE, trace: { run: MERGE_RUN([2, 6], [3, 9]), lib: COPY_QUEUE, quiet: ["CopyQueue"], given: "الدوران `q1 = [2,6]` و `q2 = [3,9]`، والاستدعاء `MergeSorted(q1, q2)`." }, lib: COPY_QUEUE,
          efficiency: "`O(n + m)`، حيث `n` و `m` طولا الدورين: كل قيمة تُنسخ مرة وتُنقل مرة.",
          tests: [T("أحدهما فارغ: `[]` و `[1,5]`", MERGE_RUN([], [1, 5]), "[1,5]\n[]\n[1,5]"), T("كلاهما فارغ", MERGE_RUN([], []), "[]\n[]\n[]"), T("قيم متساوية: `[3,3]` و `[3]`", MERGE_RUN([3, 3], [3]), "[3,3,3]\n[3,3]\n[3]")],
          mistakes: ["نسيان الحلقتين الأخيرتين: آخر القيم لا تصل إلى النتيجة.", "حلقة واحدة بالشرط `!a.IsEmpty() || !b.IsEmpty()` مع `Head` على الاثنين: يتوقّف البرنامج بخطأ حين يفرغ أحدهما."],
        }),
        EXERCISE({
          level: "متقدّم", title: "قلب أول `k` قيم", ask: "اكتب العملية `ReverseFirst` التي تقلب ترتيب أول `k` قيم في الدور، وتترك الباقي كما هو. يجوز استعمال راصّة واحدة.",
          signature: "public static void ReverseFirst(Queue<int> q, int k, int n)", input: "دور `q` وطوله `n`، وعدد `k` بين 0 و `n`.", output: "الدور `q` وأول `k` قيم فيه مقلوبة.", keep: false, keepNote: "ترتيب القيم الأخرى لا يتغيّر.",
          before: [{ kind: "queue", items: [1, 2, 3, 4, 5], label: "قبل" }], after: [{ kind: "queue", items: [3, 2, 1, 4, 5], label: "بعد `ReverseFirst(q, 3, 5)`" }],
          hints: ["أي مبنى يقلب الترتيب؟", "بعد أن تخرج `k` قيم إلى الراصّة وتعود، أين تقف في الدور؟", "القيم المقلوبة وصلت إلى النهاية. كم قيمة يجب أن تدوّر كي تصير في البداية؟"],
          steps: ["نُخرج أول `k` قيم إلى راصّة: `q = [4,5]`.", "نُدخلها من الراصّة إلى النهاية، مقلوبة: `q = [4,5,3,2,1]`.", "ندوّر `n - k` قيم من الرأس إلى النهاية: `q = [3,2,1,4,5]`."],
          code: REVERSE_FIRST, trace: { run: FIRST_RUN([1, 2, 3, 4], 2), given: "الدور `q = [1,2,3,4]`، والاستدعاء `ReverseFirst(q, 2, 4)`." },
          efficiency: "`O(n)`: `k` قيم تخرج من الدور ومن الراصّة، و `n - k` قيم تدور مرة واحدة. المجموع `n + k` عمليات إخراج، وهو لا يزيد على `2n`.",
          tests: [T("`k = 0`: `[1,2]`", FIRST_RUN([1, 2], 0), "[1,2]"), T("`k = n`، كل الدور: `[1,2,3]`", FIRST_RUN([1, 2, 3], 3), "[3,2,1]"), T("دور فارغ، `k = 0`", FIRST_RUN([], 0), "[]")],
          mistakes: ["نسيان التدوير الأخير: النتيجة `[4,5,3,2,1]`.", "التدوير `n` مرات بدل `n - k`: الدور يعود إلى الوضع الذي قبل التدوير."],
        }),
        EXERCISE({
          level: "متقدّم", title: "موجب وسالب بالتناوب", ask: "دور أعداد **متناوب** إذا كان في كل قيمتين متجاورتين عدد موجب وعدد سالب. الصفر ليس موجبًا ولا سالبًا. اكتب العملية `IsAlternating` التي تفحص ذلك.",
          signature: "public static bool IsAlternating(Queue<int> q)", input: "دور `q`. مثال: `[5,-2,8,-1]`", output: "`true` إذا كان متناوبًا. في المثال: `true`. دور فارغ أو فيه قيمة واحدة: `true`.", keep: true,
          hints: ["بعد أن تُخرج `x`، كيف ترى القيمة التي بعدها دون أن تُخرجها؟", "حالتان مقبولتان: موجب ثم سالب، أو سالب ثم موجب. ما عداهما خلل.", "احفظ الخلل في متغيّر منطقي وأكمل، حتى تعود كل القيم."],
          steps: ["نُخرج `x`، ونقارنها بالرأس الجديد إن لم يفرغ الدور.", "إن لم تتحقّق إحدى الحالتين المقبولتين، يصير `ok` هو `false`.", "ننقل `x` إلى `temp` دائمًا، ثم نعيد كل القيم.", "نعيد `ok`."],
          code: ALTERNATING, trace: { run: ALTERNATING_RUN([5, -2, -8]), given: "الدور `q = [5,-2,-8]`، والاستدعاء `IsAlternating(q)`." },
          efficiency: "`O(n)`: مرور واحد وإرجاع واحد.",
          tests: [T("دور فارغ", ALTERNATING_RUN([]), "True\n[]"), T("قيمة واحدة: `[-6]`", ALTERNATING_RUN([-6]), "True\n[-6]"), T("فيه صفر: `[4,0,-3]`", ALTERNATING_RUN([4, 0, -3]), "False\n[4,0,-3]"), T("الخلل في النهاية: `[1,-1,-1]`", ALTERNATING_RUN([1, -1, -1]), "False\n[1,-1,-1]")],
          mistakes: ["استدعاء `q.Head()` بعد إخراج القيمة الأخيرة: يتوقّف البرنامج بخطأ.", "كتابة `ok = true` في الدورات السليمة: خلل قديم يُمحى."],
        }),
      ),
    },
    {
      num: 94, title: "تمارين بمستوى البجروت",
      objective: "أن تحلّ أسئلة مركّبة على الدور: محاكاة، ضغط قيم، وتتبّع كود غير معروف.",
      keywords: ["مستوى البجروت", "محاكاة", "كائنات", "ماذا تنفّذ"],
      blocks: [
        XP("أسئلة «مستوى البجروت» كتبناها بأسلوب أسئلة الامتحان. هي **ليست** أسئلة رسمية."),
        ...BANK(
          EXERCISE({
            level: "مستوى البجروت", title: "مهام تنتظر المعالج", ask: "مهام تنتظر في دور، ولكل مهمّة اسم ومدّة بالدقائق. المعالج يعمل على المهمّة التي في الرأس `t` دقائق على الأكثر. إن انتهت تخرج، وإن بقي لها وقت تعود إلى نهاية الدور مع الوقت الباقي. اكتب العملية `FinishOrder` التي تعيد دورًا فيه أسماء المهام بحسب ترتيب انتهائها.",
            signature: `${JOB.trim()}\n\npublic static Queue<string> FinishOrder(Queue<Job> q, int t)`, input: "دور `q` من الكائنات `Job`، وعدد موجب `t`.", output: "دور أسماء. في المثال، حين `t = 3`: `[B,A,C]`", keep: false, keepNote: "في النهاية يكون `q` فارغًا. انتبه: المدّة تنقص أيضًا داخل كل كائن `Job` عاد إلى الدور.",
            before: [{ kind: "queue", items: ["A:5", "B:2", "C:7"], label: "الاسم والمدّة، من الرأس" }], after: [{ kind: "queue", items: ["B", "A", "C"], label: "ترتيب الانتهاء" }],
            hints: ["ماذا يحدث للمهمّة التي في الرأس حين تكون مدّتها `t` أو أقل؟ وحين تكون أكبر؟", "مهمّة لم تنته: ماذا يتغيّر فيها، وإلى أين تذهب؟", "نفّذ على ورقة: A يبقى لها 2 وتعود إلى النهاية، ثم B تنتهي. أكمل."],
            steps: ["ما دام الدور غير فارغ، نُخرج المهمّة التي في الرأس.", "إن كانت مدّتها `t` أو أقل، نُدخل اسمها إلى دور النتيجة.", "وإلا ننقص من مدّتها `t`، ونعيدها إلى نهاية `q`.", "في كل دورة إمّا تنتهي مهمّة وإمّا تقصر مدّتها، لذلك الحلقة تنتهي."],
            code: FINISH, trace: { run: FINISH_RUN([["A", 5], ["B", 2], ["C", 7]], 3), lib: JOB, given: "المهام `A` (5 دقائق) ثم `B` (دقيقتان) ثم `C` (7 دقائق)، والاستدعاء `FinishOrder(q, 3)`." }, lib: JOB,
            efficiency: "لا تتعلّق بعدد المهام `n` فقط، بل بالمدد أيضًا. إذا كانت أطول مدّة `M`، فكل مهمّة تمرّ في الرأس نحو `M / t` مرات على الأكثر. المجموع `O(n · M / t)`، وحين يكون `t` أكبر من كل المدد أو يساويها: `O(n)`.",
            tests: [{ given: "دور فارغ، `t = 3`", run: FINISH_RUN([], 3), out: "[]\n" }, { given: "كلها قصيرة: `A` دقيقة، `B` 3 دقائق، `t = 3`", run: FINISH_RUN([["A", 1], ["B", 3]], 3), out: "[A,B]\n" }, { given: "مهمّة واحدة طويلة: `A` 10 دقائق، `t = 3`", run: FINISH_RUN([["A", 10]], 3), out: "[A]\n" }],
            mistakes: ["كتابة `j.GetMinutes() < t`: مهمّة مدّتها `t` بالضبط تعود إلى الدور ومدّتها 0، فيتغيّر الترتيب.", "نسيان `SetMinutes`: المدّة لا تنقص، والحلقة لا تنتهي."],
          }),
          EXERCISE({
            level: "مستوى البجروت", title: "ضغط دور", ask: "بدل أن نكتب قيمة عدة مرات متتالية، نكتبها مرة واحدة وبعدها كم مرة ظهرت بالتتالي. اكتب العملية `Compress` التي تعيد الدور المضغوط، ثم حدّد نجاعتها وعلّل. يجوز استعمال `CopyQueue`.",
            signature: "public static Queue<int> Compress(Queue<int> q)", input: "دور `q`، وقد يكون فارغًا.", output: "دور جديد: قيمة ثم عددها، وهكذا.", keep: true,
            before: [{ kind: "queue", items: [5, 5, 5, 2, 7, 7], label: "`q`" }], after: [{ kind: "queue", items: [5, 3, 2, 1, 7, 2], label: "الدور المضغوط" }], figure: "المثال",
            hints: ["كيف تعرف أنّ القيمة التالية تساوي القيمة التي أخرجتها، دون أن تُخرجها؟", "لكل مجموعة: أخرج أول قيمة، ثم أخرج ما دام الرأس يساويها.", "الحلقة الداخلية تحتاج إلى شرطين. أيهما يُكتب أولًا؟"],
            steps: ["نعمل على نسخة، فيبقى `q` كما كان.", "نُخرج أول قيمة في المجموعة إلى `x`، والعدد 1.", "ما دام الرأس يساوي `x`، نُخرجه ونزيد العدد.", "نُدخل إلى النتيجة `x` ثم العدد، وننتقل إلى المجموعة التالية."],
            code: COMPRESS, trace: { run: COMPRESS_RUN([5, 5, 2]), lib: COPY_QUEUE, quiet: ["CopyQueue"], given: "الدور `q = [5,5,2]`، والاستدعاء `Compress(q)`." }, lib: COPY_QUEUE,
            efficiency: "`O(n)`، مع أنّ فيها حلقة داخل حلقة: كل قيمة تخرج من `temp` مرة واحدة فقط، إمّا في الحلقة الخارجية وإمّا في الداخلية.",
            tests: [T("دور فارغ", COMPRESS_RUN([]), "[]\n[]"), T("قيمة واحدة: `[8]`", COMPRESS_RUN([8]), "[8,1]\n[8]"), T("كلها متساوية: `[4,4,4]`", COMPRESS_RUN([4, 4, 4]), "[4,3]\n[4,4,4]"), T("القيمة تعود لاحقًا: `[1,2,1]`", COMPRESS_RUN([1, 2, 1]), "[1,1,2,1,1,1]\n[1,2,1]")],
            mistakes: ["كتابة `temp.Head() == x && !temp.IsEmpty()`: في المجموعة الأخيرة تُستدعى `Head` على دور فارغ.", "عدّ كل ظهور للقيمة في الدور كله: في `[1,2,1]` المطلوب مجموعتان منفصلتان للقيمة 1."],
          }),
        ),
        XH("مستوى البجروت — ماذا تنفّذ العملية؟", 3),
        XCS(SECRET),
        proved(SHORT("الدور `q = [3,-1,5,-4]`، ونفّذنا `Secret(q, 4)`. كيف يصير الدور؟ اكتبه من الرأس بلا فراغات.", "[3,5,-4,-1]", "3 و5 تعودان إلى النهاية بترتيبهما. `-1` ثم `-4` تدخلان الراصّة، فتخرج `-4` أولًا.", { hints: ["ارسم الدور والراصّة بعد كل دورة من حلقة `for`.", "بعد حلقة `for`: ماذا بقي في الدور، وما الذي في رأس الراصّة؟"] }), { code: SECRET, run: SECRET_RUN([3, -1, 5, -4]), out: "[3,5,-4,-1]" }),
        proved(MC("ماذا تنفّذ `Secret(q, n)`، حين يكون `n` طول الدور؟", ["تحذف من الدور كل عدد غير موجب", "ترتّب الدور من الأكبر إلى الأصغر", "تنقل الأعداد غير الموجبة إلى النهاية، وكل الأعداد تحافظ على ترتيبها", "*تنقل الأعداد غير الموجبة إلى النهاية بترتيب مقلوب، والموجبة تحافظ على ترتيبها"], "للدور `[2,-1,8,-6,0]` النتيجة `[2,8,0,-6,-1]`. لا شيء يُحذف، و2 تبقى قبل 8 فالدور غير مرتّب. الأعداد غير الموجبة مرّت بالراصّة، فانقلب ترتيبها.", { hints: ["جرّب `[2,-1,8,-6,0]`.", "أي أعداد تمرّ بالراصّة؟"] }),
          { code: SECRET, run: SECRET_RUN([2, -1, 8, -6, 0]), out: "[2,8,0,-6,-1]", loose: true }),
        SOLUTION({
          title: "حل: ماذا تنفّذ `Secret`؟", steps: ["حلقة `for` تمرّ على كل القيم الأصلية مرة واحدة بالضبط، لأنّها تعمل `n` مرات.", "عدد موجب يعود إلى نهاية الدور. عدد غير موجب يدخل الراصّة.", "بعد الحلقة بقيت في الدور الأعداد الموجبة وحدها، بترتيبها الأصلي.", "الحلقة الثانية تُدخل ما في الراصّة إلى النهاية. آخر من دخل الراصّة يخرج أولًا، فالترتيب مقلوب.", "لو أردنا الحفاظ على ترتيب الأعداد غير الموجبة أيضًا، نستعمل دورًا مساعدًا بدل الراصّة."],
          code: SECRET, trace: { code: SECRET, run: SECRET_RUN([3, -1, 5, -4]), given: "الدور `q = [3,-1,5,-4]`، والاستدعاء `Secret(q, 4)`." },
          efficiency: "`O(n)`: كل قيمة تخرج من الدور مرة، ومن الراصّة مرة على الأكثر.",
          tests: [{ given: "كلها موجبة: `[1,2]`", run: SECRET_RUN([1, 2]), out: "[1,2]" }, { given: "كلها سالبة: `[-1,-2]`", run: SECRET_RUN([-1, -2]), out: "[-2,-1]" }],
        }),
      ],
    },
  ] } },
];
