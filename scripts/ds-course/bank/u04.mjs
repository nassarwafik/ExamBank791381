// بنك تمارين الوحدة 4 — الراصّة (أسئلة أصلية، ليست من الكتاب).
import { XP, XH, XCS, MC, SHORT, SOLUTION, BANK, EXERCISE, proved, stackOf } from "../dsl.mjs";

const st = (values, name = "st") => stackOf(name, "int", values);
const show = "\nConsole.WriteLine(st);";
/** An edge case: its output lines are the answer (when there is one), then the stack or stacks after the call. */
const T = (given, run, out) => {
  const [first, ...after] = out.split("\n");
  return { given, run, out: out + "\n", ...(after.length ? { result: "`" + first + "`، " + (after.length > 1 ? "وبعد العملية: " : "والراصّة بعدها ") + after.map(x => "`" + x + "`").join(" و ") } : {}) };
};
const RESTORE = "    while (!temp.IsEmpty())\n        st.Push(temp.Pop());";

// ── مبتدئ ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const AVERAGE = `
public static double Average(Stack<int> st)
{
    Stack<int> temp = new Stack<int>();
    double sum = 0;
    int count = 0;
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        sum += x;
        count++;
        temp.Push(x);
    }
${RESTORE}
    return sum / count;
}`;
const AVERAGE_RUN = v => st(v) + "\nConsole.WriteLine(Average(st));" + show;
const MIN = `
public static int MinValue(Stack<int> st)
{
    Stack<int> temp = new Stack<int>();
    int min = st.Top();
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        if (x < min)
            min = x;
        temp.Push(x);
    }
${RESTORE}
    return min;
}`;
const MIN_RUN = v => st(v) + "\nConsole.WriteLine(MinValue(st));" + show;
const REVERSE = `
public static void Reverse(Stack<int> st)
{
    Stack<int> a = new Stack<int>();
    Stack<int> b = new Stack<int>();
    while (!st.IsEmpty())
        a.Push(st.Pop());
    while (!a.IsEmpty())
        b.Push(a.Pop());
    while (!b.IsEmpty())
        st.Push(b.Pop());
}`;
const REVERSE_RUN = v => st(v) + "\nReverse(st);" + show;

// ── متوسط ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const REMOVE_BELOW = `
public static void RemoveBelow(Stack<int> st, int limit)
{
    Stack<int> temp = new Stack<int>();
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        if (x >= limit)
            temp.Push(x);
    }
${RESTORE}
}`;
const REMOVE_BELOW_REC = `
public static void RemoveBelow(Stack<int> st, int limit)
{
    if (st.IsEmpty())
        return;
    int x = st.Pop();
    RemoveBelow(st, limit);
    if (x >= limit)
        st.Push(x);
}`;
const REMOVE_RUN = (v, limit) => st(v) + `\nRemoveBelow(st, ${limit});` + show;
const BOTTOM = `
public static void InsertAtBottom(Stack<int> st, int x)
{
    Stack<int> temp = new Stack<int>();
    while (!st.IsEmpty())
        temp.Push(st.Pop());
    st.Push(x);
${RESTORE}
}`;
const BOTTOM_REC = `
public static void InsertAtBottom(Stack<int> st, int x)
{
    if (st.IsEmpty())
    {
        st.Push(x);
        return;
    }
    int y = st.Pop();
    InsertAtBottom(st, x);
    st.Push(y);
}`;
const BOTTOM_RUN = (v, x) => st(v) + `\nInsertAtBottom(st, ${x});` + show;
const EQUAL = `
public static bool AreEqual(Stack<int> s1, Stack<int> s2)
{
    Stack<int> t1 = new Stack<int>();
    Stack<int> t2 = new Stack<int>();
    bool same = true;
    while (!s1.IsEmpty() && !s2.IsEmpty())
    {
        int a = s1.Pop();
        int b = s2.Pop();
        if (a != b)
            same = false;
        t1.Push(a);
        t2.Push(b);
    }
    if (!s1.IsEmpty() || !s2.IsEmpty())
        same = false;
    while (!t1.IsEmpty())
        s1.Push(t1.Pop());
    while (!t2.IsEmpty())
        s2.Push(t2.Pop());
    return same;
}`;
const EQUAL_RUN = (a, b) => st(a, "s1") + "\n" + st(b, "s2") + "\nConsole.WriteLine(AreEqual(s1, s2));\nConsole.WriteLine(s1);\nConsole.WriteLine(s2);";

// ── متقدّم ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const ALTERNATING = `
public static bool IsAlternating(Stack<int> st)
{
    Stack<int> temp = new Stack<int>();
    bool ok = true;
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        if (!st.IsEmpty() && (x - st.Top()) % 2 == 0)
            ok = false;
        temp.Push(x);
    }
${RESTORE}
    return ok;
}`;
const ALTERNATING_RUN = v => st(v) + "\nConsole.WriteLine(IsAlternating(st));" + show;
const INSERT_SORTED = `
public static void InsertSorted(Stack<int> st, int x)
{
    Stack<int> temp = new Stack<int>();
    while (!st.IsEmpty() && st.Top() < x)
        temp.Push(st.Pop());
    st.Push(x);
${RESTORE}
}`;
const INSERT_RUN = (v, x) => st(v) + `\nInsertSorted(st, ${x});` + show;
const COUNT_BIGGER = `
public static int CountBigger(Stack<int> st, int num)
{
    if (st.IsEmpty())
        return 0;
    int x = st.Pop();
    int count = CountBigger(st, num);
    st.Push(x);
    if (x > num)
        count++;
    return count;
}`;
const BIGGER_RUN = (v, num) => st(v) + `\nConsole.WriteLine(CountBigger(st, ${num}));` + show;

// ── مستوى البجروت ─────────────────────────────────────────────────────────────────────────────────────────────────────
const LONGEST = `
public static int LongestRun(Stack<int> st)
{
    if (st.IsEmpty())
        return 0;
    Stack<int> temp = new Stack<int>();
    int prev = st.Top();
    int run = 0, best = 0;
    while (!st.IsEmpty())
    {
        int x = st.Pop();
        if (x == prev)
            run++;
        else
            run = 1;
        if (run > best)
            best = run;
        prev = x;
        temp.Push(x);
    }
${RESTORE}
    return best;
}`;
const LONGEST_RUN = v => st(v) + "\nConsole.WriteLine(LongestRun(st));" + show;
const BOX = `
public class Box
{
    private string code;
    private int weight;
    public Box(string code, int weight)
    {
        this.code = code;
        this.weight = weight;
    }
    public string GetCode() { return code; }
    public int GetWeight() { return weight; }
}`;
const TAKE_OUT = `
public static int TakeOut(Stack<Box> st, string code)
{
    Stack<Box> temp = new Stack<Box>();
    int lifted = 0;
    int result = -1;
    while (!st.IsEmpty() && result == -1)
    {
        Box b = st.Pop();
        if (b.GetCode() == code)
            result = lifted;
        else
        {
            temp.Push(b);
            lifted++;
        }
    }
${RESTORE}
    return result;
}`;
const TAKE_RUN = (codes, code) => "Stack<Box> st = new Stack<Box>();\n" + [...codes].reverse().map(c => `st.Push(new Box("${c}", 10));`).join("\n") + `\nConsole.WriteLine(TakeOut(st, "${code}"));\nwhile (!st.IsEmpty())\n    Console.Write(st.Pop().GetCode() + " ");\nConsole.WriteLine();`;
const SECRET = `
public static int Secret(Stack<int> s)
{
    Stack<int> h = new Stack<int>();
    int count = 0;
    while (!s.IsEmpty())
    {
        int x = s.Pop();
        while (!h.IsEmpty() && h.Top() <= x)
        {
            h.Pop();
            count--;
        }
        h.Push(x);
        count++;
    }
    return count;
}`;
const SECRET_RUN = v => st(v, "s") + "\nConsole.Write(Secret(s));";

export default [
  { lesson: { num: 95, title: "بنك التمارين", pages: [
    {
      num: 91, title: "تمارين للمبتدئ",
      objective: "أن تكتب مرورًا بسيطًا على راصّة وتعيدها كما كانت.",
      keywords: ["متوسّط", "أصغر قيمة", "قلب الراصّة"],
      blocks: BANK(
        EXERCISE({
          level: "مبتدئ", title: "متوسّط القيم", ask: "اكتب العملية `Average` التي تتلقّى راصّة أعداد صحيحة وتعيد متوسّط قيمها.",
          signature: "public static double Average(Stack<int> st)", input: "راصّة `st` فيها عدد واحد على الأقل. مثال: `[4,7,1]`", output: "المتوسّط، عدد من نوع `double`. في المثال: 4", keep: true,
          hints: ["أي قيمتين تحتاج لتحسب المتوسّط؟", "تحسب المجموع والعدد في المرور نفسه، لا في مرورين.", "انقل كل قيمة إلى `temp` بعد أن تضيفها إلى المجموع، ثم أعد القيم قبل القسمة."],
          steps: ["نعرّف مجموعًا من نوع `double` وعدّادًا.", "نُخرج كل قيمة مرة واحدة، نضيفها إلى المجموع، نزيد العدّاد، وننقلها إلى `temp`.", "نعيد القيم إلى `st`.", "نعيد المجموع مقسومًا على العدد."],
          code: AVERAGE, prove: { run: AVERAGE_RUN([4, 7, 1]), out: "4\n[4,7,1]\n" },
          efficiency: "`O(n)`: كل قيمة تخرج مرتين، مرة من `st` ومرة من `temp`.",
          tests: [T("قيمة واحدة: `[6]`", AVERAGE_RUN([6]), "6\n[6]"), T("متوسّط فيه كسر: `[5,2]`", AVERAGE_RUN([5, 2]), "3.5\n[5,2]"), T("أعداد سالبة: `[-3,-5]`", AVERAGE_RUN([-3, -5]), "-4\n[-3,-5]")],
          mistakes: ["المجموع من نوع `int`: القسمة تصير قسمة أعداد صحيحة، و `7 / 2` تعطي 3.", "كتابة `return` قبل حلقة الإرجاع: الراصّة تبقى فارغة."],
        }),
        EXERCISE({
          level: "مبتدئ", title: "أصغر قيمة", ask: "اكتب العملية `MinValue` التي تعيد أصغر قيمة في راصّة أعداد صحيحة.",
          signature: "public static int MinValue(Stack<int> st)", input: "راصّة `st` غير فارغة. مثال: `[6,2,9]`", output: "أصغر قيمة. في المثال: 2", keep: true,
          hints: ["ما القيمة التي تبدأ بها `min`؟ هل يناسب 0 كل راصّة؟", "ابدأ من قيمة موجودة فعلًا في الراصّة، دون أن تُخرجها.", "قارن كل قيمة خارجة مع `min`، وانقلها دائمًا إلى `temp`، سواء تغيّر `min` أم لا."],
          steps: ["نبدأ من القيمة التي في الرأس بمساعدة `Top`.", "نمرّ على كل القيم. كلما وجدنا قيمة أصغر نحفظها في `min`.", "نعيد القيم إلى `st`، ثم نعيد `min`."],
          code: MIN, trace: { run: MIN_RUN([6, 2, 9]), given: "الراصّة `st = [6,2,9]`، والاستدعاء `MinValue(st)`." },
          efficiency: "`O(n)`: يجب أن نرى كل القيم، لأنّ الأصغر قد تكون في القاع.",
          tests: [T("قيمة واحدة: `[8]`", MIN_RUN([8]), "8\n[8]"), T("الأصغر في القاع: `[5,4,-1]`", MIN_RUN([5, 4, -1]), "-1\n[5,4,-1]"), T("كل القيم متساوية: `[3,3]`", MIN_RUN([3, 3]), "3\n[3,3]")],
          mistakes: ["البدء من `min = 0`: للراصّة `[6,2,9]` تعيد العملية 0، وهو ليس في الراصّة.", "كتابة `temp.Push(x)` داخل `if`: القيم الأخرى تضيع."],
        }),
        EXERCISE({
          level: "مبتدئ", title: "قلب الراصّة", ask: "اكتب العملية `Reverse` التي تقلب ترتيب القيم **في الراصّة نفسها**. يجوز استعمال راصّات مساعدة فقط.",
          signature: "public static void Reverse(Stack<int> st)", input: "راصّة `st`، وقد تكون فارغة.", output: "لا تعيد العملية شيئًا. الراصّة `st` تصير مقلوبة.", keep: false, keepNote: "هذا هو المطلوب: تغييرها.",
          before: [{ kind: "stack", items: [1, 2, 3], label: "قبل" }], after: [{ kind: "stack", items: [3, 2, 1], label: "بعد" }],
          hints: ["ماذا يحدث للترتيب عند كل نقلة؟", "نقلتان تعيدان الترتيب الأصلي. كم نقلة تحتاج؟", "ثلاث نقلات، وآخرها إلى `st`. ارسم المسار: من أي راصّة إلى أي راصّة؟"],
          steps: ["ننقل `st` إلى `a`: في `a` القيم مقلوبة.", "ننقل `a` إلى `b`: في `b` الترتيب الأصلي.", "ننقل `b` إلى `st`: في `st` القيم مقلوبة. عدد النقلات فردي، فالنتيجة مقلوبة."],
          code: REVERSE, trace: { run: REVERSE_RUN([1, 2, 3]), given: "الراصّة `st = [1,2,3]`، والاستدعاء `Reverse(st)`." },
          efficiency: "`O(n)`: ثلاث نقلات متتالية، أي `3n` عمليات إخراج.",
          tests: [T("راصّة فارغة", REVERSE_RUN([]), "[]"), T("قيمة واحدة: `[5]`", REVERSE_RUN([5]), "[5]"), T("قيم متكرّرة: `[2,2,7]`", REVERSE_RUN([2, 2, 7]), "[7,2,2]")],
          mistakes: ["راصّة مساعدة واحدة ونقلتان: الراصّة ترجع كما كانت.", "كتابة `st = a` في النهاية: يتغيّر المتغيّر المحلّي فقط، وراصّة المستدعي تبقى فارغة."],
        }),
      ),
    },
    {
      num: 92, title: "تمارين متوسطة",
      objective: "أن تحذف من راصّة وتُدخل إليها بشرط، وأن تعمل على راصّتين معًا.",
      keywords: ["حذف بشرط", "إدخال في القاع", "مقارنة راصّتين"],
      blocks: BANK(
        EXERCISE({
          level: "متوسط", title: "حذف القيم الصغيرة", ask: "اكتب العملية `RemoveBelow` التي تحذف من الراصّة كل قيمة **أصغر** من `limit`. القيم الباقية تحافظ على ترتيبها.",
          signature: "public static void RemoveBelow(Stack<int> st, int limit)", input: "راصّة `st` وعدد `limit`. مثال: `limit = 5`", output: "الراصّة `st` بلا القيم التي أصغر من `limit`.", keep: false, keepNote: "لكن ترتيب القيم الباقية لا يتغيّر.",
          before: [{ kind: "stack", items: [7, 2, 5, 4, 9], label: "قبل" }], after: [{ kind: "stack", items: [7, 5, 9], label: "بعد `RemoveBelow(st, 5)`" }],
          hints: ["كيف تحذف قيمة ليست في الرأس؟", "أخرج كل القيم. أي قيم تنقلها إلى `temp`؟", "قيمة لا تُنقل إلى `temp` لن ترجع. اكتب شرط **النقل**، لا شرط الحذف."],
          steps: ["نُخرج كل القيم.", "ننقل إلى `temp` القيم التي تساوي `limit` أو أكبر منه فقط.", "نعيد ما في `temp` إلى `st`. نقلتان، فالترتيب محفوظ."],
          code: REMOVE_BELOW, trace: { run: REMOVE_RUN([7, 2, 5, 4], 5), given: "الراصّة `st = [7,2,5,4]`، والاستدعاء `RemoveBelow(st, 5)`." },
          efficiency: "`O(n)`: كل قيمة تخرج من `st` مرة واحدة، ومن `temp` مرة واحدة على الأكثر.",
          tests: [T("راصّة فارغة", REMOVE_RUN([], 5), "[]"), T("تُحذف كلها: `[1,2]`، `limit = 5`", REMOVE_RUN([1, 2], 5), "[]"), T("لا يُحذف شيء: `[5,6]`، `limit = 5`", REMOVE_RUN([5, 6], 5), "[5,6]")],
          mistakes: ["كتابة `x > limit`: القيمة التي تساوي `limit` تُحذف أيضًا.", "التوقّف عند أول قيمة كبيرة: قيم صغيرة تحتها تبقى."],
          alternative: { why: "بالتراجعية لا نحتاج إلى راصّة مساعدة: كل استدعاء يحفظ قيمة واحدة، ويعيدها فقط إذا حقّقت الشرط.", code: REMOVE_BELOW_REC, run: REMOVE_RUN([7, 2, 5, 4, 9], 5), out: "[7,5,9]\n" },
        }),
        EXERCISE({
          level: "متوسط", title: "إدخال إلى القاع", ask: "اكتب العملية `InsertAtBottom` التي تُدخل القيمة `x` إلى **قاع** الراصّة.",
          signature: "public static void InsertAtBottom(Stack<int> st, int x)", input: "راصّة `st` وعدد `x`. قد تكون الراصّة فارغة.", output: "الراصّة `st` وفي قاعها `x`.", keep: false, keepNote: "لكن القيم القديمة تبقى بترتيبها فوق `x`.",
          before: [{ kind: "stack", items: [8, 3], label: "قبل" }], after: [{ kind: "stack", items: [8, 3, 6], label: "بعد `InsertAtBottom(st, 6)`" }],
          hints: ["`Push` تُدخل إلى الرأس. متى يكون الرأس هو القاع أيضًا؟", "القيمة التي تدخل راصّة فارغة تصير في القاع.", "أفرغ `st` إلى `temp`، وأدخل `x`. ماذا بقي؟"],
          steps: ["ننقل كل القيم إلى `temp`.", "نُدخل `x` إلى `st` وهي فارغة.", "نعيد القيم من `temp`، فتصير فوق `x` بترتيبها الأصلي."],
          code: BOTTOM, prove: { run: BOTTOM_RUN([8, 3], 6), out: "[8,3,6]\n" },
          efficiency: "`O(n)`: ننقل كل القيم مرتين. للمقارنة: `Push` إلى الرأس `O(1)`.",
          tests: [T("راصّة فارغة، `x = 6`", BOTTOM_RUN([], 6), "[6]"), T("قيمة واحدة: `[4]`، `x = 4`", BOTTOM_RUN([4], 4), "[4,4]")],
          mistakes: ["إدخال `x` بعد إرجاع القيم: تصير في الرأس.", "إدخال `x` إلى `st` قبل النقل: تنتقل مع القيم وتعود معها إلى الرأس."],
          note: "طريقة أخرى صحيحة: ندخل `x` إلى `temp` بعد النقل. هي أول من يعود إلى `st`، فتصل إلى القاع.",
          alternative: { why: "بالتراجعية: إن كانت الراصّة فارغة نُدخل `x`، وإلا نُخرج الرأس، نحلّ المسألة للباقي، ثم نعيد الرأس.", code: BOTTOM_REC, run: BOTTOM_RUN([8, 3], 6), out: "[8,3,6]\n" },
        }),
        EXERCISE({
          level: "متوسط", title: "هل الراصّتان متساويتان؟", ask: "اكتب العملية `AreEqual` التي تعيد `true` إذا كانت في الراصّتين القيم نفسها، بالترتيب نفسه وبالطول نفسه.",
          signature: "public static bool AreEqual(Stack<int> s1, Stack<int> s2)", input: "راصّتان منفصلتان `s1` و `s2` (ليستا اسمين للراصّة نفسها).", output: "`true` أو `false`. في المثال: `false`، لأنّ القيمة التي في القاع مختلفة.", keep: true, keepNote: "الراصّتان معًا.",
          before: [{ kind: "stack", items: [5, 2, 7], label: "`s1`" }, { kind: "stack", items: [5, 2, 1], label: "`s2`" }], figure: "المثال",
          hints: ["هل يكفي أن تكتب `s1 == s2`؟ ماذا يقارن هذا الشرط؟", "أخرج قيمة من كل راصّة في الدورة نفسها. ماذا تعني حلقة انتهت وواحدة من الراصّتين غير فارغة؟", "كل راصّة تحتاج إلى راصّة مساعدة خاصة بها، والجواب يُحفظ في متغيّر حتى نهاية الإرجاع."],
          steps: ["ما دامت الراصّتان غير فارغتين، نُخرج قيمة من كل منهما ونقارن.", "إن اختلفتا يصير `same` هو `false`. نكمل الحلقة ولا نخرج منها.", "بعد الحلقة: إن بقي شيء في إحداهما فالطولان مختلفان.", "نعيد القيم إلى الراصّتين، كل واحدة من مساعدتها، ثم نعيد `same`."],
          code: EQUAL, prove: { run: EQUAL_RUN([5, 2, 7], [5, 2, 1]), out: "False\n[5,2,7]\n[5,2,1]\n" },
          efficiency: "`O(n)`، حيث `n` طول الراصّة الأقصر: الحلقة تتوقّف حين تفرغ إحداهما، والإرجاع يعيد ما أُخرج فقط.",
          tests: [T("راصّتان فارغتان", EQUAL_RUN([], []), "True\n[]\n[]"), T("واحدة أطول: `[1,2]` و `[1]`", EQUAL_RUN([1, 2], [1]), "False\n[1,2]\n[1]"), T("متساويتان: `[3,3]` و `[3,3]`", EQUAL_RUN([3, 3], [3, 3]), "True\n[3,3]\n[3,3]")],
          mistakes: ["الشرط `s1 == s2` يفحص هل الاسمان للراصّة نفسها، ولا يقارن القيم.", "الحلقة `while (!s1.IsEmpty())` وحدها: إن كانت `s2` أقصر يتوقّف البرنامج بخطأ.", "نسيان الفحص بعد الحلقة: `[1,2]` و `[1]` تظهران متساويتين."],
        }),
      ),
    },
    {
      num: 93, title: "تمارين متقدّمة",
      objective: "أن تقارن قيمًا متجاورة، وأن تُدخل بشرط، وأن تكتب عملية تراجعية تحافظ على الراصّة.",
      keywords: ["تناوب", "إدخال مرتّب", "تراجعية"],
      blocks: BANK(
        EXERCISE({
          level: "متقدّم", title: "زوجي وفردي بالتناوب", ask: "الراصّة **متناوبة** إذا كان بين كل قيمتين متجاورتين واحدة زوجية وواحدة فردية. اكتب العملية `IsAlternating` التي تفحص ذلك.",
          signature: "public static bool IsAlternating(Stack<int> st)", input: "راصّة `st`. مثال: `[4,7,2,9]`", output: "`true` إذا كانت متناوبة. في المثال: `true`. راصّة فارغة أو فيها قيمة واحدة: `true`.", keep: true,
          hints: ["كيف ترى قيمتين متجاورتين معًا؟", "بعد أن تُخرج `x`، القيمة التي كانت تحتها هي `st.Top()`. متى لا توجد قيمة كهذه؟", "الفرق بين قيمتين من النوع نفسه زوجي دائمًا، حتى للأعداد السالبة."],
          steps: ["نُخرج `x` ونقارنها بالرأس الجديد، بعد أن نفحص أنّ الراصّة لم تفرغ.", "إن كان الفرق زوجيًا فالقيمتان من النوع نفسه، ويصير `ok` هو `false`.", "ننقل `x` إلى `temp` في كل الأحوال.", "نعيد القيم، ثم نعيد `ok`."],
          code: ALTERNATING, trace: { run: ALTERNATING_RUN([4, 7, 5]), given: "الراصّة `st = [4,7,5]`، والاستدعاء `IsAlternating(st)`." },
          efficiency: "`O(n)`: مرور واحد وإرجاع واحد، وفي كل دورة مقارنة واحدة.",
          tests: [T("راصّة فارغة", ALTERNATING_RUN([]), "True\n[]"), T("قيمة واحدة: `[6]`", ALTERNATING_RUN([6]), "True\n[6]"), T("قيم سالبة: `[-3,2,-1]`", ALTERNATING_RUN([-3, 2, -1]), "True\n[-3,2,-1]"), T("الخلل في القاع: `[1,2,4]`", ALTERNATING_RUN([1, 2, 4]), "False\n[1,2,4]")],
          mistakes: ["الشرط `x % 2 == 1` لفحص الفردي: للعدد `-3` الباقي هو `-1`، فيفشل الفحص.", "استدعاء `st.Top()` بعد إخراج القيمة الأخيرة: البرنامج يتوقّف بخطأ.", "كتابة `return false;` داخل الحلقة: القيم التي في `temp` تضيع."],
        }),
        EXERCISE({
          level: "متقدّم", title: "إدخال إلى راصّة مرتّبة", ask: "الراصّة مرتّبة: الأصغر في الرأس والأكبر في القاع. اكتب العملية `InsertSorted` التي تُدخل `x` في مكانها، فتبقى الراصّة مرتّبة.",
          signature: "public static void InsertSorted(Stack<int> st, int x)", input: "راصّة `st` مرتّبة تصاعديًا من الرأس (قد تكون فارغة)، وعدد `x`.", output: "الراصّة `st` مرتّبة وفيها `x`.", keep: false, keepNote: "تُضاف قيمة واحدة في مكانها.",
          before: [{ kind: "stack", items: [2, 5, 9], label: "قبل" }], after: [{ kind: "stack", items: [2, 5, 7, 9], label: "بعد `InsertSorted(st, 7)`" }],
          hints: ["أي قيم يجب أن تكون فوق `x`؟", "انقل إلى `temp` القيم الأصغر من `x` فقط، وتوقّف.", "بعد التوقّف مكان `x` هو الرأس الحالي. لا تنسَ أنّ الحلقة قد تتوقّف لأنّ الراصّة فرغت."],
          steps: ["ما دامت الراصّة غير فارغة والرأس أصغر من `x`، ننقل الرأس إلى `temp`.", "نُدخل `x`: كل ما تحتها أكبر منها أو يساويها.", "نعيد القيم الصغيرة من `temp` فوقها."],
          code: INSERT_SORTED, trace: { run: INSERT_RUN([2, 5, 9], 7), given: "الراصّة `st = [2,5,9]`، والاستدعاء `InsertSorted(st, 7)`." },
          efficiency: "`O(n)` في أسوأ حالة، حين تكون `x` هي الأكبر وتخرج كل القيم. أفضل حالة `O(1)`: `x` أصغر من الرأس أو تساويه.",
          tests: [T("راصّة فارغة، `x = 4`", INSERT_RUN([], 4), "[4]"), T("الأصغر: `[3,6]`، `x = 1`", INSERT_RUN([3, 6], 1), "[1,3,6]"), T("الأكبر: `[3,6]`، `x = 8`", INSERT_RUN([3, 6], 8), "[3,6,8]"), T("قيمة موجودة: `[3,6]`، `x = 6`", INSERT_RUN([3, 6], 6), "[3,6,6]")],
          mistakes: ["كتابة `st.Top() < x && !st.IsEmpty()`: الترتيب معكوس، و `Top` تُستدعى على راصّة فارغة.", "إفراغ الراصّة كلها إلى `temp` ثم إدخال `x` فورًا: تصير `x` في القاع، حتى لو لم تكن الأكبر."],
        }),
        EXERCISE({
          level: "متقدّم", title: "عدّ بالتراجعية", ask: "اكتب عملية **تراجعية** `CountBigger` تعيد كم قيمة في الراصّة أكبر من `num`. لا تستعمل حلقة ولا راصّة مساعدة.",
          signature: "public static int CountBigger(Stack<int> st, int num)", input: "راصّة `st` وعدد `num`. مثال: `[8,3,6]` و `num = 5`", output: "عدد القيم الأكبر من `num`. في المثال: 2", keep: true,
          hints: ["ما الجواب لراصّة فارغة؟", "أخرج الرأس إلى متغيّر محلّي. من يحسب الجواب لبقية الراصّة؟", "أين تكتب `st.Push(x)`: قبل الاستدعاء التراجعي أم بعده؟ جرّب على ورقة ما يحدث لو كتبته قبله."],
          steps: ["شرط التوقّف: راصّة فارغة تعيد 0.", "نُخرج الرأس إلى `x` ونستدعي العملية لبقية الراصّة.", "بعد أن يرجع الاستدعاء نعيد `x` إلى الراصّة.", "إن كانت `x` أكبر من `num` نزيد العدد بواحد."],
          code: COUNT_BIGGER, trace: { run: BIGGER_RUN([8, 3, 6], 5), given: "الراصّة `st = [8,3,6]`، والاستدعاء `CountBigger(st, 5)`." },
          efficiency: "`O(n)`: استدعاء واحد لكل قيمة، وفي كل استدعاء عدد ثابت من الأوامر.",
          tests: [T("راصّة فارغة، `num = 5`", BIGGER_RUN([], 5), "0\n[]"), T("كلها تساوي `num`: `[5,5]`", BIGGER_RUN([5, 5], 5), "0\n[5,5]"), T("قيم سالبة: `[-1,-8]`، `num = -3`", BIGGER_RUN([-1, -8], -3), "1\n[-1,-8]")],
          mistakes: ["إرجاع `x` إلى الراصّة قبل الاستدعاء: الراصّة لا تصغر، والاستدعاءات لا تنتهي.", "كتابة `return 1 + CountBigger(st, num);` قبل `st.Push(x)`: القيمة لا ترجع أبدًا."],
        }),
      ),
    },
    {
      num: 94, title: "تمارين بمستوى البجروت",
      objective: "أن تحلّ أسئلة مركّبة: فهم وصف، كتابة، وتعليل النجاعة.",
      keywords: ["مستوى البجروت", "متتالية متساوية", "كائنات", "ماذا تنفّذ"],
      blocks: [
        XP("أسئلة «مستوى البجروت» كتبناها بأسلوب أسئلة الامتحان. هي **ليست** أسئلة رسمية."),
        ...BANK(
          EXERCISE({
            level: "مستوى البجروت", title: "أطول سلسلة متساوية", ask: "**سلسلة متساوية** هي قيم متجاورة ومتساوية في الراصّة. اكتب العملية `LongestRun` التي تعيد طول أطول سلسلة متساوية، ثم حدّد نجاعتها وعلّل.",
            signature: "public static int LongestRun(Stack<int> st)", input: "راصّة `st`. مثال: `[4,4,7,7,7,4]`", output: "طول أطول سلسلة متساوية. في المثال: 3 (القيمة 7). راصّة فارغة: 0.", keep: true,
            hints: ["أي معلومات تحتاج إلى حفظها أثناء المرور؟", "ثلاثة متغيّرات: القيمة السابقة، طول السلسلة الحالية، وأفضل طول حتى الآن.", "حين تتغيّر القيمة تبدأ سلسلة جديدة طولها 1، لا 0."],
            steps: ["راصّة فارغة: نعيد 0 فورًا، ولم نُخرج شيئًا.", "نُخرج القيم واحدة واحدة. قيمة تساوي السابقة تزيد `run`، وقيمة مختلفة تعيده إلى 1.", "بعد كل قيمة نحدّث `best`، فلا ننسى سلسلة تنتهي في القاع.", "نعيد القيم إلى الراصّة ونعيد `best`."],
            code: LONGEST, trace: { run: LONGEST_RUN([4, 7, 7]), given: "الراصّة `st = [4,7,7]`، والاستدعاء `LongestRun(st)`." },
            efficiency: "`O(n)`: مرور واحد للفحص ومرور واحد للإرجاع. لا نعدّ كل سلسلة من جديد.",
            tests: [T("راصّة فارغة", LONGEST_RUN([]), "0\n[]"), T("قيمة واحدة: `[9]`", LONGEST_RUN([9]), "1\n[9]"), T("كلها متساوية: `[2,2,2]`", LONGEST_RUN([2, 2, 2]), "3\n[2,2,2]"), T("الأطول في القاع: `[4,7,7]`", LONGEST_RUN([4, 7, 7]), "2\n[4,7,7]")],
            mistakes: ["تحديث `best` فقط حين تتغيّر القيمة: السلسلة التي في القاع لا تُحسب.", "عدّ كل ظهور للقيمة في الراصّة: في `[4,4,7,7,7,4]` القيمة 4 تظهر ثلاث مرات، لكنها ليست كلها متجاورة."],
          }),
          EXERCISE({
            level: "مستوى البجروت", title: "صندوق من وسط الكومة", ask: "في مخزن توضع الصناديق في كومة، ولكل صندوق رمز ووزن. لإخراج صندوق يجب أن نرفع كل ما فوقه، ثم نعيد ما رفعناه بالترتيب نفسه. اكتب العملية `TakeOut` التي تُخرج الصندوق الذي رمزه `code`، وتعيد كم صندوقًا رفعنا من فوقه.",
            signature: `${BOX.trim()}\n\npublic static int TakeOut(Stack<Box> st, string code)`, input: "راصّة `st` من الكائنات `Box`، ورموزها مختلفة، ونص `code`.", output: "عدد الصناديق التي رُفعت. إن لم يوجد الرمز: `-1`، والكومة لا تتغيّر. في المثال: 2", keep: false, keepNote: "يخرج صندوق واحد، والباقي بترتيبه.",
            before: [{ kind: "stack", items: ["A", "B", "C", "D"], label: "رموز الصناديق قبل" }], after: [{ kind: "stack", items: ["A", "B", "D"], label: "بعد `TakeOut(st, \"C\")`" }],
            hints: ["أين تضع الصناديق التي رفعتها؟", "الحلقة تتوقّف لسببين: فرغت الكومة، أو وجدنا الصندوق.", "ابدأ بجواب `-1`. متى يتغيّر؟ وهل يدخل الصندوق المطلوب إلى `temp`؟"],
            steps: ["`result` يبدأ من `-1`، وهو جواب «لم نجد».", "نُخرج صندوقًا. إن كان هو المطلوب نحفظ في `result` عدد ما رفعناه قبله، ولا ننقله إلى `temp`.", "إن لم يكن هو، ننقله إلى `temp` ونزيد العدّاد.", "في كل الأحوال نعيد ما في `temp` إلى `st`."],
            code: TAKE_OUT, lib: BOX, prove: { lib: BOX, run: TAKE_RUN(["A", "B", "C", "D"], "C"), out: "2\nA B D \n" },
            efficiency: "`O(n)` في أسوأ حالة: الصندوق في القاع أو غير موجود، فنرفع كل الصناديق ونعيدها. أفضل حالة `O(1)`: الصندوق في الرأس.",
            tests: [
              { given: "الصندوق في الرأس: `A` من `[A,B]`", run: TAKE_RUN(["A", "B"], "A"), out: "0\nB \n", result: "`0`، وتبقى `[B]`" },
              { given: "رمز غير موجود: `X`، والكومة `[A,B]`", run: TAKE_RUN(["A", "B"], "X"), out: "-1\nA B \n", result: "`-1`، وتبقى `[A,B]`" },
              { given: "كومة فارغة", run: TAKE_RUN([], "A"), out: "-1\n\n", result: "`-1`" },
            ],
            mistakes: ["نقل الصندوق المطلوب أيضًا إلى `temp`: يعود إلى الكومة.", "كتابة `return lifted;` عند إيجاد الصندوق: الصناديق التي رُفعت لا ترجع.", "مقارنة كائن بنص: `b == code` لا يصحّ. نقارن `b.GetCode()`."],
          }),
        ),
        XH("مستوى البجروت — ماذا تنفّذ العملية؟", 3),
        XCS(SECRET),
        proved(SHORT("ما القيمة التي تعيدها `Secret(s)` للراصّة `s = [4,9,2,6,1]`؟", "3", "4 تدخل `h`، ثم 9 تُخرجها. 2 تدخل، ثم 6 تُخرجها. 1 تدخل فوق 6. يبقى في `h`: `[1,6,9]`، والعدد 3.", { hints: ["ارسم `h` بعد كل دورة من الحلقة الخارجية.", "حين تصل 9، ماذا يحدث للقيمة 4؟"] }), { code: SECRET, run: SECRET_RUN([4, 9, 2, 6, 1]), out: "3" }),
        proved(MC("ماذا تعدّ العملية `Secret`؟", ["*القيم التي هي أكبر من كل القيم التي تحتها في `s`", "القيم التي هي أكبر من القيمة التي تحتها مباشرة", "القيم المختلفة في `s`", "طول أطول سلسلة مرتّبة في `s`"], "قيمة تبقى في `h` فقط إذا لم تأتِ بعدها، أي تحتها، قيمة أكبر منها أو تساويها. للراصّة `[3,1,5,2,6]` تعيد العملية 1 (القيمة 6 فقط). الخيار الثاني يعدّ 3 و5 أيضًا، والثالث يعطي 5، والرابع يعطي 2.", { hints: ["جرّب `[3,1,5,2,6]`، واحسب بكل خيار."] }),
          { code: SECRET, run: SECRET_RUN([3, 1, 5, 2, 6]), out: "1", loose: true }),
        MC("ما درجة نجاعة `Secret` لراصّة فيها `n` قيم؟", ["`O(n²)`، لأنّ فيها حلقة داخل حلقة", "*`O(n)`، لأنّ كل قيمة تدخل `h` مرة وتخرج منها مرة على الأكثر", "`O(1)`، لأنّ عمليات الراصّة كلها `O(1)`", "`O(log n)`، لأنّ `h` تصغر في كل دورة"], "الحلقة الداخلية قد تعمل كثيرًا في دورة واحدة، لكنّ مجموع كل إخراجاتها لا يزيد على `n`. حلقة داخل حلقة ليست دائمًا `O(n²)`: نعدّ المجموع.", { hints: ["كم مرة يمكن أن تخرج القيمة 4 من `h`؟"] }),
        SOLUTION({
          title: "حل: ماذا تنفّذ `Secret`؟", steps: ["الحلقة الخارجية تأخذ قيم `s` من الرأس إلى القاع.", "الحلقة الداخلية تُخرج من `h` كل قيمة لا تزيد على `x`: تحتها في `s` قيمة أكبر منها أو تساويها.", "في النهاية تبقى في `h` القيم التي لا توجد تحتها قيمة أكبر أو مساوية، و `count` هو عددها.", "العملية تُفرغ `s`. إن أردنا الحفاظ عليها نستدعي العملية على نسخة."],
          trace: { code: SECRET, run: SECRET_RUN([4, 9, 2, 6, 1]), given: "الراصّة `s = [4,9,2,6,1]`، والاستدعاء `Secret(s)`." },
          code: SECRET, efficiency: "`O(n)`: `n` إدخالات إلى `h`، وعلى الأكثر `n` إخراجات منها.",
          tests: [{ given: "راصّة فارغة", run: SECRET_RUN([]), out: "0" }, { given: "كلها متساوية: `[5,5,5]`", run: SECRET_RUN([5, 5, 5]), out: "1" }],
        }),
      ],
    },
  ] } },
];
