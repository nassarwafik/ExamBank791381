// بنك تمارين الوحدة 6 — الأشجار الثنائية (ليس من الكتاب). كل حل وكل حالة طرفية تُشغَّل بالمترجم الحقيقي.
import { XP, XH, XCS, FIG, MC, SHORT, BANK, EXERCISE, proved, treeOf } from "../dsl.mjs";
import { COPY_TREE } from "../extra/u06.mjs";

/** يكتب الشجرة نصًّا: 5(3,7)، والابن غير الموجود «-». به نُثبت أنّ الشجرة بعد التشغيل هي الشجرة المرسومة. */
export const SHOW = `
static string Show(BinNode<int> bt)
{
    if (bt == null)
        return "-";
    if (!bt.HasLeft() && !bt.HasRight())
        return bt.GetValue().ToString();
    return bt.GetValue() + "(" + Show(bt.GetLeft()) + "," + Show(bt.GetRight()) + ")";
}`;
export const shown = t => (t === null || t === undefined ? "-" : !Array.isArray(t) ? String(t) : t[1] == null && t[2] == null ? String(t[0]) : t[0] + "(" + shown(t[1]) + "," + shown(t[2]) + ")");
export const print = call => "\nConsole.Write(" + call + ");";
export const tree = (t, label, more = {}) => ({ kind: "tree", tree: t, label, ...more });

// ── مبتدئ ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const COUNT_VALUE = `
public static int CountValue(BinNode<int> bt, int x)
{
    if (bt == null)
        return 0;
    int count = CountValue(bt.GetLeft(), x) + CountValue(bt.GetRight(), x);
    if (bt.GetValue() == x)
        count++;
    return count;
}`;
const CV = [4, [7, 4, 2], [4, null, 9]];
const MIN_LEAF = `
public static int MinLeaf(BinNode<int> bt)
{
    if (!bt.HasLeft() && !bt.HasRight())
        return bt.GetValue();
    if (!bt.HasLeft())
        return MinLeaf(bt.GetRight());
    if (!bt.HasRight())
        return MinLeaf(bt.GetLeft());
    return Math.Min(MinLeaf(bt.GetLeft()), MinLeaf(bt.GetRight()));
}`;
const ML = [2, [9, 6, null], [1, 8, 5]];
const NO_SINGLE = `
public static bool NoSingleChild(BinNode<int> bt)
{
    if (bt == null)
        return true;
    if (bt.HasLeft() != bt.HasRight())
        return false;
    return NoSingleChild(bt.GetLeft()) && NoSingleChild(bt.GetRight());
}`;
const HALF_FLIP = `
public static void Go(BinNode<int> bt)
{
    if (bt == null)
        return;
    Console.Write(bt.GetValue() + " ");
    Go(bt.GetRight());
    Go(bt.GetLeft());
}`;
// ── متوسط ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const AVERAGE = `
public static int Sum(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    return bt.GetValue() + Sum(bt.GetLeft()) + Sum(bt.GetRight());
}

public static int Count(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    return 1 + Count(bt.GetLeft()) + Count(bt.GetRight());
}

public static double Average(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    return (double)Sum(bt) / Count(bt);
}`;
const ADD_CHILD = `
public static void AddMissingChild(BinNode<int> bt)
{
    if (bt == null)
        return;
    AddMissingChild(bt.GetLeft());
    AddMissingChild(bt.GetRight());
    if (bt.HasLeft() && !bt.HasRight())
        bt.SetRight(new BinNode<int>(0));
    else if (!bt.HasLeft() && bt.HasRight())
        bt.SetLeft(new BinNode<int>(0));
}`;
const AC = [5, [3, 1, null], [8, null, [6, 4, 2]]], AC2 = [5, [3, 1, 0], [8, 0, [6, 4, 2]]];
const REMOVE_X = `
public static BinNode<int> RemoveLeavesWith(BinNode<int> bt, int x)
{
    if (bt == null)
        return null;
    if (!bt.HasLeft() && !bt.HasRight() && bt.GetValue() == x)
        return null;
    bt.SetLeft(RemoveLeavesWith(bt.GetLeft(), x));
    bt.SetRight(RemoveLeavesWith(bt.GetRight(), x));
    return bt;
}`;
const RX = [2, [2, 2, null], [7, 2, 5]], RX2 = [2, 2, [7, null, 5]];
const ALTERNATE = `
public static bool IsAlternating(BinNode<int> bt)
{
    if (bt == null)
        return true;
    bool even = bt.GetValue() % 2 == 0;
    if (bt.HasLeft() && (bt.GetLeft().GetValue() % 2 == 0) == even)
        return false;
    if (bt.HasRight() && (bt.GetRight().GetValue() % 2 == 0) == even)
        return false;
    return IsAlternating(bt.GetLeft()) && IsAlternating(bt.GetRight());
}`;
// ── متقدّم ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const MERGE = `
public static BinNode<int> MergeTrees(BinNode<int> t1, BinNode<int> t2)
{
    if (t1 == null)
        return CopyTree(t2);
    if (t2 == null)
        return CopyTree(t1);
    return new BinNode<int>(MergeTrees(t1.GetLeft(), t2.GetLeft()),
                            t1.GetValue() + t2.GetValue(),
                            MergeTrees(t1.GetRight(), t2.GetRight()));
}`;
const MA = [1, [3, 5, null], 2], MB = [2, 1, [4, null, 7]], MC2 = [3, [4, 5, null], [6, null, 7]];
const HEIGHT = `
public static int Height(BinNode<int> bt)
{
    if (bt == null)
        return -1;
    return 1 + Math.Max(Height(bt.GetLeft()), Height(bt.GetRight()));
}`;
const BALANCED = `
public static bool IsBalanced(BinNode<int> bt)
{
    if (bt == null)
        return true;
    int hl = Height(bt.GetLeft());
    int hr = Height(bt.GetRight());
    if (Math.Abs(hl - hr) > 1)
        return false;
    return IsBalanced(bt.GetLeft()) && IsBalanced(bt.GetRight());
}`;
const BALANCED_FAST = `
// تعيد ارتفاع الشجرة، أو -2 إذا وجدت فيها خلية غير متوازنة
public static int HeightOrFail(BinNode<int> bt)
{
    if (bt == null)
        return -1;
    int hl = HeightOrFail(bt.GetLeft());
    int hr = HeightOrFail(bt.GetRight());
    if (hl == -2 || hr == -2 || Math.Abs(hl - hr) > 1)
        return -2;
    return 1 + Math.Max(hl, hr);
}

public static bool IsBalanced(BinNode<int> bt)
{
    return HeightOrFail(bt) != -2;
}`;
const BAL_YES = [5, [3, 1, null], 8], BAL_NO = [5, [3, [2, 1, null], null], [8, null, [9, null, 10]]];
const MAX_LEVEL = `
public static int MaxLevelSum(BinNode<int> bt)
{
    Queue<BinNode<int>> q = new Queue<BinNode<int>>();
    q.Insert(bt);
    int max = bt.GetValue();
    int now = 1, next = 0, sum = 0;
    while (!q.IsEmpty())
    {
        BinNode<int> t = q.Remove();
        sum += t.GetValue();
        now--;
        if (t.HasLeft())
        {
            q.Insert(t.GetLeft());
            next++;
        }
        if (t.HasRight())
        {
            q.Insert(t.GetRight());
            next++;
        }
        if (now == 0) // انتهى المستوى
        {
            max = Math.Max(max, sum);
            now = next;
            next = 0;
            sum = 0;
        }
    }
    return max;
}`;
const LV = [6, [9, 1, 2], [4, null, 3]];
// ── مستوى البجروت ─────────────────────────────────────────────────────────────────────────────────────────────────────
const LEAVES_CHAIN = `
// تضيف أوراق الشجرة إلى بداية السلسلة Head، وتعيد الرأس الجديد
public static Node<int> AddLeaves(BinNode<int> bt, Node<int> Head)
{
    if (bt == null)
        return Head;
    if (!bt.HasLeft() && !bt.HasRight())
        return new Node<int>(bt.GetValue(), Head);
    Head = AddLeaves(bt.GetRight(), Head);
    return AddLeaves(bt.GetLeft(), Head);
}

public static Node<int> LeavesChain(BinNode<int> bt)
{
    return AddLeaves(bt, null);
}`;
const SHOW_CHAIN = `
static string ShowChain(Node<int> Head)
{
    string s = "[";
    while (Head != null)
    {
        s += Head.GetValue();
        if (Head.HasNext())
            s += ",";
        Head = Head.GetNext();
    }
    return s + "]";
}`;
const LC = [7, [4, 2, [8, 5, null]], [9, null, 6]];
const SUM_TREE = `
public static int Sum(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    return bt.GetValue() + Sum(bt.GetLeft()) + Sum(bt.GetRight());
}

public static bool IsSumTree(BinNode<int> bt)
{
    if (bt == null || (!bt.HasLeft() && !bt.HasRight()))
        return true;
    if (bt.GetValue() != Sum(bt.GetLeft()) + Sum(bt.GetRight()))
        return false;
    return IsSumTree(bt.GetLeft()) && IsSumTree(bt.GetRight());
}`;
const SUM_TREE_FAST = `
// مجموع قيم شجرة نعرف أنّها شجرة مجاميع
public static int Total(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    if (!bt.HasLeft() && !bt.HasRight())
        return bt.GetValue();
    return 2 * bt.GetValue();
}

public static bool IsSumTree(BinNode<int> bt)
{
    if (bt == null || (!bt.HasLeft() && !bt.HasRight()))
        return true;
    if (!IsSumTree(bt.GetLeft()) || !IsSumTree(bt.GetRight()))
        return false;
    return bt.GetValue() == Total(bt.GetLeft()) + Total(bt.GetRight());
}`;
const ST = [20, [6, 2, 4], [4, null, 4]], ST_BAD = [12, [6, 2, 4], 6];
const TOPS = `
public static int What(BinNode<int> bt, int x)
{
    if (bt == null)
        return 0;
    if (bt.GetValue() > x)
        return 1 + What(bt.GetLeft(), bt.GetValue())
                 + What(bt.GetRight(), bt.GetValue());
    return What(bt.GetLeft(), x) + What(bt.GetRight(), x);
}`;
const TT = [5, [3, 8, 4], [7, 6, [2, null, 9]]];

export default [
  { lesson: { num: 95, title: "بنك التمارين", pages: [
    {
      num: 91, title: "مبتدئ",
      objective: "أن تكتب عمليات قصيرة تعدّ وتبحث وتفحص شرطًا على كل خلية.",
      keywords: ["بنك التمارين", "عدّ", "أصغر ورقة", "ابن واحد"],
      blocks: [
        XP("اكتب كل حل في دفترك أو في محرر C# أولًا. إذا توقّفت، افتح تلميحًا **واحدًا** وجرّب من جديد قبل أن تفتح الحل."),
        ...BANK(
          EXERCISE({
            level: "مبتدئ", title: "كم مرة تظهر القيمة؟",
            ask: "اكتب عملية تتلقّى شجرة ثنائية وقيمة `x`، وتعيد عدد الخلايا التي قيمتها `x`.",
            signature: "public static int CountValue(BinNode<int> bt, int x)",
            input: "شجرة ثنائية `bt` (قد تكون فارغة) وعدد صحيح `x`.", output: "عدد الخلايا التي قيمتها `x`. إذا لم تظهر القيمة: 0.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree(CV, "للقيمة `x = 4` الجواب 3", { hi: ["", "LL", "R"] })], figure: "المثال",
            hints: ["ماذا تعيد العملية لشجرة فارغة؟", "كل خلية تجمع ما يعيده ابناها. ماذا تضيف هي، ومتى؟", "هل تتوقّف حين تجد القيمة؟ قد تظهر مرة أخرى تحتها."],
            steps: ["الشجرة الفارغة تعيد 0.", "نجمع عدد مرات الظهور في الجهتين.", "إذا كانت قيمة الخلية الحالية `x` نضيف 1.", "نكمل إلى الأبناء حتى إذا وجدنا القيمة، لأنّنا نعدّ ولا نبحث فقط."],
            code: COUNT_VALUE, prove: { run: treeOf("bt", CV) + print("CountValue(bt, 4)"), out: "3" },
            efficiency: "`O(n)`: كل خلية تُفحص مرة واحدة، حتى إذا وجدنا القيمة في الجذر.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + print("CountValue(bt, 4)"), out: "0" },
              { given: "القيمة غير موجودة: `x = 10`", run: treeOf("bt", CV) + print("CountValue(bt, 10)"), out: "0" },
              { given: "ثلاث خلايا قيمتها كلها 6، و `x = 6`", run: treeOf("bt", [6, 6, 6]) + print("CountValue(bt, 6)"), out: "3" },
            ],
            mistakes: ["كتابة `return 1;` عند أول ظهور: نخسر كل ما تحت الخلية."],
          }),
          EXERCISE({
            level: "مبتدئ", title: "أصغر ورقة",
            ask: "اكتب عملية تتلقّى شجرة ثنائية **غير فارغة** وتعيد أصغر قيمة من بين قيم **الأوراق** فقط.",
            signature: "public static int MinLeaf(BinNode<int> bt)",
            input: "شجرة ثنائية `bt` غير فارغة.", output: "أصغر قيمة مخزّنة في ورقة.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree(ML, "الأوراق 6 و8 و5: الجواب 5. الخلية 1 ليست ورقة", { hi: ["LL", "RL", "RR"] })], figure: "المثال",
            hints: ["ما الجواب إذا كان الجذر نفسه ورقة؟", "إذا كان للخلية ابن واحد فقط، من أين يأتي الجواب؟", "هناك أربع حالات: ورقة، ابن أيمن فقط، ابن أيسر فقط، ابنان."],
            steps: ["الورقة تعيد قيمتها: هذا شرط التوقّف.", "خلية لها ابن واحد: الجواب هو جواب هذا الابن.", "خلية لها ابنان: الجواب هو الأصغر من بين جوابي الجهتين.", "لا نستدعي العملية أبدًا على `null`، لأنّ الشجرة الفارغة ليس فيها ورقة."],
            code: MIN_LEAF, prove: { run: treeOf("bt", ML) + print("MinLeaf(bt)"), out: "5" },
            efficiency: "`O(n)`: يجب أن نصل إلى كل ورقة، وللوصول إليها نمرّ على كل الخلايا.",
            tests: [
              { given: "خلية واحدة قيمتها 7", run: treeOf("bt", 7) + print("MinLeaf(bt)"), out: "7" },
              { given: "شجرة مائلة: 1 ثم 3 ثم 9، والورقة 9", run: treeOf("bt", [1, [3, 9, null], null]) + print("MinLeaf(bt)"), out: "9" },
              { given: "الأوراق سالبة: `-2` و `-6`", run: treeOf("bt", [4, -2, -6]) + print("MinLeaf(bt)"), out: "-6" },
            ],
            mistakes: ["إعادة 0 للشجرة الفارغة: يصير 0 أصغر من كل ورقة موجبة، فيخرج جواب غير موجود في الشجرة.", "مقارنة قيمة الأب أيضًا: المطلوب الأوراق فقط."],
          }),
          EXERCISE({
            level: "مبتدئ", title: "لا أحد له ابن واحد",
            ask: "اكتب عملية تفحص هل كل خلية في الشجرة هي ورقة أو لها ابنان. إذا وُجدت خلية لها ابن واحد فقط تعيد العملية `false`.",
            signature: "public static bool NoSingleChild(BinNode<int> bt)",
            input: "شجرة ثنائية `bt` (قد تكون فارغة).", output: "`true` إذا لم توجد خلية لها ابن واحد فقط. للشجرة الفارغة `true`.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree([5, 3, [7, 6, 8]], "الجواب `true`"), tree([5, 3, [7, null, 8]], "الجواب `false` بسبب الخلية 7", { hi: ["R"] })], figure: "مثالان",
            hints: ["هذا سؤال «هل كل الخلايا …؟». بأي علامة نركّب جواب الجهتين؟", "متى يكون للخلية ابن واحد فقط؟ قارن بين `HasLeft()` و `HasRight()`.", "إذا اختلف جواب العمليتين فالخلية هي السبب، ولا حاجة إلى أن نكمل."],
            steps: ["الشجرة الفارغة تعيد `true`: لا توجد خلية تخالف الشرط.", "للخلية ابن واحد فقط حين تختلف `HasLeft()` عن `HasRight()`. نعيد `false` فورًا.", "إذا كانت الخلية سليمة نفحص الجهتين ونركّب بالعلامة `&&`."],
            code: NO_SINGLE, prove: { run: treeOf("a", [5, 3, [7, 6, 8]]) + "\n" + treeOf("b", [5, 3, [7, null, 8]]) + print("NoSingleChild(a)") + print("NoSingleChild(b)"), out: "TrueFalse" },
            efficiency: "`O(n)` في أسوأ الحالات: إذا كانت الشجرة سليمة نفحص كل خلاياها. إذا وجدنا خلية مخالفة نتوقّف قبل ذلك.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + print("NoSingleChild(bt)"), out: "True" },
              { given: "خلية واحدة", run: treeOf("bt", 5) + print("NoSingleChild(bt)"), out: "True" },
              { given: "جذر له ابن أيسر فقط", run: treeOf("bt", [5, 3, null]) + print("NoSingleChild(bt)"), out: "False" },
            ],
            mistakes: ["التركيب بالعلامة `||`: جهة واحدة سليمة تخفي خطأ في الجهة الأخرى."],
          }),
        ),
        XH("تتبّع: من يُطبع أولًا؟", 3),
        XCS(HALF_FLIP),
        FIG("الشجرة `bt`", [tree([1, [2, 4, 5], [3, null, 6]], "", { pointers: [["bt", ""]] })]),
        proved(MC("ماذا تطبع `Go(bt)` للشجرة التي في الرسم؟ القيم مكتوبة من اليسار.", ["`[1,2,4,5,3,6]`", "`[4,5,2,6,3,1]`", "*`[1,3,6,2,5,4]`", "`[6,3,1,5,2,4]`"], "الأب يُطبع أولًا كما في `Preorder`، لكنّ الجهة **اليمنى** قبل اليسرى: 1، ثم 3 وابنها 6، ثم 2، ثم 5 قبل 4.", { hints: ["في أي ترتيب كُتبت الأوامر الثلاثة؟"] }), { code: HALF_FLIP, run: treeOf("bt", [1, [2, 4, 5], [3, null, 6]]) + "\nGo(bt);", out: "1 3 6 2 5 4 ", loose: true }),
      ],
    },
    {
      num: 92, title: "متوسط: حساب وفحص",
      objective: "أن تركّب أكثر من نتيجة في عملية واحدة، وأن تقارن كل أب بابنيه.",
      keywords: ["بنك التمارين", "متوسط القيم", "تناوب", "زوجي وفردي"],
      blocks: [
        ...BANK(
          EXERCISE({
            level: "متوسط", title: "متوسط القيم",
            ask: "اكتب عملية تعيد متوسط القيم في شجرة ثنائية، على شكل `double`. للشجرة الفارغة تعيد 0. يجوز أن تكتب عمليات مساعدة.",
            signature: "public static double Average(BinNode<int> bt)",
            input: "شجرة ثنائية `bt` (قد تكون فارغة).", output: "مجموع القيم مقسومًا على عدد الخلايا، مع الكسر.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree([5, [3, 1, null], 9], "المجموع 18 والعدد 4: المتوسط `4.5`")], figure: "المثال",
            hints: ["أي عددين تحتاج لحساب المتوسط؟ عندك عمليتان من الدرس تحسبانهما.", "لماذا لا يكفي أن نأخذ متوسط الجهتين؟ جرّب جهة فيها خلية وجهة فيها ثلاث.", "القسمة بين `int` و `int` تهمل الكسر. ماذا يجب أن تفعل قبل القسمة؟"],
            steps: ["نحسب المجموع بعملية تراجعية وعدد الخلايا بعملية ثانية.", "نعالج الشجرة الفارغة أولًا، حتى لا نقسم على 0.", "نحوّل المجموع إلى `double` قبل القسمة.", "العملية `Average` نفسها **ليست تراجعية**: هي تستدعي العمليتين مرة واحدة على كل الشجرة."],
            code: AVERAGE, prove: { run: treeOf("bt", [5, [3, 1, null], 9]) + print("Average(bt)"), out: "4.5" },
            efficiency: "`O(n)`: تمشيطان كاملان، الأول للمجموع والثاني للعدد. زيارة كل خلية مرتين تبقى خطية.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + print("Average(bt)"), out: "0" },
              { given: "خلية واحدة قيمتها 7", run: treeOf("bt", 7) + print("Average(bt)"), out: "7" },
              { given: "القيمتان `-3` و 4", run: treeOf("bt", [-3, 4, null]) + print("Average(bt)"), out: "0.5" },
            ],
            mistakes: ["كتابة `Sum(bt) / Count(bt)` بلا تحويل: الجواب 4 بدل `4.5`.", "حساب متوسط متوسطي الجهتين: جهة فيها خلية واحدة تأخذ وزن جهة فيها خلايا كثيرة."],
          }),
          EXERCISE({
            level: "متوسط", title: "تناوب زوجي وفردي",
            ask: "شجرة **متناوبة** هي شجرة يختلف فيها كل أب عن كل ابن له: إذا كان الأب زوجيًا فابناه فرديان، وإذا كان فرديًا فابناه زوجيان. اكتب عملية تفحص هل الشجرة متناوبة.",
            signature: "public static bool IsAlternating(BinNode<int> bt)",
            input: "شجرة ثنائية `bt` (قد تكون فارغة).", output: "`true` إذا كانت متناوبة. الشجرة الفارغة وشجرة من خلية واحدة متناوبتان.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree([4, [3, 8, 2], [7, null, 6]], "متناوبة"), tree([4, [3, 8, 5], 7], "ليست متناوبة: 3 و5 فرديان", { hi: ["L", "LR"] })], figure: "مثالان",
            hints: ["من يقارن من؟ هل تحتاج الخلية أن تعرف أباها؟", "الأب يفحص ابنيه، بشرط أنّهما موجودان.", "احفظ في متغيّر `bool` هل الأب زوجي، وقارنه بالجواب نفسه عند كل ابن."],
            steps: ["الشجرة الفارغة تعيد `true`.", "نحفظ في `even` هل قيمة الخلية زوجية.", "لكل ابن موجود: إذا كان جوابه مثل جواب الأب فالشجرة ليست متناوبة.", "إذا نجحت الخلية نفحص الجهتين بالعلامة `&&`."],
            code: ALTERNATE, prove: { run: treeOf("a", [4, [3, 8, 2], [7, null, 6]]) + "\n" + treeOf("b", [4, [3, 8, 5], 7]) + print("IsAlternating(a)") + print("IsAlternating(b)"), out: "TrueFalse" },
            efficiency: "`O(n)`: كل خلية تقارن نفسها بابنين على الأكثر، أي بعدد ثابت من الأوامر.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + print("IsAlternating(bt)"), out: "True" },
              { given: "خلية واحدة", run: treeOf("bt", 3) + print("IsAlternating(bt)"), out: "True" },
              { given: "كل القيم 2", run: treeOf("bt", [2, 2, 2]) + print("IsAlternating(bt)"), out: "False" },
              { given: "أعداد سالبة: الأب `-3` وابناه `-2` و 4", run: treeOf("bt", [-3, -2, 4]) + print("IsAlternating(bt)"), out: "True" },
            ],
            mistakes: ["فحص الفردي بالشرط `% 2 == 1`: في C# باقي قسمة عدد سالب فردي على 2 هو `-1`، فالشرط يفشل. الأسلم `% 2 != 0`.", "قراءة قيمة الابن قبل فحص `HasLeft()`: خطأ في التشغيل عند الأوراق."],
          }),
        ),
      ],
    },
    {
      num: 93, title: "متوسط: تغيير الشكل",
      objective: "أن تضيف خلايا إلى شجرة أو تحذفها بحسب شرط، وأن تعرف كيف تتغيّر الشجرة الأصلية.",
      keywords: ["بنك التمارين", "إدخال بحسب شرط", "حذف بحسب شرط", "SetLeft", "SetRight"],
      blocks: [
        ...BANK(
          EXERCISE({
            level: "متوسط", title: "ابن جديد لمن ينقصه ابن",
            ask: "اكتب عملية تمرّ على الشجرة: كل خلية لها **ابن واحد فقط** تأخذ ابنًا جديدًا قيمته 0 في الجهة الناقصة. الأوراق لا تتغيّر.",
            signature: "public static void AddMissingChild(BinNode<int> bt)",
            input: "شجرة ثنائية `bt` (قد تكون فارغة).", output: "العملية لا تعيد شيئًا. في النهاية لا توجد خلية لها ابن واحد فقط.",
            keep: false, keepNote: "العملية تضيف خلايا إلى الشجرة نفسها، والقيم القديمة تبقى في أماكنها.",
            before: [tree(AC, "قبل: ينقص ابن عند 3 وعند 8", { hi: ["L", "R"] })], after: [tree(AC2, "بعد: ابنان جديدان قيمتهما 0", { hi: ["LR", "RL"] })],
            hints: ["كيف تفرّق بين ورقة وخلية لها ابن واحد؟", "هناك حالتان للابن الناقص. ماذا تفعل في كل واحدة؟", "هل يمكن أن يُحذف الجذر أو يتبدّل؟ لا. لذلك يكفي `void`."],
            steps: ["الشجرة الفارغة: لا شيء نفعله.", "نعالج الجهتين بشكل تراجعي.", "إذا كان الأيسر موجودًا والأيمن ناقصًا نضيف ابنًا أيمن قيمته 0، وبالعكس.", "الجذر لا يتبدّل أبدًا، لذلك لا نعيد شيئًا."],
            code: ADD_CHILD, prove: { run: treeOf("bt", AC) + "\nAddMissingChild(bt);" + print("Show(bt)"), lib: SHOW, out: shown(AC2) }, lib: SHOW,
            efficiency: "`O(n)`: كل خلية أصلية تُزار مرة واحدة، والإضافة `O(1)`.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + "\nAddMissingChild(bt);" + print("Show(bt)"), out: "-", result: "تبقى فارغة" },
              { given: "خلية واحدة", run: treeOf("bt", 5) + "\nAddMissingChild(bt);" + print("Show(bt)"), out: "5", result: "لا تتغيّر: الورقة لا ينقصها شيء" },
              { given: "الجذر 5 وله ابن أيمن 9 فقط", run: treeOf("bt", [5, null, 9]) + "\nAddMissingChild(bt);" + print("Show(bt)"), out: "5(0,9)", result: "يصير للجذر ابن أيسر قيمته 0" },
            ],
            mistakes: ["إضافة ابن كلما كان `!bt.HasLeft()`: هكذا تأخذ الأوراق أبناء أيضًا."],
          }),
          EXERCISE({
            level: "متوسط", title: "حذف أوراق قيمتها `x`",
            ask: "اكتب عملية تحذف من الشجرة كل **ورقة** قيمتها `x`، وتعيد جذر الشجرة بعد الحذف. خلية صارت ورقة **بسبب الحذف** لا تُحذف.",
            signature: "public static BinNode<int> RemoveLeavesWith(BinNode<int> bt, int x)",
            input: "شجرة ثنائية `bt` (قد تكون فارغة) وعدد `x`.", output: "جذر الشجرة بعد الحذف. قد تصير الشجرة فارغة، وعندها تعيد `null`.",
            keep: false, keepNote: "الأوراق التي قيمتها `x` تُحذف من الشجرة نفسها. نستدعي هكذا: `bt = RemoveLeavesWith(bt, x);`.",
            before: [tree(RX, "قبل: `x = 2`", { hi: ["LL", "RL"] })], after: [tree(RX2, "بعد: الخلية 2 في اليسار صارت ورقة، لكنّها بقيت")],
            hints: ["ماذا تعيد العملية لخلية يجب حذفها؟", "من يغيّر المؤشّر إلى الخلية المحذوفة؟", "متى تفحص: قبل أن تنزل إلى الأبناء أم بعد أن تعود؟ اقرأ الجملة الأخيرة في السؤال."],
            steps: ["الشجرة الفارغة تعيد `null`.", "ورقة قيمتها `x` تعيد `null`، فينفصل أبوها عنها.", "نفحص **قبل** الاستدعاءين، حتى لا نحذف خلية صارت ورقة الآن.", "كل خلية أخرى تربط ما أعاده ابناها، ثم تعيد نفسها."],
            code: REMOVE_X, prove: { run: treeOf("bt", RX) + "\nbt = RemoveLeavesWith(bt, 2);" + print("Show(bt)"), lib: SHOW, out: shown(RX2) }, lib: SHOW,
            efficiency: "`O(n)`: كل خلية مرة واحدة، والحذف نفسه تغيير مؤشّر واحد.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + "\nbt = RemoveLeavesWith(bt, 2);" + print("Show(bt)"), out: "-", result: "تبقى فارغة" },
              { given: "خلية واحدة قيمتها 2، و `x = 2`", run: treeOf("bt", 2) + "\nbt = RemoveLeavesWith(bt, 2);" + print("Show(bt)"), out: "-", result: "تصير الشجرة فارغة" },
              { given: "القيمة غير موجودة: `x = 100`", run: treeOf("bt", RX) + "\nbt = RemoveLeavesWith(bt, 100);" + print("Show(bt)"), out: shown(RX), result: "لا تتغيّر الشجرة" },
              { given: "`x` موجود في خلية داخلية فقط: `x = 7`", run: treeOf("bt", RX) + "\nbt = RemoveLeavesWith(bt, 7);" + print("Show(bt)"), out: shown(RX), result: "لا تتغيّر الشجرة: 7 ليست ورقة" },
            ],
            mistakes: ["استدعاء العملية بلا حفظ الجواب: إذا حُذف الجذر يبقى `bt` يشير إلى الخلية القديمة.", "كتابة `bt = null;` داخل العملية: هذا يغيّر نسخة المؤشّر فقط."],
          }),
        ),
      ],
    },
    {
      num: 94, title: "متقدّم",
      objective: "أن تعمل على شجرتين معًا، وأن تستعمل الارتفاع والمستويات في عملية جديدة.",
      keywords: ["بنك التمارين", "دمج شجرتين", "شجرة متوازنة", "مجموع مستوى", "نجاعة"],
      blocks: [
        ...BANK(
          EXERCISE({
            level: "متقدّم", title: "دمج شجرتين",
            ask: "نضع شجرة فوق شجرة: خليتان في **المكان نفسه** تصيران خلية قيمتها مجموعهما. خلية موجودة في شجرة واحدة فقط تبقى كما هي. اكتب عملية تبني شجرة الدمج دون أن تغيّر الشجرتين. يجوز استعمال `CopyTree` من الدرس.",
            signature: "public static BinNode<int> MergeTrees(BinNode<int> t1, BinNode<int> t2)",
            input: "شجرتان `t1` و `t2`. قد تكون إحداهما فارغة أو كلتاهما.", output: "جذر شجرة جديدة، كل خلاياها جديدة.",
            keep: true, keepNote: "الشجرتان لا تتغيّران، والنتيجة لا تشترك معهما في أي خلية.",
            before: [tree(MA, "`t1`"), tree(MB, "`t2`")], after: [tree(MC2, "النتيجة")],
            hints: ["كم حالة هناك للجذرين: كلاهما موجود، واحد فقط، لا أحد؟", "إذا كانت `t1` فارغة، هل يجوز أن نعيد `t2` نفسها؟ فكّر في كلمة «جديدة».", "حين يوجد الجذران: القيمة مجموعهما، والابن الأيسر هو دمج الابنين الأيسرين."],
            steps: ["إذا كانت إحدى الشجرتين فارغة نعيد **نسخة** من الثانية. إذا كانتا فارغتين تعيد `CopyTree` القيمة `null`.", "إذا وُجد الجذران نبني خلية جديدة قيمتها المجموع.", "ابنها الأيسر هو دمج الشجرتين اليسريين، وابنها الأيمن دمج اليمنيين."],
            code: MERGE, prove: { run: treeOf("t1", MA) + "\n" + treeOf("t2", MB) + print("Show(MergeTrees(t1, t2))"), lib: [COPY_TREE, SHOW], out: shown(MC2) }, lib: [COPY_TREE, SHOW],
            efficiency: "`O(n + m)`، حيث `n` و `m` عدد خلايا الشجرتين: كل خلية تُجمع مرة واحدة أو تُنسخ مرة واحدة.",
            tests: [
              { given: "الشجرتان فارغتان", run: print("Show(MergeTrees(null, null))"), out: "-", result: "شجرة فارغة" },
              { given: "`t1` فارغة و `t2` جذرها 2 وابناه 1 و4", run: treeOf("t2", [2, 1, 4]) + "\nBinNode<int> t = MergeTrees(null, t2);\nt.SetValue(50);" + print("Show(t2)"), out: "2(1,4)", result: "نسخة من `t2`. غيّرنا جذر النتيجة إلى 50، و `t2` لم تتغيّر" },
              { given: "خليتان: 5 و `-5`", run: treeOf("t1", 5) + "\n" + treeOf("t2", -5) + print("Show(MergeTrees(t1, t2))"), out: "0", result: "خلية واحدة قيمتها 0" },
            ],
            mistakes: ["كتابة `return t2;` حين تكون `t1` فارغة: النتيجة تشترك مع `t2` في خلايا، وتغيير واحدة يغيّر الأخرى.", "إضافة قيم `t2` إلى `t1` بالأمر `SetValue`: الشجرة الأصلية ضاعت."],
          }),
          EXERCISE({
            level: "متقدّم", title: "هل الشجرة متوازنة؟",
            ask: "نسمّي الشجرة **متوازنة** إذا كان الفرق بين ارتفاع الشجرة الفرعية اليسرى وارتفاع اليمنى 1 على الأكثر، عند **كل** خلية. اكتب عملية تفحص ذلك. يجوز استعمال `Height` من الوحدة.",
            signature: "public static bool IsBalanced(BinNode<int> bt)",
            input: "شجرة ثنائية `bt` (قد تكون فارغة). ارتفاع الشجرة الفارغة `-1`.", output: "`true` إذا كانت متوازنة. الشجرة الفارغة متوازنة.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree(BAL_YES, "متوازنة"), tree(BAL_NO, "ليست متوازنة: الخلل عند 3 وعند 8", { hi: ["L", "R"] })], figure: "مثالان",
            hints: ["هل يكفي أن نفحص الجذر؟ انظر إلى الرسم الثاني.", "ماذا يعيد `Height` لابن غير موجود؟ هل تحتاج حالة خاصّة؟", "افحص الخلية الحالية، ثم اطلب الشيء نفسه من الجهتين."],
            steps: ["الشجرة الفارغة متوازنة.", "نحسب ارتفاع الجهتين. لابن غير موجود الارتفاع `-1`، فلا نحتاج حالة خاصّة.", "إذا كان الفرق أكبر من 1 نعيد `false`. العملية `Math.Abs` تعطي الفرق بلا إشارة: `Math.Abs(-2)` هو 2.", "نفحص الجهتين بشكل تراجعي، لأنّ الخلل قد يكون في الأسفل."],
            code: BALANCED, prove: { run: treeOf("a", BAL_YES) + "\n" + treeOf("b", BAL_NO) + print("IsBalanced(a)") + print("IsBalanced(b)"), lib: HEIGHT, out: "TrueFalse" }, lib: HEIGHT,
            efficiency: "`O(n²)` هو حدّ أعلى بسيط: عند كل خلية نستدعي `Height`، وهي تمرّ على كل ما تحتها. الخلايا السفلى تُزار من جديد عند كل أب فوقها.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + print("IsBalanced(bt)"), out: "True" },
              { given: "خليتان: جذر وابن أيسر", run: treeOf("bt", [5, 3, null]) + print("IsBalanced(bt)"), out: "True" },
              { given: "ثلاث خلايا في مسار واحد", run: treeOf("bt", [5, [3, 1, null], null]) + print("IsBalanced(bt)"), out: "False" },
            ],
            mistakes: ["فحص الجذر فقط: في الرسم الثاني ارتفاع الجهتين متساوٍ، ومع ذلك الشجرة غير متوازنة."],
            alternative: { why: "نحسب الارتفاع مرة واحدة ونحمل معه خبر الخلل: القيمة `-2` تعني «وجدنا خلية غير متوازنة». كل خلية تُزار مرة واحدة، فتصير النجاعة `O(n)`.", code: BALANCED_FAST, run: treeOf("a", BAL_YES) + "\n" + treeOf("b", BAL_NO) + print("IsBalanced(a)") + print("IsBalanced(b)"), out: "TrueFalse" },
          }),
          EXERCISE({
            level: "متقدّم", title: "المستوى ذو المجموع الأكبر",
            ask: "اكتب عملية تعيد **أكبر مجموع** لقيم مستوى واحد في الشجرة. استعن بدور، ومُرّ على الشجرة مرة واحدة.",
            signature: "public static int MaxLevelSum(BinNode<int> bt)",
            input: "شجرة ثنائية `bt` غير فارغة.", output: "أكبر مجموع من بين مجاميع المستويات.",
            keep: true, keepNote: "الدور يحفظ مؤشّرات إلى الخلايا، والشجرة لا تتغيّر.",
            before: [tree(LV, "المجاميع: 6، ثم 13، ثم 6. الجواب 13", { hi: ["L", "R"] })], figure: "المثال",
            hints: ["كيف تعرف أنّ المستوى انتهى؟ ارجع إلى `PrintLevels`.", "بدل أن تطبع القيمة أضفها إلى متغيّر. متى تصفّره؟", "بأي قيمة تبدأ `max` إذا كانت كل القيم سالبة؟"],
            steps: ["نمشّط بمساعدة دور، ومع العدّادين `now` و `next` لنعرف حدود المستوى.", "نجمع في `sum` قيم المستوى الحالي.", "حين ينتهي المستوى نقارن `sum` مع `max`، ثم نصفّر `sum`.", "نبدأ `max` من قيمة الجذر، وهي مجموع المستوى 0. هكذا تنجح العملية مع القيم السالبة."],
            code: MAX_LEVEL, prove: { run: treeOf("bt", LV) + print("MaxLevelSum(bt)"), out: "13" },
            efficiency: "`O(n)`: كل خلية تدخل الدور وتخرج منه مرة واحدة. استدعاء `SumLevel` لكل مستوى قد يصل إلى `O(n²)` في شجرة على شكل سلسلة.",
            tests: [
              { given: "خلية واحدة قيمتها 7", run: treeOf("bt", 7) + print("MaxLevelSum(bt)"), out: "7" },
              { given: "كل القيم سالبة: `-5` وابناه `-1` و `-1`", run: treeOf("bt", [-5, -1, -1]) + print("MaxLevelSum(bt)"), out: "-2" },
              { given: "شجرة مائلة: 1 ثم 2 ثم 9", run: treeOf("bt", [1, null, [2, null, 9]]) + print("MaxLevelSum(bt)"), out: "9" },
            ],
            mistakes: ["البدء من `max = 0`: لشجرة كل قيمها سالبة يخرج 0، وليس لأي مستوى هذا المجموع.", "نسيان `sum = 0;` بعد كل مستوى: نجمع كل ما سبق."],
          }),
        ),
      ],
    },
    {
      num: 95, title: "مستوى البجروت",
      objective: "أن تحلّ سؤالًا مركّبًا: شجرة مع سلسلة، تعريف جديد، وتحليل نجاعة.",
      keywords: ["بنك التمارين", "مستوى البجروت", "سلسلة الأوراق", "شجرة مجاميع", "تتبّع"],
      blocks: [
        XP("أسئلة كتبناها بأسلوب أسئلة الامتحان. هي **ليست** أسئلة رسمية."),
        ...BANK(
          EXERCISE({
            level: "مستوى البجروت", title: "سلسلة الأوراق",
            ask: "اكتب عملية تبني سلسلة خلايا فيها قيم **أوراق** الشجرة، من الورقة التي في أقصى اليسار إلى الورقة التي في أقصى اليمين. المطلوب نجاعة `O(n)`. يجوز أن تكتب عملية مساعدة.",
            signature: "public static Node<int> LeavesChain(BinNode<int> bt)",
            input: "شجرة ثنائية `bt` (قد تكون فارغة).", output: "رأس سلسلة جديدة فيها قيم الأوراق. للشجرة الفارغة `null`.",
            keep: true, keepNote: "الشجرة لا تتغيّر، والسلسلة خلاياها جديدة.",
            before: [tree(LC, "الأوراق من اليسار: 2 ثم 5 ثم 6", { hi: ["LL", "LRL", "RR"] })], after: [{ kind: "chain", items: [2, 5, 6], pointers: [["Head", 0]], label: "السلسلة المطلوبة" }],
            hints: ["الإضافة إلى نهاية سلسلة تحتاج مؤشّرًا إلى آخرها. أي إضافة أسهل؟", "إذا أضفنا دائمًا إلى **بداية** السلسلة، أي ورقة يجب أن نضيف أولًا؟", "العملية المساعدة تتلقّى شجرة ورأس سلسلة، وتعيد الرأس الجديد. ابدأ بالجهة اليمنى، ثم انتقل إلى اليسرى."],
            steps: ["الإضافة إلى بداية السلسلة نجاعتها `O(1)`، لكنّها تعكس الترتيب.", "لذلك نزور الأوراق من **اليمين إلى اليسار**: آخر ورقة نضيفها هي أول ورقة في السلسلة.", "العملية المساعدة تعيد دائمًا رأس السلسلة بعد الإضافة، ونمرّر هذا الرأس إلى الجهة التالية.", "شجرة فارغة لا تضيف شيئًا: تعيد الرأس كما تلقّته."],
            code: LEAVES_CHAIN, prove: { run: treeOf("bt", LC) + print("ShowChain(LeavesChain(bt))"), lib: SHOW_CHAIN, out: "[2,5,6]" }, lib: SHOW_CHAIN,
            efficiency: "`O(n)`: كل خلية في الشجرة تُزار مرة واحدة، وكل إضافة `O(1)`. لو مشينا كل مرة إلى نهاية السلسلة لوصلنا إلى `O(n²)`.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + print("ShowChain(LeavesChain(bt))"), out: "[]", result: "سلسلة فارغة (`null`)" },
              { given: "خلية واحدة قيمتها 8", run: treeOf("bt", 8) + print("ShowChain(LeavesChain(bt))"), out: "[8]" },
              { given: "شجرة مائلة: 5 ثم 3 ثم 1", run: treeOf("bt", [5, [3, 1, null], null]) + print("ShowChain(LeavesChain(bt))"), out: "[1]" },
            ],
            mistakes: ["زيارة اليسار أولًا مع الإضافة إلى البداية: تخرج السلسلة معكوسة، 6 ثم 5 ثم 2.", "استدعاء `AddLeaves` بلا حفظ ما تعيده: أوراق الجهة اليمنى تضيع."],
          }),
          EXERCISE({
            level: "مستوى البجروت", title: "شجرة مجاميع",
            ask: "**شجرة مجاميع** هي شجرة كل خلية داخلية فيها قيمتها تساوي **مجموع قيم كل الخلايا التي تحتها**. أ. اكتب عملية تفحص هل الشجرة شجرة مجاميع. ب. ما نجاعة حلّك إذا كانت الشجرة على شكل سلسلة؟ علّل.",
            signature: "public static bool IsSumTree(BinNode<int> bt)",
            input: "شجرة ثنائية `bt` (قد تكون فارغة).", output: "`true` إذا كانت شجرة مجاميع. الشجرة الفارغة وشجرة من خلية واحدة هما شجرتا مجاميع.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree(ST, "شجرة مجاميع: تحت الجذر `6+2+4+4+4 = 20`"), tree(ST_BAD, "ليست شجرة مجاميع: تحت الجذر `6+2+4+6 = 18`، وقيمته 12", { hi: [""] })], figure: "مثالان",
            hints: ["«كل الخلايا التي تحتها» ليس «ابناها فقط». أي عملية جاهزة تجمع كل قيم شجرة؟", "ما الذي يجب أن ينجح: الخلية وحدها، أم الخلية والجهتان؟", "احسب مجموع الشجرة اليسرى ومجموع اليمنى، وقارن. ثم اسأل السؤال نفسه عن كل جهة."],
            steps: ["الشجرة الفارغة والورقة: `true`.", "نقارن قيمة الخلية بمجموع الشجرة اليسرى زائد مجموع اليمنى.", "إذا اختلفا نعيد `false`. وإلا نفحص الجهتين بالعلامة `&&`.", "البند ب: في سلسلة من `n` خلايا الجذر يجمع `n - 1` خلايا، والتالي `n - 2`، وهكذا. المجموع حوالي `n²/2`، أي `O(n²)`."],
            answer: "ب. `O(n²)`: كل خلية تجمع من جديد كل ما تحتها.",
            code: SUM_TREE, prove: { run: treeOf("a", ST) + "\n" + treeOf("b", ST_BAD) + print("IsSumTree(a)") + print("IsSumTree(b)"), out: "TrueFalse" },
            efficiency: "`O(n²)` في أسوأ الحالات، أي حين تكون الشجرة على شكل سلسلة وكل الخلايا سليمة.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + print("IsSumTree(bt)"), out: "True" },
              { given: "الجذر 9 وله ابن أيسر 9 فقط", run: treeOf("bt", [9, 9, null]) + print("IsSumTree(bt)"), out: "True" },
              { given: "الجذر سليم والخلل في الأسفل", run: treeOf("bt", [16, [6, 5, 5], null]) + print("IsSumTree(bt)"), out: "False" },
              { given: "كل القيم 0", run: treeOf("bt", [0, 0, [0, 0, null]]) + print("IsSumTree(bt)"), out: "True" },
            ],
            mistakes: ["مقارنة الأب بقيمتي ابنيه فقط: في الرسم الثاني الجذر 12 يساوي مجموع ابنيه 6 و6، لكنّه لا يساوي مجموع كل ما تحته."],
            alternative: { why: "إذا عرفنا أنّ جهة هي شجرة مجاميع وجذرها ليس ورقة، فمجموعها كلها **ضعف** قيمة جذرها: القيمة نفسها، وكل ما تحتها يساويها. نفحص الجهتين أولًا، ثم نحسب المجموع في `O(1)`. النجاعة `O(n)`.", code: SUM_TREE_FAST, run: treeOf("a", ST) + "\n" + treeOf("b", ST_BAD) + print("IsSumTree(a)") + print("IsSumTree(b)"), out: "TrueFalse" },
          }),
        ),
        XH("تتبّع: مهمّة عملية مجهولة", 3),
        XCS(TOPS),
        FIG("الشجرة `bt`: كل القيم موجبة", [tree(TT, "", { pointers: [["bt", ""]] })]),
        proved(SHORT("ماذا يعيد الاستدعاء `What(bt, 0)` للشجرة التي في الرسم؟", "4", "الجذر 5 يُعدّ. في اليسار 3 لا يُعدّ، و8 يُعدّ لأنّه أكبر من 5، و4 لا. في اليمين 7 يُعدّ، و6 لا، و2 لا، و9 يُعدّ لأنّه أكبر من 7.", { hints: ["البارامتر `x` يحمل شيئًا من الخلايا التي في الأعلى. ما هو؟", "اكتب قيمة `x` بجانب كل خلية قبل أن تعدّ."] }), { code: TOPS, run: treeOf("bt", TT) + print("What(bt, 0)"), out: "4" }),
        MC("ما مهمّة `What(bt, 0)` لشجرة كل قيمها موجبة؟", ["تعدّ الخلايا التي قيمتها أكبر من قيمة أبيها المباشر فقط", "تعدّ الخلايا التي قيمتها أكبر من الجذر", "*تعدّ الخلايا التي قيمتها أكبر من قيم كل الخلايا التي فوقها", "تعيد طول أطول مسار تصاعدي في الشجرة"], "`x` هو أكبر قيمة في الخلايا التي فوق الخلية الحالية. الخلية 4 أكبر من أبيها 3، لكنّها لا تُعدّ لأنّ 5 فوقها أكبر منها. والجذر نفسه يُعدّ، فالمقارنة ليست به."),
      ],
    },
  ] } },
];
