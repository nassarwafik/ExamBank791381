// إثراء الوحدة 6 — التمشيط على أشكال مختلفة من الأشجار، قالب الكتابة، النسخ، تغيير الشكل، المستويات والملخّص (ليس من الكتاب).
import { XP, XH, XTABLE, XNOTE, XTIP, XREM, XLIST, XOL, XCS, TRACE, FIG, MC, SHORT, MATCH, CLASSIFY, ADD, proved, treeOf } from "../dsl.mjs";

const order = (name, lines) => `
public static void ${name}(BinNode<int> bt)
{
    if (bt == null)
        return;
${lines.map(l => "    " + l).join("\n")}
}`;
const W = "Console.Write(bt.GetValue() + \" \");";
const POST = order("PostOrder", ["PostOrder(bt.GetLeft());", "PostOrder(bt.GetRight());", W]);
const PRE = order("PreOrder", [W, "PreOrder(bt.GetLeft());", "PreOrder(bt.GetRight());"]);
const HEIGHT = `
public static int Height(BinNode<int> bt)
{
    if (bt == null)
        return -1;
    int hl = Height(bt.GetLeft());
    int hr = Height(bt.GetRight());
    return 1 + Math.Max(hl, hr);
}`;
const FULL = [5, 3, 7], LEFT = [5, [3, 1, null], null];
const shapes = call => [
  { label: "شجرة مائلة إلى اليسار", run: treeOf("bt", LEFT) + "\n" + call, given: "شجرة كل خلاياها إلى اليسار: 5 ثم 3 ثم 1." },
  { label: "خلية واحدة", run: treeOf("bt", 8) + "\n" + call, given: "شجرة فيها الجذر 8 فقط (وهو ورقة)." },
  { label: "شجرة فارغة", run: treeOf("bt", null) + "\n" + call, given: "الشجرة الفارغة: `bt = null`." },
];

// ── الدرس 90: كتابة عملية، نسخ، تغيير الشكل ──────────────────────────────────────────────────────────────────────────────
export const COUNT_LEAVES = `
public static int CountLeaves(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    if (!bt.HasLeft() && !bt.HasRight())
        return 1;
    return CountLeaves(bt.GetLeft()) + CountLeaves(bt.GetRight());
}`;
const LEAVES_TREE = [7, [4, 2, 6], [9, null, 5]];
const ALL_EVEN_WRONG = `
public static bool AllEven(BinNode<int> bt)
{
    if (bt == null)
        return true;
    if (bt.GetValue() % 2 != 0)
        return false;
    return AllEven(bt.GetLeft()) || AllEven(bt.GetRight());
}`;
export const COPY_TREE = `
public static BinNode<int> CopyTree(BinNode<int> bt)
{
    if (bt == null)
        return null;
    return new BinNode<int>(CopyTree(bt.GetLeft()),
                            bt.GetValue(),
                            CopyTree(bt.GetRight()));
}`;
const COPY_RUN = tree => treeOf("t1", tree) + "\nBinNode<int> t2 = CopyTree(t1);\nt2.SetValue(9);\nConsole.WriteLine(t1.GetValue());\nConsole.WriteLine(t2.GetValue());";
const REMOVE_LEAVES = `
public static BinNode<int> RemoveLeaves(BinNode<int> bt)
{
    if (bt == null)
        return null;
    if (!bt.HasLeft() && !bt.HasRight())
        return null;
    bt.SetLeft(RemoveLeaves(bt.GetLeft()));
    bt.SetRight(RemoveLeaves(bt.GetRight()));
    return bt;
}`;
const REMOVE_ALL = `
public static BinNode<int> RemoveLeaves(BinNode<int> bt)
{
    if (bt == null)
        return null;
    bt.SetLeft(RemoveLeaves(bt.GetLeft()));
    bt.SetRight(RemoveLeaves(bt.GetRight()));
    if (!bt.HasLeft() && !bt.HasRight())
        return null;
    return bt;
}`;
const CLEAR = `
public static void Clear(BinNode<int> bt)
{
    bt = null;
}`;
// ── المستويات ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const LEVELS_LIST = `
public static Node<int> LevelsOrderList(BinNode<int> bt)
{
    Node<int> Head = null, Last = null;
    Queue<BinNode<int>> q = new Queue<BinNode<int>>();
    q.Insert(bt);
    BinNode<int> btTemp;
    while (!q.IsEmpty())
    {
        btTemp = q.Remove();
        if (Head == null)
        {
            Head = new Node<int>(btTemp.GetValue());
            Last = Head;
        }
        else
        {
            Last.SetNext(new Node<int>(btTemp.GetValue()));
            Last = Last.GetNext();
        }
        if (btTemp.HasLeft())  q.Insert(btTemp.GetLeft());
        if (btTemp.HasRight()) q.Insert(btTemp.GetRight());
    }
    return Head;
}`;
const LINES = `
public static void PrintLevels(BinNode<int> bt)
{
    if (bt == null)
        return;
    Queue<BinNode<int>> q = new Queue<BinNode<int>>();
    q.Insert(bt);
    int now = 1;  // كم خلية بقيت من المستوى الحالي
    int next = 0; // كم خلية دخلت من المستوى التالي
    while (!q.IsEmpty())
    {
        BinNode<int> t = q.Remove();
        Console.Write(t.GetValue() + " ");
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
        if (now == 0)
        {
            Console.WriteLine();
            now = next;
            next = 0;
        }
    }
}`;
const WIDEST_QUEUE = `
public static int MaxInQueue(BinNode<int> bt)
{
    Queue<BinNode<int>> q = new Queue<BinNode<int>>();
    q.Insert(bt);
    int size = 1, max = 1;
    while (!q.IsEmpty())
    {
        BinNode<int> t = q.Remove();
        size--;
        if (t.HasLeft())
        {
            q.Insert(t.GetLeft());
            size++;
        }
        if (t.HasRight())
        {
            q.Insert(t.GetRight());
            size++;
        }
        max = Math.Max(max, size);
    }
    return max;
}`;
// ── أخطاء شائعة: كل كود خاطئ يُشغَّل، وما يحدث مُثبت ─────────────────────────────────────────────────────────────────────
const M_NULL = `
public static int SumOfTreeValues(BinNode<int> bt)
{
    if (!bt.HasLeft() && !bt.HasRight())
        return bt.GetValue();
    return bt.GetValue() +
           SumOfTreeValues(bt.GetLeft()) +
           SumOfTreeValues(bt.GetRight());
}`;
const M_LOST = `
public static int NumOfTreeNodes(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    int count = 1;
    NumOfTreeNodes(bt.GetLeft());
    NumOfTreeNodes(bt.GetRight());
    return count;
}`;
const M_SIDE = `
public static bool Exists(BinNode<int> bt, int x)
{
    if (bt == null)
        return false;
    if (bt.GetValue() == x)
        return true;
    if (bt.HasLeft())
        return Exists(bt.GetLeft(), x);
    return Exists(bt.GetRight(), x);
}`;
const M_MAX = `
public static int MaxValue(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    int max = Math.Max(MaxValue(bt.GetLeft()), MaxValue(bt.GetRight()));
    return Math.Max(bt.GetValue(), max);
}`;
const M_MAX_FIX = `
int max = bt.GetValue();
if (bt.HasLeft())
    max = Math.Max(max, MaxValue(bt.GetLeft()));
if (bt.HasRight())
    max = Math.Max(max, MaxValue(bt.GetRight()));
return max;`;
const M_LEVEL = `
public static int SumLevel(BinNode<int> bt, int k)
{
    if (bt == null)
        return 0;
    if (k == 0)
        return bt.GetValue();
    return SumLevel(bt.GetLeft(), k) + SumLevel(bt.GetRight(), k);
}`;
const M_STOP = `
public static int CountEven(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    if (bt.GetValue() % 2 == 0)
        return 1;
    return CountEven(bt.GetLeft()) + CountEven(bt.GetRight());
}`;
const M_CHILD = `
public static int CountBigLeft(BinNode<int> bt)
{
    if (bt == null)
        return 0;
    int count = CountBigLeft(bt.GetLeft()) + CountBigLeft(bt.GetRight());
    if (bt.GetLeft().GetValue() > bt.GetValue())
        count++;
    return count;
}`;
const say = call => "\nConsole.Write(" + call + ");";

export default [
  { page: {
    num: 90, title: "التمشيط على كل أشكال الأشجار",
    objective: "أن تتابع المسار من الجذر إلى الخلية الحالية، وأن تتأكّد من عمل العملية على شجرة فارغة وعلى شجرة مائلة.",
    keywords: ["PostOrder", "شجرة فارغة", "شجرة مائلة", "مسار", "Height"],
    blocks: [
      XH("أين نحن في الشجرة الآن؟", 2),
      XP("في كل لحظة تعمل خلية واحدة، والخلايا التي فوقها تنتظر. في الرسم: الحلقة المتقطّعة حول الخلية تعني أنها على **المسار من الجذر إلى الخلية الحالية**، وعلامة ✓ تعني أننا وصلنا إليها."),
      TRACE({ title: "`PostOrder`: الأب يُطبع بعد ابنيه", code: POST, run: treeOf("bt", FULL) + "\nPostOrder(bt);", input: "3 خلايا", given: "الشجرة: الجذر 5، ابنه الأيسر 3 وابنه الأيمن 7.", description: "الجذر أول خلية نصل إليها وآخر خلية نطبعها.", cases: shapes("PostOrder(bt);") }),
      TRACE({ title: "`PreOrder` على الأشجار نفسها", code: PRE, run: treeOf("bt", FULL) + "\nPreOrder(bt);", input: "3 خلايا", given: "الشجرة: الجذر 5، ابنه الأيسر 3 وابنه الأيمن 7.", description: "قارن: المسار نفسه، وموضع أمر الطباعة وحده تغيّر.", cases: shapes("PreOrder(bt);") }),
      XH("الارتفاع على الأشكال نفسها", 2),
      XP("ارتفاع الشجرة هو أكبر مستوى فيها، والجذر في المستوى 0. لذلك ارتفاع شجرة فيها خلية واحدة 0، ونعيد للشجرة الفارغة `-1` كي ينجح الحساب `1 + (-1) = 0` عند الورقة."),
      TRACE({ title: "`Height`: القيم تصعد من الأوراق", code: HEIGHT, run: treeOf("bt", FULL) + "\nConsole.WriteLine(Height(bt));", input: "3 خلايا", given: "الشجرة: الجذر 5، ابنه الأيسر 3 وابنه الأيمن 7.", description: "في شجرة الاستدعاءات تظهر القيمة التي أعادها كل استدعاء.", cases: shapes("Console.WriteLine(Height(bt));") }),
      FIG("الأشكال الثلاثة", [{ kind: "tree", tree: FULL, label: "للجذر ابنان: الارتفاع 1" }, { kind: "tree", tree: LEFT, label: "مائلة إلى اليسار: الارتفاع 2" }, { kind: "tree", tree: 8, label: "خلية واحدة: الارتفاع 0" }]),
      XTABLE(["العملية على الشجرة", "ما تعيده للشجرة الفارغة", "لماذا؟"], [["عدد الخلايا، مجموع القيم", "`0`", "لا تضيف شيئًا إلى الجمع"], ["الارتفاع", "`-1`", "كي يكون ارتفاع الورقة 0"], ["هل القيمة موجودة؟", "`false`", "لم نجدها هنا"], ["هل كل القيم موجبة؟", "`true`", "لا توجد قيمة تخالف الشرط"], ["طباعة", "لا تفعل شيئًا", "لا قيمة نطبعها"]]),
      XNOTE("النجاعة", "كل عملية هنا تصل إلى كل خلية مرة واحدة: `O(n)` لشجرة فيها `n` خلايا، مهما كان شكلها. الشكل يؤثّر في عمق الاستدعاءات: في شجرة مائلة ينتظر `n` استدعاءات في اللحظة نفسها."),
      proved(SHORT("ما ارتفاع شجرة فيها 4 خلايا، لكل خلية ابن أيسر فقط (ما عدا الأخيرة)؟", "3", "المستويات 0 و1 و2 و3، والارتفاع هو أكبر مستوى.", { hints: ["في أي مستوى تقع الخلية الأخيرة؟"] }), { code: HEIGHT, run: treeOf("bt", [4, [3, [2, 1, null], null], null]) + "\nConsole.Write(Height(bt));", out: "3" }),
      MC("غيّرنا في `Height` القيمة المُعادة للشجرة الفارغة من `-1` إلى `0`. ماذا تعيد العملية لشجرة فيها خلية واحدة؟", ["0", "*1", "2", "`-1`"], "`1 + Math.Max(0, 0) = 1`. هكذا نعدّ المستويات بدل أن نحسب الارتفاع كما يعرّفه المنهاج."),
    ],
  }, in: 4 },
  // ── أول الوحدة ───────────────────────────────────────────────────────────────────────────────────────────────────────
  { blocks: [
    ADD("d01", XREM("قبل أن تبدأ", "**ستتدرّب على:** رسم شجرة وتسمية أجزائها، بناء شجرة في الكود، كتابة عملية تراجعية تمرّ على كل الخلايا، كتابة ناتج كل طريقة تمشيط، وحساب ارتفاع الشجرة. **تحتاج إلى:** التراجعية وشرط التوقّف (الوحدة 1)، الخلية والمؤشّر (الوحدة 3)، والدور (الوحدة 5) للتمشيط بحسب المستوى.")),
  ], in: [1, 1], after: "start" },
  // ── ترتيب الزيارة بالأرقام ─────────────────────────────────────────────────────────────────────────────────────────────
  { blocks: [
    ADD("d01", FIG("ترتيب الزيارة على الشجرة نفسها: الرقم داخل الخلية يقول متى نزورها", [
      { kind: "tree", tree: [1, [2, 3, 4], [5, 6, 7]], hi: [""], label: "`Preorder`: الجذر رقم 1" },
      { kind: "tree", tree: [4, [2, 1, 3], [6, 5, 7]], hi: [""], label: "`Inorder`: الجذر رقم 4، في الوسط" },
      { kind: "tree", tree: [7, [3, 1, 2], [6, 4, 5]], hi: [""], label: "`Postorder`: الجذر رقم 7، في النهاية" },
    ], { description: "هذه أرقام ترتيب، لا قيم الخلايا." })),
    ADD("d02", XTIP("متى يهمّ الترتيب؟", "في الجمع والعدّ لا يهمّ. لكنّه يهمّ في ثلاث حالات: حين **نطبع** القيم، وحين **نغيّر** قيمة أب بحسب قيم ابنيه، وحين يحتاج الأب إلى **نتيجة ابنيه** أولًا، كما في حساب تعبير حسابي أو ارتفاع. في الحالة الأخيرة نعالج الأب في النهاية: `Postorder`.")),
  ], in: [4, 1], after: "b18" },
  // ── المستويات ───────────────────────────────────────────────────────────────────────────────────────────────────────
  { page: {
    num: 90, title: "مستوى بعد مستوى: السلسلة، حدود المستوى والنجاعة",
    objective: "أن تتتبّع بناء السلسلة من الدور، وأن تعرف في الكود متى ينتهي مستوى ويبدأ التالي.",
    keywords: ["LevelsOrderList", "PrintLevels", "حدود المستوى", "نجاعة", "دور"],
    blocks: [
      XH("السلسلة تُبنى من الخارجين من الدور", 2),
      XP("في `LevelsOrderList` تخرج خلية من رأس الدور، فتُضاف قيمتها إلى **نهاية** السلسلة، ثم يدخل ابناها إلى الدور. المؤشّر `Head` لا يتحرّك بعد أول قيمة، والمؤشّر `Last` يتقدّم مع كل قيمة جديدة."),
      TRACE({ title: "`LevelsOrderList`: الشجرة والدور والسلسلة", code: LEVELS_LIST, run: treeOf("bt", [5, 3, [7, null, 9]]) + "\nNode<int> Head = LevelsOrderList(bt);", input: "4 خلايا", given: "الشجرة `bt`: الجذر 5، ابنه الأيسر 3، وابنه الأيمن 7 وله ابن أيمن 9.", description: "راقب المؤشّرين `Head` و `Last`: متى يتساويان؟", cases: [{ label: "خلية واحدة", run: treeOf("bt", 8) + "\nNode<int> Head = LevelsOrderList(bt);", given: "شجرة فيها الجذر 8 فقط: السلسلة فيها خلية واحدة." }] }),
      XH("أين ينتهي المستوى؟", 2),
      XP("الدور لا يخبرنا بحدود المستويات: قد تكون فيه خلايا من مستويين متتاليين. لذلك نستعمل عدّادين: `now` عدد الخلايا التي بقيت من المستوى الحالي، و `next` عدد الخلايا التي دخلت من المستوى التالي. حين يصير `now` صفرًا انتهى المستوى، فننقل `next` إلى `now`."),
      TRACE({ title: "`PrintLevels`: كل مستوى في سطر", code: LINES, max: 100, run: treeOf("bt", [5, [3, 1, 4], 7]) + "\nPrintLevels(bt);", input: "5 خلايا", given: "الشجرة `bt`: الجذر 5، ابنه الأيسر 3 (وابناه 1 و4)، وابنه الأيمن 7.", description: "راقب `now` و `next` بعد كل خلية تخرج من الدور.", cases: [{ label: "شجرة فارغة", run: treeOf("bt", null) + "\nPrintLevels(bt);", given: "الشجرة الفارغة: `bt = null`. لا يُطبع شيء." }] }),
      XNOTE("النجاعة", "كل خلية تدخل الدور مرة واحدة وتخرج منه مرة واحدة، وكل دخول أو خروج نجاعته `O(1)`. لذلك التمشيط بحسب المستوى `O(n)`. الذاكرة الإضافية هي أكبر عدد خلايا يجتمع في الدور: خلية واحدة في شجرة على شكل سلسلة، ونصف الخلايا تقريبًا في شجرة كل مستوياتها ممتلئة."),
      proved(SHORT("شجرة فيها 7 خلايا، وكل مستوياتها ممتلئة. مشّطناها بحسب المستوى. كم خلية تجتمع في الدور على الأكثر؟", "4", "بعد خروج آخر خلية من المستوى 1 يكون في الدور كل المستوى 2، وفيه 4 خلايا.", { hints: ["كم خلية في المستوى الأخير؟", "متى تكون كل خلايا هذا المستوى في الدور معًا؟"] }), { code: WIDEST_QUEUE, run: treeOf("bt", [5, [3, 2, 4], [7, 6, 8]]) + say("MaxInQueue(bt)"), out: "4" }),
      proved(MC("نسينا في `PrintLevels` السطر `next = 0;`. ماذا يحدث في هذه الشجرة: 5 في الجذر، ابناه 3 و7، ابنا 3 هما 1 و4، وللخلية 4 ابن أيسر 6؟", ["لا فرق، لأنّ `next` يُحسب من جديد وحده", "خطأ في التشغيل بعد المستوى الأول", "*لا نعرف بعد ذلك متى ينتهي المستوى", "تُطبع خلايا المستوى الأخير مرتين"], "إذا لم نصفّر `next` بقي فيه عدد المستوى السابق، ثم أُضيف إليه عدد المستوى الجديد. القيم نفسها تُطبع مرة واحدة، لكن نهايات الأسطر تضيع: يُطبع `1 4 6` في سطر واحد، مع أنّ 6 في مستوى آخر."),
        { code: LINES.replace("            next = 0;\n", ""), run: treeOf("bt", [5, [3, 1, [4, 6, null]], 7]) + "\nPrintLevels(bt);", out: "5 \n3 7 \n1 4 6 ", loose: true }),
    ],
  }, in: 6 },
  // ── درس 90 ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  { lesson: { num: 90, title: "كتابة عملية على شجرة", pages: [
    {
      num: 91, title: "أربعة أسئلة قبل الكتابة",
      objective: "أن تخطّط عملية تراجعية على شجرة قبل أن تكتبها، وأن تكتب عملية تعدّ الأوراق.",
      keywords: ["قالب", "CountLeaves", "عدد الأوراق", "تركيب النتائج"],
      blocks: [
        XH("كل خلية تسأل ابنيها", 2),
        XP("تخيّل مديرًا له مساعدان، ولكل مساعد مساعدان. سأل المدير: كم رسالة وصلت؟ كل مساعد يسأل مساعديه أولًا، يجمع، ثم يعيد **عددًا واحدًا**. المدير لا يحتاج أن يعرف ما حدث في الأسفل. هكذا تعمل العملية التراجعية: كل خلية تعتمد على ما يعيده ابناها فقط."),
        XOL([
          "ماذا تعيد العملية: عدد، نعم أو لا، شجرة، أم لا شيء؟",
          "ما الجواب للشجرة الفارغة؟",
          "ماذا تضيف الخلية الحالية وحدها؟ وهل الورقة حالة خاصّة؟",
          "كيف نركّب جواب الجهة اليسرى مع جواب الجهة اليمنى؟",
        ], { title: "أسأل نفسي قبل أن أكتب" }),
        XTABLE(["نوع السؤال", "كيف نركّب جواب الجهتين", "لماذا؟"], [
          ["كم؟ (عدد أو مجموع)", "`+`", "نجمع ما في الجهتين"],
          ["ما الأكبر؟", "`Math.Max`", "الأكبر موجود في إحدى الجهتين"],
          ["هل توجد خلية …؟", "`||`", "يكفي أن نجدها في جهة واحدة"],
          ["هل كل الخلايا …؟", "`&&`", "يجب أن ينجح الشرط في الجهتين"],
          ["ابنِ شجرة جديدة", "`new BinNode<int>(…)`", "الجوابان هما الابنان الجديدان"],
        ]),
        XH("مثال: عدد الأوراق", 3),
        XP("نجيب عن الأسئلة الأربعة: العملية تعيد عددًا. الشجرة الفارغة: 0. الورقة حالة خاصّة وتعيد 1. وكل خلية أخرى **ليست ورقة**، فلا تضيف شيئًا: تجمع فقط ما أعاده ابناها."),
        TRACE({ title: "`CountLeaves`: كم ورقة في الشجرة؟", code: COUNT_LEAVES, run: treeOf("bt", LEAVES_TREE) + "\nConsole.WriteLine(CountLeaves(bt));", input: "6 خلايا", given: "الشجرة `bt`: الجذر 7، ابنه الأيسر 4 (وابناه 2 و6)، وابنه الأيمن 9 (وله ابن أيمن 5).", description: "افتح شجرة الاستدعاءات وراقب القيم التي تعود إلى الجذر.", cases: [{ label: "خلية واحدة", run: treeOf("bt", 8) + "\nConsole.WriteLine(CountLeaves(bt));", given: "الجذر وحده ورقة: الجواب 1." }, { label: "شجرة مائلة", run: treeOf("bt", LEFT) + "\nConsole.WriteLine(CountLeaves(bt));", given: "شجرة كل خلاياها إلى اليسار: 5 ثم 3 ثم 1." }, { label: "شجرة فارغة", run: treeOf("bt", null) + "\nConsole.WriteLine(CountLeaves(bt));", given: "الشجرة الفارغة: `bt = null`." }] }),
        XNOTE("النجاعة", "العملية تصل إلى كل خلية مرة واحدة، وفي كل خلية عدد ثابت من الأوامر: `O(n)`."),
        MATCH("في التتبّع الأول (الشجرة التي جذرها 7): صِل كل استدعاء بالقيمة التي يعيدها.", [["الاستدعاء على الجذر 7", "3"], ["الاستدعاء على الخلية 4", "2"], ["الاستدعاء على الخلية 9", "1"], ["الاستدعاء على الابن الأيسر للخلية 9", "0"]], "الخلية 4 لها ورقتان. الخلية 9 لها ورقة واحدة في اليمين، وابنها الأيسر `null` فيعيد 0. الجذر يجمع 2 و1.", { hints: ["ابدأ من الأسفل: ماذا تعيد كل ورقة؟"] }),
        CLASSIFY("بأي علامة نركّب جواب الجهتين؟", ["`+`", "`||`", "`&&`"], [["كم خلية قيمتها سالبة؟", 0], ["هل توجد ورقة قيمتها 0؟", 1], ["هل كل القيم زوجية؟", 2], ["ما مجموع قيم الأوراق؟", 0], ["هل كل خلية قيمتها أكبر من 10؟", 2]], "كم؟ نجمع. هل توجد؟ يكفي نجاح جهة واحدة. هل كل؟ يجب أن تنجح الجهتان."),
        XCS(ALL_EVEN_WRONG),
        proved(MC("العملية أعلاه يجب أن تفحص هل كل القيم زوجية، لكنّ فيها خطأ. ماذا تعيد لشجرة جذرها 2، ابنه الأيسر 4 وابنه الأيمن 3؟", ["`False`، وهذا صحيح", "خطأ في التشغيل، لأنّ للورقتين أبناء `null`", "`False`، والجواب الصحيح `True`", "*`True`، والجواب الصحيح `False`"], "الجهة اليسرى (4) تعيد `true`، والعلامة `||` تكتفي بها ولا تنتبه إلى 3. لسؤال «هل كل» نكتب `&&`."), { code: ALL_EVEN_WRONG, run: treeOf("bt", [2, 4, 3]) + say("AllEven(bt)"), out: "True", loose: true }),
      ],
    },
    {
      num: 92, title: "نسخ الشجرة: مؤشّر ثانٍ أم شجرة ثانية؟",
      objective: "أن تبني نسخة مستقلّة من شجرة، وأن تعرف أي العمليات تغيّر الشجرة الأصلية.",
      keywords: ["نسخ شجرة", "CopyTree", "مؤشّر", "الحفاظ على الأصل"],
      blocks: [
        XH("الأمر `t2 = t1` لا ينسخ الشجرة", 2),
        XP("المتغيّر `t1` يحفظ **مؤشّرًا** إلى الجذر، لا الشجرة نفسها. الأمر `BinNode<int> t2 = t1;` ينسخ المؤشّر فقط: صار للشجرة الواحدة اسمان. كل تغيير عن طريق `t2` نراه أيضًا عن طريق `t1`. لنسخة مستقلّة نبني خلية جديدة لكل خلية."),
        FIG("اسمان لشجرة واحدة، مقابل شجرتين", [
          { kind: "tree", tree: [5, 3, 7], pointers: [["t1", ""], ["t2", ""]], label: "بعد `t2 = t1`" },
          { kind: "tree", tree: [5, 3, 7], pointers: [["t1", ""]], label: "بعد `t2 = CopyTree(t1)`: الأصل" },
          { kind: "tree", tree: [5, 3, 7], pointers: [["t2", ""]], label: "بعد `t2 = CopyTree(t1)`: النسخة" },
        ]),
        TRACE({ title: "`CopyTree`: خلية جديدة مقابل كل خلية", code: COPY_TREE, run: COPY_RUN(FULL), input: "3 خلايا", given: "الشجرة `t1`: الجذر 5 وابناه 3 و7. بعد النسخ نغيّر جذر النسخة إلى 9 ونطبع الجذرين.", description: "انتبه إلى عدد الخلايا في الرسم: كيف يزيد؟", cases: [{ label: "شجرة مائلة", run: COPY_RUN(LEFT), given: "شجرة كل خلاياها إلى اليسار: 5 ثم 3 ثم 1." }, { label: "شجرة فارغة", run: treeOf("t1", null) + "\nBinNode<int> t2 = CopyTree(t1);\nConsole.WriteLine(t2 == null);", given: "نسخة الشجرة الفارغة شجرة فارغة." }] }),
        XNOTE("النجاعة", "لكل خلية استدعاء واحد وخلية جديدة واحدة: الوقت `O(n)`، والذاكرة للنسخة `n` خلايا."),
        XTABLE(["ماذا تفعل العملية بالشجرة التي تتلقّاها؟", "أمثلة"], [
          ["تقرأ فقط، والشجرة تبقى كما كانت", "`SumOfTreeValues`، `Height`، `PreOrder`، `CountLeaves`"],
          ["تغيّر قيمًا بالأمر `SetValue`", "`Change`، `What2`"],
          ["تغيّر الشكل بالأمرين `SetLeft` و `SetRight`", "`RemoveLeaves` (في الصفحة التالية)"],
          ["تبني شجرة جديدة، والأصل يبقى كما كان", "`CopyTree`، `Mirror`"],
        ]),
        proved(MC("الشجرة `t1` جذرها 5. نفّذنا `BinNode<int> t2 = t1;` ثم `t2.SetValue(8);`. ماذا يطبع `Console.Write(t1.GetValue());`؟", ["5", "*8", "13", "خطأ في التشغيل"], "الاسمان يشيران إلى الخلية نفسها. تغيير القيمة عن طريق أحدهما يظهر عن طريق الآخر."), { code: "public static void Main()\n{\n    " + treeOf("t1", FULL) + "\n    BinNode<int> t2 = t1;\n    t2.SetValue(8);\n    Console.Write(t1.GetValue());\n}", out: "8" }),
        XCS("BinNode<int> t2 = new BinNode<int>(t1.GetLeft(), t1.GetValue(), t1.GetRight());\nt2.GetLeft().SetValue(100);\nConsole.Write(t1.GetLeft().GetValue());"),
        proved(SHORT("الشجرة `t1` جذرها 5 وابناه 3 و7. ماذا يطبع المقطع أعلاه؟", "100", "المقطع بنى خلية جديدة للجذر فقط. ابناها هما ابنا `t1` أنفسهما، فالشجرتان تشتركان فيهما. نسخة كاملة تحتاج خلية جديدة لكل خلية.", { hints: ["كم مرة كُتب `new` في المقطع؟", "إلى أي خلية يشير `t2.GetLeft()`؟"] }), { code: "public static void Main()\n{\n    " + treeOf("t1", FULL) + "\n    BinNode<int> t2 = new BinNode<int>(t1.GetLeft(), t1.GetValue(), t1.GetRight());\n    t2.GetLeft().SetValue(100);\n    Console.Write(t1.GetLeft().GetValue());\n}", out: "100" }),
      ],
    },
    {
      num: 93, title: "عملية تغيّر شكل الشجرة: حذف الأوراق",
      objective: "أن تكتب عملية تحذف خلايا بحسب شرط، وأن تربط ما تعيده بالأب.",
      keywords: ["حذف", "RemoveLeaves", "SetLeft", "SetRight", "الجذر الجديد"],
      blocks: [
        XH("الأب هو الذي يحذف ابنه", 2),
        XP("لنحذف خلية علينا أن نغيّر المؤشّر الذي عند **أبيها**. لكنّ الخلية لا تعرف أباها. الحل: العملية **تعيد** جذر الشجرة الفرعية بعد التغيير، والأب يربطه بالأمر `SetLeft` أو `SetRight`. إذا أعادت العملية `null` صار الأب بلا ابن في تلك الجهة."),
        XP("مثال: عملية تحذف كل الأوراق **الأصلية** في الشجرة. الورقة تعيد `null`. وكل خلية أخرى تربط ما يعيده ابناها، ثم تعيد نفسها."),
        FIG("`RemoveLeaves`: قبل وبعد", [
          { kind: "tree", tree: [5, [3, 1, null], 7], hi: ["LL", "R"], label: "قبل: الورقتان 1 و7" },
          { kind: "tree", tree: [5, 3, null], label: "بعد: الخلية 3 صارت ورقة الآن" },
        ]),
        TRACE({ title: "`RemoveLeaves`: الأب يربط ما أعاده الاستدعاء", code: REMOVE_LEAVES, run: treeOf("bt", [5, [3, 1, null], 7]) + "\nbt = RemoveLeaves(bt);", input: "4 خلايا", given: "الشجرة `bt` التي في الرسم، والأمر `bt = RemoveLeaves(bt);`.", description: "انتبه: الخلية 3 لم تكن ورقة حين وصلنا إليها، لذلك بقيت.", cases: [{ label: "خلية واحدة", run: treeOf("bt", 8) + "\nbt = RemoveLeaves(bt);\nConsole.WriteLine(bt == null);", given: "الجذر 8 نفسه ورقة: تصير الشجرة فارغة." }, { label: "شجرة فارغة", run: treeOf("bt", null) + "\nbt = RemoveLeaves(bt);\nConsole.WriteLine(bt == null);", given: "الشجرة الفارغة تبقى فارغة." }] }),
        XNOTE("طريقة الاستدعاء والنجاعة", "نكتب دائمًا `bt = RemoveLeaves(bt);`، لأنّ الجذر نفسه قد يُحذف. الشجرة الأصلية تتغيّر: إذا احتجنا إليها ننسخها أولًا بالعملية `CopyTree`. النجاعة `O(n)`: كل خلية تُزار مرة واحدة."),
        XCS(REMOVE_ALL),
        proved(MC("في العملية أعلاه نقلنا فحص الورقة إلى ما بعد الاستدعاءين. ماذا يبقى من الشجرة التي في الرسم؟", ["الجذر 5 والخلية 3، كما في العملية الصحيحة", "الجذر 5 وحده", "*لا شيء: العملية تعيد `null`", "الشجرة كلها بلا تغيير"], "بعد حذف 1 تصير الخلية 3 بلا أبناء، فتُحذف أيضًا. ثم يصير الجذر بلا أبناء فيُحذف. مكان الفحص يغيّر المعنى كله.", { hints: ["كيف تبدو الخلية 3 بعد أن عاد الاستدعاءان؟"] }), { code: REMOVE_ALL, run: treeOf("bt", [5, [3, 1, null], 7]) + "\nbt = RemoveLeaves(bt);" + say("bt == null"), out: "True", loose: true }),
        XCS(CLEAR),
        proved(MC("استدعينا `Clear(bt);` على شجرة جذرها 5. ماذا يطبع بعده الأمر `Console.Write(bt.GetValue());`؟", ["*5", "0", "لا شيء", "خطأ في التشغيل، لأنّ `bt` صار `null`"], "البارامتر `bt` داخل العملية نسخة من المؤشّر. جعل النسخة `null` لا يغيّر المؤشّر الذي عند من استدعى العملية. لذلك تعيد عمليات الحذف الجذر الجديد."), { code: CLEAR, run: treeOf("bt", FULL) + "\nClear(bt);" + say("bt.GetValue()"), out: "5" }),
      ],
    },
  ] } },
  // ── درس 94: ملخّص وأخطاء ─────────────────────────────────────────────────────────────────────────────────────────────
  { lesson: { num: 94, title: "ملخص الوحدة وأخطاء شائعة", pages: [
    {
      num: 91, title: "ملخص الوحدة",
      objective: "أن تراجع في صفحة واحدة تعريفات الوحدة وعملياتها ونجاعتها.",
      keywords: ["ملخص", "نجاعة", "عمليات الشجرة"],
      blocks: [
        XLIST([
          ["شجرة ثنائية", "فارغة (`null`)، أو جذر له شجرة فرعية يسرى وشجرة فرعية يمنى."],
          ["ورقة", "خلية بلا أبناء: `!bt.HasLeft() && !bt.HasRight()`."],
          ["مستوى وارتفاع", "الجذر في المستوى 0. الارتفاع هو أكبر مستوى: خلية واحدة 0، وشجرة فارغة `-1`."],
          ["التمشيط", "`Preorder` الأب أولًا، `Inorder` الأب بين ابنيه، `Postorder` الأب أخيرًا. بحسب المستوى: بمساعدة دور."],
        ], { title: "أهم التعريفات" }),
        XTABLE(["العملية", "ما تفعله", "النجاعة"], [
          ["`GetLeft`، `SetLeft`، `HasLeft` …", "تقرأ أو تغيّر خلية واحدة", "`O(1)`"],
          ["`SumOfTreeValues`، `NumOfTreeNodes`، `CountLeaves`", "تجمع أو تعدّ", "`O(n)`: كل خلية مرة واحدة"],
          ["`PreOrder`، `InOrder`، `PostOrder`", "تطبع كل القيم", "`O(n)`: كل خلية مرة واحدة"],
          ["`LevelsOrder`", "تطبع مستوى بعد مستوى", "`O(n)`، والدور يحتاج ذاكرة إضافية"],
          ["`Height`", "تحسب أكبر مستوى", "`O(n)`: لا نعرف مسبقًا أين أبعد ورقة"],
          ["البحث عن قيمة", "تعيد هل القيمة موجودة", "`O(n)` في أسوأ الحالات: لا ترتيب يرشدنا"],
          ["`CopyTree`، `Mirror`", "تبني شجرة جديدة", "`O(n)`، و `n` خلايا جديدة"],
        ], { caption: "`n` هو عدد خلايا الشجرة" }),
        XLIST([
          ["متى أحتاج دورًا؟", "حين يتكلّم السؤال عن المستويات بترتيبها: اطبع كل مستوى، أي مستوى مجموعه الأكبر؟"],
          ["متى أعالج الأب في النهاية؟", "حين يحتاج الأب إلى نتيجة ابنيه: ارتفاع، تعبير حسابي."],
          ["متى تعيد العملية شجرة؟", "حين نبني شجرة جديدة أو نغيّر الشكل. عندها أكتب `bt = Name(bt);`."],
        ], { title: "كيف أعرف؟" }),
        XTIP("هل عمليتي سليمة؟", "بعد أن تكتب عملية جرّبها على أربع أشجار: فارغة، خلية واحدة، شجرة مائلة إلى جهة واحدة، وشجرة عادية. معظم الأخطاء تظهر في الثلاث الأولى."),
      ],
    },
    {
      num: 92, title: "أخطاء شائعة",
      objective: "أن تتعرّف على أخطاء متكرّرة في عمليات الأشجار وأن تصحّحها.",
      keywords: ["أخطاء شائعة", "NullReferenceException", "أين الخطأ؟"],
      blocks: [
        XP("كل عملية في هذه الصفحة **فيها خطأ**. اقرأ الكود أولًا وحاول أن تجد الخطأ قبل أن تقرأ ما تحته."),
        XH("خطأ 1: لا يوجد جواب للشجرة الفارغة", 3),
        proved(XCS(M_NULL), { code: M_NULL, run: treeOf("bt", [5, 3, null]) + say("SumOfTreeValues(bt)"), out: "", allowError: true }),
        XP("تعمل حين يكون لكل خلية ابنان أو لا أبناء. لكن خلية لها ابن واحد تستدعي العملية على `null`، فيتوقّف البرنامج مع `NullReferenceException`. **التصحيح:** أول سطر في العملية هو `if (bt == null) return 0;`. بعده لا حاجة إلى فحص الورقة."),
        XH("خطأ 2: نستدعي ولا نستعمل الجواب", 3),
        proved(XCS(M_LOST), { code: M_LOST, run: treeOf("bt", FULL) + say("NumOfTreeNodes(bt)"), out: "1" }),
        XP("تعيد `1` لكل شجرة غير فارغة: لكل استدعاء متغيّر `count` خاصّ به، وما أعاده الابنان ضاع. **التصحيح:** `return 1 + NumOfTreeNodes(bt.GetLeft()) + NumOfTreeNodes(bt.GetRight());`"),
        XH("خطأ 3: البحث في جهة واحدة فقط", 3),
        proved(XCS(M_SIDE), { code: M_SIDE, run: treeOf("bt", FULL) + say("Exists(bt, 7)"), out: "False" }),
        XP("في شجرة جذرها 5 وابناه 3 و7، البحث عن 7 يعيد `False`: يوجد ابن أيسر، فتبحث العملية فيه ولا تصل إلى اليمين أبدًا. **التصحيح:** `return Exists(bt.GetLeft(), x) || Exists(bt.GetRight(), x);`"),
        XH("خطأ 4: القيمة 0 في سؤال عن الأكبر", 3),
        proved(XCS(M_MAX), { code: M_MAX, run: treeOf("bt", [-5, -3, -8]) + say("MaxValue(bt)"), out: "0" }),
        XP("لشجرة قيمها `-5` و `-3` و `-8` تعيد `0`، وهي قيمة **غير موجودة** في الشجرة. **التصحيح:** نبدأ من قيمة الجذر، ونستدعي العملية فقط على ابن موجود. ونشترط أنّ الشجرة غير فارغة. هكذا يصير جسم العملية:"),
        proved(XCS(M_MAX_FIX), { code: "public static int MaxValue(BinNode<int> bt)\n{" + M_MAX_FIX.replaceAll("\n", "\n    ") + "\n}", run: treeOf("bt", [-5, -3, -8]) + say("MaxValue(bt)"), out: "-3" }),
        XH("أين الخطأ؟", 2),
        XCS(M_LEVEL),
        proved(MC("العملية يجب أن تعيد مجموع قيم المستوى `k`. للشجرة التي جذرها 5 وابناه 3 و7 يعيد `SumLevel(bt, 1)` القيمة 0 بدل 10. ما الخطأ؟", ["الشجرة الفارغة يجب أن تعيد `-1`", "يجب أن نفحص `k == 1` لأنّ الجذر في المستوى 1", "*لا ننقص `k` عند النزول: يجب أن نكتب `k - 1` في الاستدعاءين", "يجب أن نضيف `bt.GetValue()` في السطر الأخير"], "المتغيّر `k` يبقى 1 في كل الاستدعاءات، فلا نصل أبدًا إلى `k == 0`، وفي النهاية تعود الأصفار من الأشجار الفارغة. الجذر في المستوى 0.", { hints: ["ما قيمة `k` حين نصل إلى الخلية 3؟"] }), { code: M_LEVEL, run: treeOf("bt", FULL) + say("SumLevel(bt, 1)"), out: "0", loose: true }),
        XCS(M_STOP),
        proved(SHORT("العملية يجب أن تعدّ الخلايا الزوجية، لكنّها تتوقّف مبكّرًا. ماذا تعيد لشجرة جذرها 4 وابناه 6 و2؟ (الجواب الصحيح 3)", "1", "الجذر زوجي، فيُنفَّذ `return 1;` ولا نصل إلى الابنين. التصحيح: `return 1 + CountEven(bt.GetLeft()) + CountEven(bt.GetRight());`"), { code: M_STOP, run: treeOf("bt", [4, 6, 2]) + say("CountEven(bt)"), out: "1" }),
        XCS(M_CHILD),
        proved(MC("العملية تعدّ الخلايا التي ابنها الأيسر أكبر منها. على كل شجرة غير فارغة يتوقّف البرنامج بخطأ. كيف نصحّحها؟", ["نحذف السطر `if (bt == null)`", "*نكتب الشرط `bt.HasLeft() && bt.GetLeft().GetValue() > bt.GetValue()`", "نكتب الشرط `bt.GetLeft().GetValue() > bt.GetValue() && bt.HasLeft()`", "ننقل الشرط إلى أول العملية"], "الورقة ليس لها ابن أيسر، والأمر `bt.GetLeft().GetValue()` يعمل على `null`. الفحص `HasLeft` يجب أن يأتي قبل قراءة القيمة، لأنّ `&&` تفحص الطرف الأيسر أولًا وتتوقّف إذا كان `false`."), { code: M_CHILD, run: treeOf("bt", FULL) + say("CountBigLeft(bt)"), out: "", allowError: true, loose: true }),
      ],
    },
  ] } },
];
