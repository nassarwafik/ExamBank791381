// بنك تمارين الوحدة 7 — شجرة البحث الثنائية (ليس من الكتاب). كل حل وكل حالة طرفية تُشغَّل بالمترجم الحقيقي.
import { XP, XH, XCS, FIG, MC, SHORT, BANK, EXERCISE, proved, treeOf } from "../dsl.mjs";
import { SHOW, shown, print, tree } from "./u06.mjs";
import { TO_BST, ORDERS, FROM_SORTED } from "../extra/u07.mjs";

const SEVEN = [50, [30, 10, 40], [70, 60, 80]];
const SIZE = `
public static int Size(BinNode<int> bt)
{
    if (bt == null) return 0;
    return 1 + Size(bt.GetLeft()) + Size(bt.GetRight());
}`;
const IN_ARR = `
static int Inorder(BinNode<int> b, int[] arr, int i)
{
    if (b == null)
        return i;
    i = Inorder(b.GetLeft(), arr, i);
    arr[i] = b.GetValue();
    i++;
    return Inorder(b.GetRight(), arr, i);
}`;
const EXISTS = `
public static bool ExistsInBST(BinNode<int> bt, int Value)
{
    if (bt == null) return false;
    if (bt.GetValue() == Value)
        return true;
    if (bt.GetValue() > Value)
        return ExistsInBST(bt.GetLeft(), Value);
    return ExistsInBST(bt.GetRight(), Value);
}`;
// ── مبتدئ ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const SUM_LESS = `
public static int SumLess(BinNode<int> bt, int x)
{
    if (bt == null)
        return 0;
    if (bt.GetValue() >= x)
        return SumLess(bt.GetLeft(), x);
    return bt.GetValue() + SumLess(bt.GetLeft(), x) + SumLess(bt.GetRight(), x);
}`;
const INSERT_LOOP = `
public static void InsertLoop(BinNode<int> bt, int Value)
{
    BinNode<int> Father = null;
    BinNode<int> Pos = bt;
    while (Pos != null)
    {
        Father = Pos;
        if (Pos.GetValue() > Value)
            Pos = Pos.GetLeft();
        else
            Pos = Pos.GetRight();
    }
    if (Father.GetValue() > Value)
        Father.SetLeft(new BinNode<int>(Value));
    else
        Father.SetRight(new BinNode<int>(Value));
}`;
const BEFORE_X = `
public static int What(BinNode<int> bt, int x)
{
    int res = -1;
    while (bt != null)
    {
        if (bt.GetValue() < x)
        {
            res = bt.GetValue();
            bt = bt.GetRight();
        }
        else
            bt = bt.GetLeft();
    }
    return res;
}`;
// ── متوسط ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const SECOND = `
public static int SecondLargest(BinNode<int> bt)
{
    BinNode<int> Father = null;
    while (bt.HasRight())
    {
        Father = bt;
        bt = bt.GetRight();
    }
    // bt هي الآن خلية أكبر قيمة
    if (!bt.HasLeft())
        return Father.GetValue();
    bt = bt.GetLeft();
    while (bt.HasRight())
        bt = bt.GetRight();
    return bt.GetValue();
}`;
const S1 = [50, 30, [80, [70, 60, 75], null]], S2 = [50, 30, 70];
const CLOSEST = `
public static int Closest(BinNode<int> bt, int x)
{
    int best = bt.GetValue();
    while (bt != null)
    {
        int v = bt.GetValue();
        int d = Math.Abs(v - x);
        int dBest = Math.Abs(best - x);
        if (d < dBest || (d == dBest && v < best))
            best = v;
        if (v > x)
            bt = bt.GetLeft();
        else
            bt = bt.GetRight();
    }
    return best;
}`;
const ANCESTOR = `
public static int CommonAncestor(BinNode<int> bt, int a, int b)
{
    while (true)
    {
        if (a < bt.GetValue() && b < bt.GetValue())
            bt = bt.GetLeft();
        else if (a > bt.GetValue() && b > bt.GetValue())
            bt = bt.GetRight();
        else
            return bt.GetValue();
    }
}`;
// ── متقدّم ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const DELETE_GREATER = `
public static BinNode<int> DeleteGreater(BinNode<int> bt, int x)
{
    if (bt == null)
        return null;
    if (bt.GetValue() > x)
        return DeleteGreater(bt.GetLeft(), x);
    bt.SetRight(DeleteGreater(bt.GetRight(), x));
    return bt;
}`;
const DG2 = [50, [30, 10, 40], 60];
const MIN_DIFF = `
public static int MinDiff(BinNode<int> bt)
{
    int[] arr = new int[Size(bt)];
    Inorder(bt, arr, 0);
    int min = arr[1] - arr[0];
    for (int i = 2; i < arr.Length; i++)
        min = Math.Min(min, arr[i] - arr[i - 1]);
    return min;
}`;
const MD = [20, [10, 4, 17], [40, 28, null]];
const MERGE = `
public static BinNode<int> MergeBST(BinNode<int> t1, BinNode<int> t2)
{
    int[] A = new int[Size(t1)];
    Inorder(t1, A, 0);
    int[] B = new int[Size(t2)];
    Inorder(t2, B, 0);

    int[] C = new int[A.Length + B.Length];
    int a = 0, b = 0;
    for (int i = 0; i < C.Length; i++)
    {
        if (b == B.Length || (a < A.Length && A[a] < B[b]))
        {
            C[i] = A[a];
            a++;
        }
        else
        {
            C[i] = B[b];
            b++;
        }
    }
    return FromSorted(C, 0, C.Length - 1);
}`;
const M1 = [20, 10, 30], M2 = [25, 15, null], M3 = [20, [10, null, 15], [25, null, 30]];
// ── مستوى البجروت ─────────────────────────────────────────────────────────────────────────────────────────────────────
const RANK = `
// count: كم قيمة أكبر رأينا حتى الآن. تعيد العملية العدد بعد هذه الشجرة الفرعية
public static int Rank(BinNode<int> bt, int count)
{
    if (bt == null)
        return count;
    count = Rank(bt.GetRight(), count);
    count++;
    bt.SetValue(count);
    return Rank(bt.GetLeft(), count);
}

public static void ReplaceByRank(BinNode<int> bt)
{
    Rank(bt, 0);
}`;
const R1 = [70, [55, 40, 60], [90, 80, null]], R2 = [3, [5, 6, 4], [1, 2, null]];
const SUBSET = `
public static bool AllIn(BinNode<int> t1, BinNode<int> t2)
{
    if (t1 == null)
        return true;
    return ExistsInBST(t2, t1.GetValue())
        && AllIn(t1.GetLeft(), t2)
        && AllIn(t1.GetRight(), t2);
}`;
const SUBSET_FAST = `
public static bool AllIn(BinNode<int> t1, BinNode<int> t2)
{
    int[] A = new int[Size(t1)];
    Inorder(t1, A, 0);
    int[] B = new int[Size(t2)];
    Inorder(t2, B, 0);
    int b = 0;
    for (int a = 0; a < A.Length; a++)
    {
        while (b < B.Length && B[b] < A[a])
            b++;
        if (b == B.Length || B[b] != A[a])
            return false;
    }
    return true;
}`;
const N1 = [40, 10, 60], N2 = [60, [30, 10, 40], 80];
const SAME = `
public static void Main()
{
    int[] PreA = { 50, 30, 10, 40, 70, 60, 80 };
    BinNode<int> t = ToBST(PreA);
    PreOrder(t);
}`;
const build2 = (a, b) => treeOf("t1", a) + "\n" + treeOf("t2", b);

export default [
  { lesson: { num: 95, title: "بنك التمارين", pages: [
    {
      num: 91, title: "مبتدئ",
      objective: "أن تكتب عمليات قصيرة تستعمل ترتيب شجرة البحث لتقرّر إلى أين تنزل.",
      keywords: ["بنك التمارين", "مجموع بحسب شرط", "إدخال بلا تراجعية", "تتبّع"],
      blocks: [
        XP("في كل تمرين اسأل أولًا: هل يساعدني الترتيب على ترك جهة كاملة؟ افتح التلميحات **واحدًا بعد واحد**، ولا تفتح الحل قبل أن تجرّب."),
        ...BANK(
          EXERCISE({
            level: "مبتدئ", title: "مجموع القيم الأصغر من `x`",
            ask: "اكتب عملية تعيد مجموع القيم **الأصغر من** `x` في شجرة بحث. لا تنزل إلى جهة تعرف مسبقًا أنّ كل قيمها كبيرة.",
            signature: "public static int SumLess(BinNode<int> bt, int x)",
            input: "شجرة بحث `bt` (قد تكون فارغة) وعدد `x`.", output: "مجموع القيم الأصغر من `x`. إذا لم توجد قيمة كهذه: 0.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree(SEVEN, "للعدد `x = 50` الجواب `10 + 30 + 40 = 80`", { hi: ["L", "LL", "LR"] })], figure: "المثال",
            hints: ["إذا كانت قيمة الخلية `x` أو أكبر، ماذا تعرف عن كل ما في يمينها؟", "إذا كانت قيمة الخلية أصغر من `x`، هل يكفي أن ننزل إلى جهة واحدة؟", "حالتان: ننزل إلى اليسار فقط، أو نضيف القيمة وننزل إلى الجهتين."],
            steps: ["الشجرة الفارغة تعيد 0.", "إذا كانت القيمة ليست أصغر من `x` فكل اليمين مثلها: نكمل في اليسار فقط.", "خلاف ذلك نضيف القيمة ونكمل في الجهتين. في اليمين قد توجد أيضًا قيم أصغر من `x`."],
            code: SUM_LESS, prove: { run: treeOf("bt", SEVEN) + print("SumLess(bt, 50)"), out: "80" },
            efficiency: "`O(n)` في أسوأ الحالات: إذا كانت كل القيم أصغر من `x` نجمعها كلها. في شجرة متوازنة، إذا كانت القيم الصغيرة قليلة، نزور خلايا أقل بكثير. في سلسلة إلى اليسار نمرّ على كل القيم الكبيرة حتى نصل إلى الصغيرة.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + print("SumLess(bt, 50)"), out: "0" },
              { given: "`x = 10`، أصغر قيمة في الشجرة", run: treeOf("bt", SEVEN) + print("SumLess(bt, 10)"), out: "0" },
              { given: "`x = 1000`، أكبر من كل القيم", run: treeOf("bt", SEVEN) + print("SumLess(bt, 1000)"), out: "340" },
            ],
            mistakes: ["النزول إلى اليسار فقط بعد إضافة القيمة: عند `x = 45` نخسر 40، وهي في **يمين** 30."],
          }),
          EXERCISE({
            level: "مبتدئ", title: "إدخال بدون تراجعية",
            ask: "اكتب عملية تُدخل قيمة إلى شجرة بحث غير فارغة **بحلقة**، بلا استدعاء تراجعي. القيمة المساوية تذهب إلى اليمين.",
            signature: "public static void InsertLoop(BinNode<int> bt, int Value)",
            input: "شجرة بحث `bt` غير فارغة وعدد `Value`.", output: "العملية لا تعيد شيئًا. القيمة صارت ورقة جديدة في مكانها الصحيح.",
            keep: false, keepNote: "تُضاف خلية واحدة إلى الشجرة نفسها.",
            before: [tree([50, [30, 10, 40], 70], "قبل الإدخال")], after: [tree([50, [30, 10, [40, 35, null]], 70], "بعد إدخال 35", { hi: ["LRL"] })],
            hints: ["كيف تبحث عن مكان القيمة بحلقة؟ تذكّر `ExistsInBST` بدون تراجعية.", "حين تصل إلى `null` لا تستطيع أن تربط خلية. من تحتاج؟", "احفظ مع `Pos` مؤشّرًا ثانيًا إلى الأب، وحدّثه قبل كل نزول."],
            steps: ["`Pos` ينزل من الجذر، و `Father` يتبعه بخلية واحدة.", "عند كل خلية: القيمة الأصغر إلى اليسار، وغير ذلك إلى اليمين.", "حين يصير `Pos` هو `null` يكون `Father` هو الأب الجديد.", "نقارن مرة أخيرة لنعرف في أي جهة من `Father` نربط الخلية."],
            code: INSERT_LOOP, prove: { run: treeOf("bt", [50, [30, 10, 40], 70]) + "\nInsertLoop(bt, 35);" + print("Show(bt)"), lib: SHOW, out: "50(30(10,40(35,-)),70)" }, lib: SHOW,
            efficiency: "`O(h)`: ننزل في مسار واحد. بخلاف الحل التراجعي لا توجد استدعاءات تنتظر، فالذاكرة الإضافية `O(1)`.",
            tests: [
              { given: "خلية واحدة 50، ندخل 20", run: treeOf("bt", 50) + "\nInsertLoop(bt, 20);" + print("Show(bt)"), out: "50(20,-)", result: "20 ابن أيسر للجذر" },
              { given: "خلية واحدة 50، ندخل 50", run: treeOf("bt", 50) + "\nInsertLoop(bt, 50);" + print("Show(bt)"), out: "50(-,50)", result: "القيمة المساوية ابن أيمن للجذر" },
              { given: "سلسلة 1 ثم 2 ثم 3، ندخل 9", run: treeOf("bt", [1, null, [2, null, 3]]) + "\nInsertLoop(bt, 9);" + print("Show(bt)"), out: "1(-,2(-,3(-,9)))", result: "9 ابن أيمن للخلية 3" },
            ],
            mistakes: ["كتابة `Pos = new BinNode<int>(Value);` في النهاية: الخلية الجديدة غير مربوطة بالشجرة."],
          }),
        ),
        XH("تتبّع: مهمّة عملية مجهولة", 3),
        XCS(BEFORE_X),
        FIG("شجرة البحث `bt`", [tree(SEVEN, "", { pointers: [["bt", ""]] })]),
        proved(SHORT("ماذا يعيد الاستدعاء `What(bt, 60)` للشجرة التي في الرسم؟", "50", "50 أصغر من 60: نحفظها وننزل يمينًا. 70 و60 ليستا أصغر من 60: ننزل يسارًا في المرتين حتى `null`. بقي 50.", { hints: ["ما قيمة `res` بعد كل خلية؟"] }), { code: BEFORE_X, run: treeOf("bt", SEVEN) + print("What(bt, 60)"), out: "50" }),
        MC("كل القيم في الشجرة موجبة. ما مهمّة `What`؟", ["تعيد أصغر قيمة في الشجرة أكبر من `x`", "تعيد `x` إذا كانت موجودة، وإلا `-1`", "*تعيد أكبر قيمة أصغر من `x`، أو `-1` إذا لم توجد", "تعيد عدد القيم الأصغر من `x`"], "كلما وجدنا قيمة أصغر من `x` نحفظها، وننزل يمينًا لنبحث عن قيمة **أكبر منها** ولا تزال أصغر من `x`. القيمة `x` نفسها لا تُحفظ لأنّ الشرط `<`."),
      ],
    },
    {
      num: 92, title: "متوسط",
      objective: "أن تجد قيمة خاصّة في شجرة بحث بالنزول في مسار واحد.",
      keywords: ["بنك التمارين", "ثاني أكبر قيمة", "أقرب قيمة", "سلف مشترك"],
      blocks: [
        ...BANK(
          EXERCISE({
            level: "متوسط", title: "ثاني أكبر قيمة",
            ask: "اكتب عملية تعيد **ثاني أكبر** قيمة في شجرة بحث، دون أن تزور كل الخلايا.",
            signature: "public static int SecondLargest(BinNode<int> bt)",
            input: "شجرة بحث `bt` فيها خليتان على الأقل، والقيم لا تتكرّر.", output: "القيمة التي لا يوجد أكبر منها إلا قيمة واحدة.",
            keep: true, keepNote: "المؤشّر `bt` نسخة، وتحريكه لا يغيّر الشجرة.",
            before: [tree(S1, "الأكبر 80 لها ابن أيسر: الجواب 75", { hi: ["RLR"] }), tree(S2, "الأكبر 70 ورقة: الجواب أبوها 50", { hi: [""] })], figure: "حالتان",
            hints: ["أين الخلية التي فيها أكبر قيمة؟", "ارسم حالتين: لهذه الخلية ابن أيسر، أو ليس لها.", "إذا كان لها ابن أيسر، فكل ما تحته أصغر منها لكن أكبر من أبيها."],
            steps: ["نمشي إلى اليمين حتى أكبر قيمة، ونحفظ أباها.", "إذا لم يكن لها ابن أيسر: القيمة الثانية بعد الأكبر هي قيمة الأب.", "إذا كان لها ابن أيسر: الجواب هو أكبر قيمة في هذه الشجرة الفرعية. ننزل إليه، ثم إلى اليمين حتى النهاية.", "لأنّ في الشجرة خليتين على الأقل، لا يمكن أن يكون الأب غير موجود والابن الأيسر غير موجود معًا."],
            code: SECOND, prove: { run: treeOf("a", S1) + "\n" + treeOf("b", S2) + print("SecondLargest(a)") + print('" " + SecondLargest(b)'), out: "75 50" },
            efficiency: "`O(h)`: ننزل دائمًا إلى الأسفل ولا نعود إلى خلية سبق أن تركناها.",
            tests: [
              { given: "الجذر 5 وله ابن أيسر 3", run: treeOf("bt", [5, 3, null]) + print("SecondLargest(bt)"), out: "3" },
              { given: "الجذر 5 وله ابن أيمن 9", run: treeOf("bt", [5, null, 9]) + print("SecondLargest(bt)"), out: "5" },
              { given: "سلسلة إلى اليسار: 9 ثم 6 ثم 2", run: treeOf("bt", [9, [6, 2, null], null]) + print("SecondLargest(bt)"), out: "6" },
            ],
            mistakes: ["إعادة قيمة الأب دائمًا: في الرسم الأول يخرج 50 بدل 75.", "إعادة قيمة الابن الأيسر مباشرة: يخرج 70، لكنّ في يمينه 75."],
          }),
          EXERCISE({
            level: "متوسط", title: "أقرب قيمة إلى `x`",
            ask: "اكتب عملية تعيد القيمة **الأقرب** إلى `x` في شجرة بحث. إذا كانت قيمتان على البعد نفسه تعيد الصغرى.",
            signature: "public static int Closest(BinNode<int> bt, int x)",
            input: "شجرة بحث `bt` غير فارغة وعدد `x`. ليس من الضروري أن يكون `x` في الشجرة.", output: "القيمة التي الفرق بينها وبين `x` هو الأصغر.",
            keep: true, keepNote: "المؤشّر `bt` نسخة، وتحريكه لا يغيّر الشجرة.",
            before: [tree(SEVEN, "للعدد `x = 43` نمرّ على 50 و30 و40: الجواب 40", { hi: ["", "L", "LR"] })], figure: "المثال",
            hints: ["كيف يبحث `ExistsInBST` عن `x`؟ امشِ في المسار نفسه.", "في الطريق احفظ أفضل قيمة رأيتها حتى الآن. متى تبدّلها؟", "`Math.Abs(v - x)` يعطي البعد. لا تنسَ حالة التساوي في البعد."],
            steps: ["نبدأ `best` من قيمة الجذر.", "عند كل خلية نقارن بعدها عن `x` ببعد `best`، ونبدّل إذا كانت أقرب، أو على البعد نفسه وأصغر.", "ننزل كما في البحث: إلى اليسار إذا كانت القيمة أكبر من `x`، وإلا إلى اليمين.", "لماذا يكفي مسار واحد؟ إذا تركنا جهة، فكل قيمها ليست أقرب إلى `x` من قيمة الخلية التي نحن عندها."],
            code: CLOSEST, prove: { run: treeOf("bt", SEVEN) + print("Closest(bt, 43)"), out: "40" },
            efficiency: "`O(h)`: مسار واحد من الجذر. تمشيط كل الشجرة يعطي جوابًا صحيحًا أيضًا، لكن في `O(n)`.",
            tests: [
              { given: "خلية واحدة 8، و `x = 100`", run: treeOf("bt", 8) + print("Closest(bt, 100)"), out: "8" },
              { given: "`x = 60` موجود في الشجرة", run: treeOf("bt", SEVEN) + print("Closest(bt, 60)"), out: "60" },
              { given: "`x = 45`: البعد نفسه عن 40 و50", run: treeOf("bt", SEVEN) + print("Closest(bt, 45)"), out: "40" },
              { given: "`x = -7`، أصغر من كل القيم", run: treeOf("bt", SEVEN) + print("Closest(bt, -7)"), out: "10" },
            ],
            mistakes: ["إعادة آخر خلية في المسار: عند `x = 53` آخر خلية هي 60، لكنّ 50 أقرب."],
          }),
          EXERCISE({
            level: "متوسط", title: "أسفل سلف مشترك",
            ask: "سلف خلية هو كل خلية في المسار من الجذر إليها، والخلية نفسها أيضًا. اكتب عملية تتلقّى قيمتين موجودتين في شجرة بحث، وتعيد قيمة **أسفل** خلية هي سلف للاثنتين.",
            signature: "public static int CommonAncestor(BinNode<int> bt, int a, int b)",
            input: "شجرة بحث `bt` قيمها لا تتكرّر، وقيمتان `a` و `b` موجودتان فيها.", output: "قيمة السلف المشترك الأسفل.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree(SEVEN, "للقيمتين 10 و40 الجواب 30", { hi: ["L", "LL", "LR"] })], figure: "المثال",
            hints: ["قف عند الجذر. إذا كانت القيمتان أصغر منه، أين السلف المشترك؟", "متى تفترق الطريقان إلى `a` وإلى `b`؟", "تتوقّف عند أول خلية لا تقع القيمتان فيها في الجهة نفسها."],
            steps: ["إذا كانت القيمتان أصغر من قيمة الخلية فهما في يسارها: ننزل إلى اليسار.", "إذا كانتا أكبر منها ننزل إلى اليمين.", "خلاف ذلك: كل قيمة في جهة، أو إحداهما هي الخلية نفسها. هذه أسفل خلية مشتركة.", "الحلقة `while (true)` بلا شرط توقّف: نخرج منها بالأمر `return` فقط. وهي تنتهي دائمًا، لأنّ القيمتين موجودتان."],
            code: ANCESTOR, prove: { run: treeOf("bt", SEVEN) + print("CommonAncestor(bt, 10, 40)"), out: "30" },
            efficiency: "`O(h)`: مسار واحد من الجذر حتى مكان الافتراق.",
            tests: [
              { given: "قيمتان على جهتي الجذر: 10 و80", run: treeOf("bt", SEVEN) + print("CommonAncestor(bt, 10, 80)"), out: "50" },
              { given: "إحداهما سلف للثانية: 70 و60", run: treeOf("bt", SEVEN) + print("CommonAncestor(bt, 70, 60)"), out: "70" },
              { given: "القيمتان متساويتان: 40 و40", run: treeOf("bt", SEVEN) + print("CommonAncestor(bt, 40, 40)"), out: "40" },
            ],
            mistakes: ["افتراض أنّ `a` أصغر من `b`: الشرط يجب أن يعمل بالترتيبين.", "كتابة `>=` بدل `>`: عند 70 و80 ننزل من 70 إلى 80، مع أنّ الجواب هو 70."],
          }),
        ),
      ],
    },
    {
      num: 93, title: "متقدّم",
      objective: "أن تغيّر شجرة بحث أو تدمج شجرتين، وأن تستعمل ترتيب `Inorder` للوصول إلى نجاعة أفضل.",
      keywords: ["بنك التمارين", "حذف بحسب شرط", "أصغر فرق", "دمج شجرتي بحث"],
      blocks: [
        ...BANK(
          EXERCISE({
            level: "متقدّم", title: "حذف كل القيم الأكبر من `x`",
            ask: "اكتب عملية تحذف من شجرة بحث **كل** القيم الأكبر من `x`، وتعيد جذر الشجرة الباقية. لا تستعمل `DeleteFromBST`.",
            signature: "public static BinNode<int> DeleteGreater(BinNode<int> bt, int x)",
            input: "شجرة بحث `bt` (قد تكون فارغة) وعدد `x`.", output: "جذر شجرة بحث فيها فقط القيم التي ليست أكبر من `x`. قد يكون الجذر الجديد خلية أخرى أو `null`.",
            keep: false, keepNote: "الخلايا الكبيرة تُحذف من الشجرة نفسها. نستدعي هكذا: `bt = DeleteGreater(bt, x);`.",
            before: [tree(SEVEN, "قبل: `x = 60`", { hi: ["R", "RR"] })], after: [tree(DG2, "بعد: 60 أخذت مكان 70", { hi: ["R"] })],
            hints: ["إذا كانت قيمة الجذر أكبر من `x`، ماذا تعرف عن كل يمينه؟", "في هذه الحالة أي شجرة تبقى بعد حذف الجذر وكل يمينه؟ هل هي نظيفة؟", "إذا كانت قيمة الجذر ليست أكبر من `x`، فاليسار سليم كله. أين قد توجد قيم للحذف؟"],
            steps: ["الشجرة الفارغة تعيد `null`.", "خلية أكبر من `x`: هي وكل يمينها يُحذفان. الجواب هو تنظيف يسارها.", "خلية ليست أكبر من `x`: تبقى هي ويسارها، وننظّف يمينها ونربطه من جديد."],
            code: DELETE_GREATER, prove: { run: treeOf("bt", SEVEN) + "\nbt = DeleteGreater(bt, 60);" + print("Show(bt)"), lib: SHOW, out: shown(DG2) }, lib: SHOW,
            efficiency: "`O(h)`: عند كل خلية استدعاء **واحد** فقط، إلى اليسار أو إلى اليمين. نحذف أجزاء كاملة بلا زيارتها.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + "\nbt = DeleteGreater(bt, 5);" + print("Show(bt)"), out: "-", result: "تبقى فارغة" },
              { given: "`x = 45`: الجذر نفسه يُحذف", run: treeOf("bt", SEVEN) + "\nbt = DeleteGreater(bt, 45);" + print("Show(bt)"), out: "30(10,40)", result: "الجذر الجديد 30، وابناه 10 و40" },
              { given: "`x = 5`: كل القيم أكبر", run: treeOf("bt", SEVEN) + "\nbt = DeleteGreater(bt, 5);" + print("Show(bt)"), out: "-", result: "تصير الشجرة فارغة" },
              { given: "`x = 80`: لا قيمة أكبر", run: treeOf("bt", SEVEN) + "\nbt = DeleteGreater(bt, 80);" + print("Show(bt)"), out: shown(SEVEN), result: "لا تتغيّر الشجرة" },
            ],
            mistakes: ["كتابة `return bt.GetLeft();` لخلية كبيرة: في يسارها قد توجد أيضًا قيم أكبر من `x`. عند `x = 35` يبقى 40.", "كتابة `return null;` لخلية كبيرة: نخسر القيم الصغيرة التي في يسارها."],
          }),
          EXERCISE({
            level: "متقدّم", title: "أصغر فرق بين قيمتين",
            ask: "اكتب عملية تعيد **أصغر فرق** بين أي قيمتين في شجرة بحث. يجوز استعمال `Size` و `Inorder` (التي تنسخ إلى مصفوفة) من الوحدة.",
            signature: "public static int MinDiff(BinNode<int> bt)",
            input: "شجرة بحث `bt` فيها خليتان على الأقل.", output: "أصغر فرق، وهو عدد غير سالب.",
            keep: true, keepNote: "العملية تنسخ القيم إلى مصفوفة، والشجرة لا تتغيّر.",
            before: [tree(MD, "الجواب 3: الفرق بين 17 و20", { hi: ["", "LR"] })], figure: "المثال",
            hints: ["هل يكفي أن نقارن كل أب بابنيه؟ انظر إلى 17 و20 في الرسم.", "كيف نحصل على القيم مرتّبة؟", "في مصفوفة مرتّبة، أي أزواج تكفي للفحص؟"],
            steps: ["`Inorder` يعطي القيم مرتّبة ترتيبًا تصاعديًا.", "في مصفوفة مرتّبة أقرب قيمة لكل خانة هي في الخانة المجاورة. لذلك نفحص الأزواج المتجاورة فقط.", "نبدأ من الفرق بين أول خانتين، ونكمل من الخانة 2."],
            code: MIN_DIFF, prove: { run: treeOf("bt", MD) + print("MinDiff(bt)"), lib: [SIZE, IN_ARR], out: "3" }, lib: [SIZE, IN_ARR],
            efficiency: "`O(n)`: نمشّط الشجرة مرتين (العدد ثم النسخ)، ثم نمرّ على المصفوفة مرة. مقارنة كل زوج من القيم كانت ستكلّف `O(n²)`.",
            tests: [
              { given: "خليتان: 5 و9", run: treeOf("bt", [5, null, 9]) + print("MinDiff(bt)"), out: "4" },
              { given: "قيمة مكرّرة: 5 وابنها الأيمن 5", run: treeOf("bt", [5, null, 5]) + print("MinDiff(bt)"), out: "0" },
              { given: "قيم سالبة: `-10` و `-4` و 1", run: treeOf("bt", [-4, -10, 1]) + print("MinDiff(bt)"), out: "5" },
            ],
            mistakes: ["مقارنة كل أب بابنيه فقط: في الرسم نحصل على 6 بدل 3."],
          }),
          EXERCISE({
            level: "متقدّم", title: "دمج شجرتي بحث",
            ask: "معطاة شجرتا بحث لا توجد قيمة مشتركة بينهما. اكتب عملية تبني شجرة بحث **جديدة ومتوازنة** فيها كل القيم. يجوز استعمال `Size` و `Inorder` من الوحدة، و `FromSorted` من درس «الشكل يحدّد النجاعة».",
            signature: "public static BinNode<int> MergeBST(BinNode<int> t1, BinNode<int> t2)",
            input: "شجرتا بحث `t1` و `t2`. قد تكون إحداهما فارغة أو كلتاهما. كل القيم مختلفة.", output: "جذر شجرة بحث جديدة متوازنة.",
            keep: true, keepNote: "الشجرتان لا تتغيّران، وكل خلايا النتيجة جديدة.",
            before: [tree(M1, "`t1`"), tree(M2, "`t2`")], after: [tree(M3, "النتيجة")],
            hints: ["لماذا لا يكفي أن نُدخل قيم `t2` إلى `t1`؟ اقرأ كلمة «جديدة» وكلمة «متوازنة».", "حوّل كل شجرة إلى مصفوفة مرتّبة. ماذا نعمل بمصفوفتين مرتّبتين؟", "ادمجهما إلى مصفوفة مرتّبة واحدة، كما تدمج سلسلتين مرتّبتين، ثم ابنِ منها شجرة."],
            steps: ["ننسخ كل شجرة إلى مصفوفة بتمشيط `Inorder`: المصفوفتان مرتّبتان.", "ندمجهما: في كل خطوة نقارن أول قيمة باقية في كل مصفوفة، ونأخذ الأصغر. إذا انتهت إحدى المصفوفتين نأخذ من الثانية.", "نبني من المصفوفة المرتّبة شجرة متوازنة بالعملية `FromSorted`."],
            code: MERGE, prove: { run: build2(M1, M2) + print("Show(MergeBST(t1, t2))"), lib: [SIZE, IN_ARR, FROM_SORTED, SHOW], out: shown(M3) }, lib: [SIZE, IN_ARR, FROM_SORTED, SHOW],
            efficiency: "`O(n + m)`، حيث `n` و `m` عدد خلايا الشجرتين: النسخ والدمج والبناء، كل منها يمرّ على كل قيمة عددًا ثابتًا من المرات.",
            tests: [
              { given: "الشجرتان فارغتان", run: print("Show(MergeBST(null, null))"), out: "-", result: "شجرة فارغة" },
              { given: "`t1` فارغة و `t2` خلية واحدة 7", run: treeOf("t2", 7) + print("Show(MergeBST(null, t2))"), out: "7", result: "خلية جديدة قيمتها 7" },
              { given: "كل قيم `t1` أصغر: 1 و2، و `t2` خلية 9", run: build2([1, null, 2], 9) + print("Show(MergeBST(t1, t2))"), out: "2(1,9)", result: "الجذر 2 وابناه 1 و9" },
            ],
            mistakes: ["المقارنة `A[a] < B[b]` بلا فحص أنّ `b` لم يصل إلى نهاية `B`: نخرج من حدود المصفوفة.", "إدخال القيم المرتّبة بالعملية `ToBST`: تخرج سلسلة، والبناء `O(n²)`."],
          }),
        ),
      ],
    },
    {
      num: 94, title: "مستوى البجروت",
      objective: "أن تحلّ سؤالًا من عدّة بنود على شجرة بحث: كتابة، تعليل ونجاعة.",
      keywords: ["بنك التمارين", "مستوى البجروت", "مرتبة", "احتواء", "نجاعة"],
      blocks: [
        XP("أسئلة كتبناها بأسلوب أسئلة الامتحان. هي **ليست** أسئلة رسمية."),
        ...BANK(
          EXERCISE({
            level: "مستوى البجروت", title: "علامات المتسابقين ومراتبهم",
            ask: "شجرة بحث تحفظ علامات متسابقين، وكل العلامات مختلفة. **مرتبة** العلامة الكبرى 1، والتي بعدها 2، وهكذا. أ. بأي ترتيب يجب أن نزور الخلايا حتى نلتقي العلامات من الكبرى إلى الصغرى؟ ب. اكتب عملية تستبدل كل علامة بمرتبتها، في تمشيط **واحد**. ج. هل تبقى الشجرة شجرة بحث؟",
            signature: "public static void ReplaceByRank(BinNode<int> bt)",
            input: "شجرة بحث `bt` قيمها لا تتكرّر (قد تكون فارغة).", output: "العملية لا تعيد شيئًا. في كل خلية تصير القيمة مرتبتها.",
            keep: false, keepNote: "شكل الشجرة لا يتغيّر، لكنّ العلامات نفسها تضيع.",
            before: [tree(R1, "قبل: علامات")], after: [tree(R2, "بعد: مراتب")],
            hints: ["`InOrder` يزور من الصغرى إلى الكبرى. ماذا تبدّل فيه؟", "حين نصل إلى خلية، مرتبتها هي عدد العلامات الأكبر التي زرناها، زائد 1. كيف ينتقل هذا العدد بين الاستدعاءات؟", "عملية مساعدة تتلقّى العدد قبل الشجرة الفرعية، **وتعيد** العدد بعدها."],
            steps: ["البند أ: اليمين، ثم الأب، ثم اليسار. هذا `Inorder` معكوس.", "البند ب: العملية المساعدة `Rank` تتلقّى `count`، عدد العلامات الأكبر التي زرناها.", "نعالج اليمين ونحفظ العدد الجديد. نزيده بواحد، ونكتبه في الخلية. ثم نمرّره إلى اليسار.", "الشجرة الفارغة تعيد `count` كما تلقّته.", "البند ج: لا، إذا كان في الشجرة أكثر من خلية. العلامة الأصغر في اليسار أخذت مرتبة **أكبر**، فانعكس الترتيب."],
            answer: "أ. يمين، أب، يسار. ج. لا: في اليسار مراتب أكبر من مرتبة الأب.",
            code: RANK, prove: { run: treeOf("bt", R1) + "\nReplaceByRank(bt);" + print("Show(bt)"), lib: SHOW, out: shown(R2) }, lib: SHOW,
            efficiency: "`O(n)`: كل خلية تُزار مرة واحدة. لو حسبنا لكل خلية من جديد كم علامة أكبر منها في كل الشجرة لوصلنا إلى `O(n²)`.",
            tests: [
              { given: "شجرة فارغة", run: treeOf("bt", null) + "\nReplaceByRank(bt);" + print("Show(bt)"), out: "-", result: "تبقى فارغة" },
              { given: "متسابق واحد علامته 70", run: treeOf("bt", 70) + "\nReplaceByRank(bt);" + print("Show(bt)"), out: "1", result: "مرتبته 1" },
              { given: "سلسلة إلى اليمين: 60 ثم 75 ثم 90", run: treeOf("bt", [60, null, [75, null, 90]]) + "\nReplaceByRank(bt);" + print("Show(bt)"), out: "3(-,2(-,1))", result: "تصير 3 ثم 2 ثم 1" },
            ],
            mistakes: ["استدعاء `Rank(bt.GetRight(), count);` بلا حفظ الجواب: الخلية لا تعرف كم علامة أكبر منها زرنا.", "تغيير القيمة قبل معالجة اليمين: يختلّ الترقيم."],
          }),
          EXERCISE({
            level: "مستوى البجروت", title: "هل كل قيم الشجرة الأولى في الثانية؟",
            ask: "معطاة شجرتا بحث `t1` و `t2`، في كل واحدة القيم لا تتكرّر. أ. اكتب عملية تفحص هل كل قيمة في `t1` موجودة أيضًا في `t2`. يجوز استعمال `ExistsInBST`. ب. في `t1` يوجد `n` خلايا وفي `t2` يوجد `m` خلايا. ما نجاعة الحل إذا كانت `t2` متوازنة، وإذا كانت سلسلة؟",
            signature: "public static bool AllIn(BinNode<int> t1, BinNode<int> t2)",
            input: "شجرتا بحث `t1` و `t2` (قد تكونان فارغتين).", output: "`true` إذا كانت كل قيم `t1` موجودة في `t2`. إذا كانت `t1` فارغة: `true`.",
            keep: true, keepNote: "العملية تقرأ فقط.",
            before: [tree(N1, "`t1`"), tree(N2, "`t2`: فيها 10 و40 و60", { hi: ["", "LL", "LR"] })], figure: "مثال جوابه `true`",
            hints: ["أي شجرة نمشّط كلها، وفي أي شجرة نبحث؟", "هل يجب أن تكون القيمة في المكان نفسه في الشجرتين؟ انظر إلى 40 في الرسم.", "سؤال «هل كل»: الخلية الحالية، والجهة اليسرى، والجهة اليمنى، كلها بالعلامة `&&`. و `t2` تُمرَّر دائمًا كاملة."],
            steps: ["إذا كانت `t1` فارغة: `true`.", "نبحث عن قيمة جذر `t1` في كل `t2`.", "نطلب الشيء نفسه من جهتي `t1`، و `t2` تبقى نفسها في كل استدعاء.", "البند ب: لكل خلية من `n` خلايا بحث واحد نجاعته `O(h)`، حيث `h` ارتفاع `t2`."],
            answer: "ب. إذا كانت `t2` متوازنة: `O(n log m)`. إذا كانت سلسلة: `O(n * m)`.",
            code: SUBSET, prove: { run: build2(N1, N2) + print("AllIn(t1, t2)"), lib: EXISTS, out: "True" }, lib: [EXISTS, SIZE, IN_ARR],
            efficiency: "`O(n * h)`، حيث `n` عدد خلايا `t1` و `h` ارتفاع `t2`: بحث واحد لكل خلية من `t1`.",
            tests: [
              { given: "`t1` فارغة", run: build2(null, N2) + print("AllIn(t1, t2)"), out: "True" },
              { given: "`t2` فارغة و `t1` فيها خلية", run: build2(5, null) + print("AllIn(t1, t2)"), out: "False" },
              { given: "قيمة واحدة ناقصة: 99 في `t1`", run: build2([40, 10, 99], N2) + print("AllIn(t1, t2)"), out: "False" },
            ],
            mistakes: ["النزول في الشجرتين معًا، مثل `AllIn(t1.GetLeft(), t2.GetLeft())`: القيمة 40 هي جذر `t1`، لكنّها في مكان آخر في `t2`."],
            alternative: { why: "ننسخ كل شجرة إلى مصفوفة مرتّبة بتمشيط `Inorder`، ثم نمشي في المصفوفتين معًا بلا رجوع. النجاعة `O(n + m)` لكل شكل، مقابل ذاكرة إضافية للمصفوفتين.", code: SUBSET_FAST, run: build2(N1, N2) + "\n" + treeOf("t3", [40, 10, 99]) + print("AllIn(t1, t2)") + print("AllIn(t3, t2)"), out: "TrueFalse" },
          }),
        ),
        XH("سؤال فهم: حفظ شجرة في مصفوفة", 3),
        XP("نسخنا قيم شجرة البحث التي في الرسم إلى المصفوفة `PreA` بترتيب `Preorder`، ثم نفّذنا البرنامج التالي:"),
        FIG("الشجرة الأصلية", [tree(SEVEN, "`Preorder`: `[50,30,10,40,70,60,80]`")]),
        XCS(SAME),
        proved(MC("ما العلاقة بين الشجرة الجديدة `t` والشجرة الأصلية؟", ["القيم نفسها، لكنّ `t` سلسلة", "القيم نفسها، لكنّ جذر `t` هو 40", "*القيم نفسها والشكل نفسه، والخلايا جديدة", "`t` ليست شجرة بحث"], "في `Preorder` كل أب يسبق كل ما تحته. لذلك حين نُدخل قيمة يكون كل أسلافها قد دخلوا، فتنزل في المسار نفسه إلى المكان نفسه. مع `Inorder` كنّا سنحصل على سلسلة.", { hints: ["أدخِل القيم على ورقة واحدة بعد الأخرى وارسم."] }), { code: SAME, lib: [TO_BST, ORDERS], out: "50 30 10 40 70 60 80 ", loose: true }),
      ],
    },
  ] } },
];
