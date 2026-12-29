// إثراء الوحدة 7 — نجاعة عمليات شجرة البحث، بناء شجرة قصيرة، الحذف الصعب، إعادة بناء شجرة عادية، والملخّص (ليس من الكتاب).
import { XP, XH, XTABLE, XNOTE, XREM, XLIST, XOL, XCS, TRACE, FIG, GROWTH, MC, SHORT, ORDER, CLASSIFY, ADD, proved, treeOf } from "../dsl.mjs";
import { COPY_TREE } from "./u06.mjs";

const print = call => "\nConsole.Write(" + call + ");";
export const TO_BST = `
public static BinNode<int> ToBST(int[] A)
{
    BinNode<int> bt = new BinNode<int>(A[0]);
    for (int i = 1; i < A.Length; i++)
        InsertIntoBST(bt, A[i]);
    return bt;
}
public static void InsertIntoBST(BinNode<int> bt, int Value)
{
    if (bt.GetValue() > Value)
    {
        if (bt.GetLeft() == null)
            bt.SetLeft(new BinNode<int>(Value));
        else
            InsertIntoBST(bt.GetLeft(), Value);
    }
    else
    {
        if (bt.GetRight() == null)
            bt.SetRight(new BinNode<int>(Value));
        else
            InsertIntoBST(bt.GetRight(), Value);
    }
}`;
export const ORDERS = `
public static void PreOrder(BinNode<int> bt)
{
    if (bt == null)
        return;
    Console.Write(bt.GetValue() + " ");
    PreOrder(bt.GetLeft());
    PreOrder(bt.GetRight());
}
public static void InOrder(BinNode<int> bt)
{
    if (bt == null)
        return;
    InOrder(bt.GetLeft());
    Console.Write(bt.GetValue() + " ");
    InOrder(bt.GetRight());
}`;
const DELETE = `
public static BinNode<int> DeleteFromBST(BinNode<int> bt, int Value)
{
    if (bt == null)
        return null;
    if (Value < bt.GetValue())
        bt.SetLeft(DeleteFromBST(bt.GetLeft(), Value));
    else if (Value > bt.GetValue())
        bt.SetRight(DeleteFromBST(bt.GetRight(), Value));
    else
    {
        if (bt.GetLeft() == null)
            return bt.GetRight(); // ورقة، أو ابن أيمن فقط
        if (bt.GetRight() == null)
            return bt.GetLeft(); // ابن أيسر فقط
        int Min = MinOfBST(bt.GetRight()); // ابنان
        bt.SetValue(Min);
        bt.SetRight(DeleteFromBST(bt.GetRight(), Min));
    }
    return bt;
}`;
const MIN_OF_BST = `
public static int MinOfBST(BinNode<int> bt)
{
    while (bt.GetLeft() != null)
        bt = bt.GetLeft();
    return bt.GetValue();
}`;
const BY_MAX_LINES = `
int Max = MaxOfBST(bt.GetLeft());
bt.SetValue(Max);
bt.SetLeft(DeleteByMax(bt.GetLeft(), Max));`;
const DELETE_BY_MAX = `
public static BinNode<int> DeleteByMax(BinNode<int> bt, int Value)
{
    if (bt == null)
        return null;
    if (Value < bt.GetValue())
        bt.SetLeft(DeleteByMax(bt.GetLeft(), Value));
    else if (Value > bt.GetValue())
        bt.SetRight(DeleteByMax(bt.GetRight(), Value));
    else
    {
        if (bt.GetLeft() == null)
            return bt.GetRight();
        if (bt.GetRight() == null)
            return bt.GetLeft();
        int Max = MaxOfBST(bt.GetLeft());
        bt.SetValue(Max);
        bt.SetLeft(DeleteByMax(bt.GetLeft(), Max));
    }
    return bt;
}
public static int MaxOfBST(BinNode<int> bt)
{
    while (bt.GetRight() != null)
        bt = bt.GetRight();
    return bt.GetValue();
}`;
const HARD = [50, 30, [70, [60, null, 65], 80]], HARD2 = [60, 30, [70, 65, 80]];

// ── إعادة البناء من Postorder ─────────────────────────────────────────────────────────────────────────────────────────
const FROM_POST = `
public static BinNode<int> BuildFromPost(int[] InA, int[] PostA, int fromIn, int fromPost, int size)
{
    if (size == 0)
        return null;
    int Root = PostA[fromPost + size - 1]; // آخر قيمة في الجزء
    int k = fromIn;
    while (InA[k] != Root)
        k++;
    int left = k - fromIn; // كم قيمة في الجهة اليسرى
    BinNode<int> L = BuildFromPost(InA, PostA, fromIn, fromPost, left);
    BinNode<int> R = BuildFromPost(InA, PostA, k + 1, fromPost + left, size - left - 1);
    return new BinNode<int>(L, Root, R);
}`;
const PLAIN = [7, [9, 4, 2], [3, null, 8]];

// ── النجاعة ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const STEPS_CHAIN = `
public static int StepsInChain(int n)
{
    // شجرة على شكل سلسلة: 1 ثم 2 ثم 3 … حتى n
    BinNode<int> bt = new BinNode<int>(1);
    BinNode<int> last = bt;
    for (int v = 2; v <= n; v++)
    {
        last.SetRight(new BinNode<int>(v));
        last = last.GetRight();
    }
    int steps = 0;
    while (bt != null) // نبحث عن n + 1
    {
        steps++;
        if (bt.GetValue() > n + 1)
            bt = bt.GetLeft();
        else
            bt = bt.GetRight();
    }
    return steps;
}`;
export const FROM_SORTED = `
public static BinNode<int> FromSorted(int[] A, int from, int to)
{
    if (from > to)
        return null;
    int mid = (from + to) / 2;
    return new BinNode<int>(FromSorted(A, from, mid - 1),
                            A[mid],
                            FromSorted(A, mid + 1, to));
}`;
const STEPS_SHORT = `
public static int StepsInShortTree(int n)
{
    int[] A = new int[n];
    for (int i = 0; i < n; i++)
        A[i] = i + 1;
    BinNode<int> bt = FromSorted(A, 0, n - 1); // شجرة قصيرة
    int steps = 0;
    while (bt != null) // نبحث عن n + 1
    {
        steps++;
        if (bt.GetValue() > n + 1)
            bt = bt.GetLeft();
        else
            bt = bt.GetRight();
    }
    return steps;
}`;
const COUNT_BUILD = `
public static int StepsOfToBST(int n)
{
    int steps = 0;
    BinNode<int> bt = new BinNode<int>(1);
    for (int v = 2; v <= n; v++)
    {
        BinNode<int> t = bt; // كل قيمة تبدأ من الجذر
        steps++;
        while (t.GetRight() != null)
        {
            t = t.GetRight();
            steps++;
        }
        t.SetRight(new BinNode<int>(v));
    }
    return steps;
}`;
// ── إدخال بلا تكرار ───────────────────────────────────────────────────────────────────────────────────────────────────
const INSERT_NEW = `
public static bool InsertIfNew(BinNode<int> bt, int Value)
{
    if (bt.GetValue() == Value)
        return false; // القيمة موجودة: لا نغيّر شيئًا
    if (bt.GetValue() > Value)
    {
        if (bt.HasLeft())
            return InsertIfNew(bt.GetLeft(), Value);
        bt.SetLeft(new BinNode<int>(Value));
        return true;
    }
    if (bt.HasRight())
        return InsertIfNew(bt.GetRight(), Value);
    bt.SetRight(new BinNode<int>(Value));
    return true;
}`;
// ── أخطاء شائعة ───────────────────────────────────────────────────────────────────────────────────────────────────────
const M_INSERT = `
public static void InsertIntoBST(BinNode<int> bt, int Value)
{
    if (bt == null)
        bt = new BinNode<int>(Value);
    else if (bt.GetValue() > Value)
        InsertIntoBST(bt.GetLeft(), Value);
    else
        InsertIntoBST(bt.GetRight(), Value);
}`;
const M_MIN = `
public static int MinOfBST(BinNode<int> bt)
{
    while (bt != null)
        bt = bt.GetLeft();
    return bt.GetValue();
}`;
const M_COPY_ONLY = `
int Min = MinOfBST(bt.GetRight());
bt.SetValue(Min);
return bt;`;
const M_COPY_FULL = `
public static BinNode<int> DeleteFromBST(BinNode<int> bt, int Value)
{
    if (bt == null)
        return null;
    if (Value < bt.GetValue())
        bt.SetLeft(DeleteFromBST(bt.GetLeft(), Value));
    else if (Value > bt.GetValue())
        bt.SetRight(DeleteFromBST(bt.GetRight(), Value));
    else
    {
        if (bt.GetLeft() == null)
            return bt.GetRight();
        if (bt.GetRight() == null)
            return bt.GetLeft();
        int Min = MinOfBST(bt.GetRight());
        bt.SetValue(Min);
        return bt;
    }
    return bt;
}`;
const M_ROOT = `
DeleteFromBST(bt, 50);
InOrder(bt);`;
const M_SEARCH = `
public static bool ExistsInBST(BinNode<int> bt, int Value)
{
    if (bt == null)
        return false;
    if (bt.GetValue() == Value)
        return true;
    return ExistsInBST(bt.GetLeft(), Value) || ExistsInBST(bt.GetRight(), Value);
}`;
const M_SIDE = `
public static bool ExistsInBST(BinNode<int> bt, int Value)
{
    if (bt == null)
        return false;
    if (bt.GetValue() == Value)
        return true;
    if (bt.GetValue() < Value)
        return ExistsInBST(bt.GetLeft(), Value);
    return ExistsInBST(bt.GetRight(), Value);
}`;

export default [
  // ── أول الوحدة ───────────────────────────────────────────────────────────────────────────────────────────────────────
  { blocks: [
    ADD("d01", XREM("قبل أن تبدأ", "**ستتدرّب على:** فحص هل الشجرة شجرة بحث، إدخال قيمة وحذفها دون أن يختلّ الترتيب، البحث في مسار واحد، إعادة بناء شجرة من تمشيطين، وتحديد نجاعة كل عملية بحسب شكل الشجرة. **تحتاج إلى:** الشجرة الثنائية والتمشيط والارتفاع (الوحدة 6)، التراجعية (الوحدة 1)، ودرجات النجاعة (الوحدة 2).")),
  ], in: [1, 1], after: "start" },
  { blocks: [
    ADD("d02", XNOTE("القاعدة التي نعمل بها: القيمة المساوية في اليمين", "الشرط في الكتاب هنا يسمح بالتساوي في الجهتين. لكن العمليات في هذه الوحدة تضع القيمة المساوية في **اليمين** دائمًا. لذلك نعمل بقاعدة واحدة: كل ما في اليسار **أصغر** من الأب، وكل ما في اليمين **أكبر أو يساوي** الأب. حين تكون كل القيم مختلفة لا يوجد فرق بين الصيغتين.")),
  ], in: [1, 1], after: "b03" },
  { blocks: [
    ADD("d04", XNOTE("بكلمات أدقّ", "في الشجرة الكاملة كل مستوى فيه أكبر عدد ممكن من الخلايا، ربما باستثناء المستوى الأخير، وخلايا المستوى الأخير مرتّبة من اليسار بلا فراغات. لذلك يجوز أن يكون لخلية في المستوى **قبل الأخير** ابن واحد أو لا أبناء.")),
  ], in: [4, 2], after: "b11" },
  { blocks: [
    ADD("d01", XNOTE("نجاعة الإدخال والبناء", "القيمة الجديدة تنزل في مسار واحد، فنجاعة `InsertIntoBST` هي `O(h)`، حيث `h` ارتفاع الشجرة. العملية `ToBST` تُدخل `n` قيم، ونجاعتها تتعلّق بترتيبها. إذا كانت القيم مرتّبة تصير الشجرة سلسلة، وكل قيمة تمرّ على كل ما سبقها: `O(n²)`.")),
  ], in: [2, 1], after: "b08" },
  { blocks: [
    ADD("d01", XP("تخيّل لعبة: أفكّر في عدد بين 1 و100. تسأل: هل هو 50؟ فأجيب: **أصغر**. الآن لا حاجة إلى فحص أي عدد فوق 50. جواب واحد أزال نصف الأعداد. البحث في شجرة البحث يعمل هكذا: كل خلية تقول لك إلى أي جهة تنزل، والجهة الثانية كلها لا تهمّك.")),
  ], in: [4, 1], after: "b01" },
  { blocks: [
    ADD("d01", FIG("شجرة ليست كاملة", [{ kind: "tree", tree: [25, [14, null, 20], [29, 28, 30]], hi: ["L"], label: "المستوى الأخير تنقصه خلية من اليسار" }])),
  ], in: [4, 2], after: "c02" },
  { blocks: [
    ADD("d02", XTABLE(["بعد كم خطوة؟", "كم خلية بقيت؟"], [["`0` (عند الجذر)", "`15`"], ["`1`", "`7`"], ["`2`", "`3`"], ["`3`", "`1`"], ["`4`", "`0`: القيمة غير موجودة"]], { caption: "بحث في شجرة ممتلئة فيها 15 خلية: كل خطوة تترك النصف تقريبًا" })),
    ADD("d03", XP("إذن `log n` هو بالتقريب عدد المرات التي نستطيع أن نقسم فيها `n` على 2 حتى نصل إلى 1. مع مليون خلية نحتاج حوالي 20 خطوة فقط. نسمّي شجرة ارتفاعها قريب من `log n` شجرة **متوازنة**: لا جهة فيها أعمق بكثير من الأخرى.")),
  ], in: [4, 2], after: "b13" },
  { blocks: [
    ADD("d01", XNOTE("نجاعة الطريقتين", "في الطريقة الأولى نحسب عند كل خلية الأكبر والأصغر من جديد، فتُزار الخلايا السفلى مرات كثيرة. إذا كانت الشجرة سلسلة تصل النجاعة إلى `O(n²)`. في الطريقة الثانية نحفظ نتيجة `Inorder` في مصفوفة ونفحص أنّها تصاعدية: `O(n)`، لكن مع مصفوفة إضافية فيها `n` خانات.")),
  ], in: [5, 1], after: "b17" },
  // ── الحذف الصعب ─────────────────────────────────────────────────────────────────────────────────────────────────────
  { page: {
    num: 90, title: "حذف خلية لها ابنان: حين تكون لأصغر قيمة شجرة تحتها",
    objective: "أن تحذف خلية لها ابنان حتى إذا لم تكن أصغر قيمة في اليمين ورقة، وأن تعرف نجاعة الحذف.",
    keywords: ["حذف", "أصغر قيمة في اليمين", "ابن أيمن", "أكبر قيمة في اليسار", "نجاعة الحذف"],
    blocks: [
      XH("أصغر قيمة في اليمين ليست دائمًا ورقة", 2),
      XP("في الأمثلة السابقة كانت أصغر قيمة في الشجرة الفرعية اليمنى ورقة. لكن قد يكون لها **ابن أيمن**. ابن أيسر لا يمكن أن يكون لها: لو وُجد لكانت قيمته أصغر منها."),
      FIG("`DeleteFromBST(bt, 50)`", [
        { kind: "tree", tree: HARD, hi: ["", "RL"], label: "قبل: أصغر قيمة في اليمين 60، ولها ابن أيمن" },
        { kind: "tree", tree: HARD2, hi: ["", "RL"], label: "بعد: 60 في الجذر، و65 أخذت مكانها" },
      ]),
      XOL(["ننسخ 60 إلى الخلية التي كانت فيها 50.", "نحذف 60 من الشجرة الفرعية اليمنى. لخليتها ابن واحد، فهذا حذف من **الحالة 2**.", "ابنها 65 يحلّ مكانها، ويصير الابن الأيسر للخلية 70."], { title: "ماذا يحدث؟" }),
      XP("الكود التالي هو `DeleteFromBST` نفسها، مكتوبة أقصر: حين يكون `GetLeft()` هو `null` نعيد `GetRight()`. إذا كانت الخلية ورقة فهذا أيضًا `null`، فتدخل الحالة 1 في الحالة 2."),
      TRACE({ title: "الحذف حين يكون لأصغر قيمة ابن أيمن", code: DELETE, lib: [MIN_OF_BST, ORDERS], quiet: ["MinOfBST", "InOrder"], run: treeOf("bt", HARD) + "\nbt = DeleteFromBST(bt, 50);\nInOrder(bt);", input: "أصغر قيمة لها ابن", given: "الشجرة `bt` التي في الرسم، والأمر `bt = DeleteFromBST(bt, 50);`، ثم طباعة `InOrder`.", description: "راقب الاستدعاء الثاني: هو يحذف 60 من الشجرة الفرعية اليمنى.", cases: [
        { label: "الابن الأيمن نفسه", run: treeOf("bt", [50, 30, [70, null, 80]]) + "\nbt = DeleteFromBST(bt, 50);\nInOrder(bt);", given: "الابن الأيمن 70 بلا ابن أيسر، فهو أصغر قيمة في اليمين." },
        { label: "خلية واحدة", run: treeOf("bt", 50) + "\nbt = DeleteFromBST(bt, 50);\nConsole.WriteLine(bt == null);", given: "الجذر وحده: تصير الشجرة فارغة." },
      ] }),
      XH("الإمكانية الثانية في الكود: أكبر قيمة في اليسار", 3),
      XP("نبدّل ثلاثة أسطر فقط في حالة الابنين، ونسمّي العملية `DeleteByMax`. العملية `MaxOfBST` تمشي إلى اليمين حتى النهاية. نشترط هنا أنّ القيم لا تتكرّر: لو تكرّرت أكبر قيمة في اليسار لبقيت نسخة منها في يسار الجذر، وهذا يخالف قاعدة الإدخال."),
      proved(XCS(BY_MAX_LINES), { code: DELETE_BY_MAX, lib: ORDERS, run: treeOf("bt", [50, [30, 10, [40, 35, null]], 70]) + "\nbt = DeleteByMax(bt, 50);\nPreOrder(bt);", out: "40 30 10 35 70 " }),
      XNOTE("النجاعة", "الحذف `O(h)`: ننزل إلى الخلية في مسار واحد. إذا كان لها ابنان ننزل من ابنها الأيمن إلى أصغر قيمة مرتين: مرة لنجدها ومرة لنحذفها. كل نزول لا يزيد على ارتفاع الشجرة، فالمجموع يبقى `O(h)`. في شجرة متوازنة `O(log n)`، وفي سلسلة `O(n)`."),
      proved(MC("معطاة شجرة البحث: الجذر 20، ابنه الأيسر 10، وابنه الأيمن 40. للخلية 40 ابن أيسر 25 وابن أيمن 50، وللخلية 25 ابن أيمن 30. نحذف 20 بأصغر قيمة في اليمين. ما الابن الأيسر للخلية 40 بعد الحذف؟", ["25", "لا يوجد: يصير `null`", "10", "*30"], "القيمة 25 تنتقل إلى الجذر. خليتها القديمة تُحذف، وابنها 30 يحلّ مكانها ابنًا أيسر للخلية 40.", { hints: ["أي قيمة تنتقل إلى الجذر؟", "هل كانت هذه القيمة في ورقة؟"] }), { code: DELETE, lib: MIN_OF_BST, run: treeOf("bt", [20, 10, [40, [25, null, 30], 50]]) + "\nbt = DeleteFromBST(bt, 20);" + print("bt.GetRight().GetLeft().GetValue()"), out: "30" }),
      proved(SHORT("في الشجرة نفسها (قبل أي حذف) نفّذنا `bt = DeleteFromBST(bt, 40);`. ما القيمة التي صارت الابن الأيمن للجذر؟", "50", "للخلية 40 ابنان. الشجرة الفرعية اليمنى لها هي الخلية 50 وحدها، فهي أصغر قيمة هناك."), { code: DELETE, lib: MIN_OF_BST, run: treeOf("bt", [20, 10, [40, [25, null, 30], 50]]) + "\nbt = DeleteFromBST(bt, 40);" + print("bt.GetRight().GetValue()"), out: "50" }),
    ],
  }, in: 6 },
  // ── إعادة بناء شجرة عادية ────────────────────────────────────────────────────────────────────────────────────────────
  { page: {
    num: 90, title: "إعادة البناء من `Postorder`، وحين لا تكفي المعلومات",
    objective: "أن تعيد بناء شجرة ليست شجرة بحث من `Inorder` و `Postorder`، وأن تعرف أي زوج من التمشيطات لا يكفي.",
    keywords: ["Postorder", "Inorder", "إعادة بناء", "شجرة ليست شجرة بحث", "BuildFromPost"],
    blocks: [
      XH("الجذر في النهاية", 2),
      XP("في `Postorder` الأب يأتي **بعد** ابنيه. لذلك الجذر هو **آخر** قيمة، لا أول قيمة. ما عدا ذلك الفكرة نفسها: نبحث عن الجذر في `Inorder`، وما قبله في اليسار وما بعده في اليمين."),
      XP("مثال لشجرة **ليست شجرة بحث**: `Inorder` هو `[4,9,2,7,3,8]` و `Postorder` هو `[4,2,9,8,3,7]`. انتبه: قيم `Inorder` ليست مرتّبة، وهذا لا يمنع إعادة البناء."),
      XTABLE(["القيم في `Inorder`", "الأب: آخر قيمة في الجزء نفسه من `Postorder`", "اليسار", "اليمين"], [
        ["`[4,9,2,7,3,8]`", "`7`", "`[4,9,2]`", "`[3,8]`"],
        ["`[4,9,2]`", "`9`", "`[4]`", "`[2]`"],
        ["`[3,8]`", "`3`", "فارغ", "`[8]`"],
      ]),
      FIG("إعادة البناء خطوة بعد خطوة", [
        { kind: "tree", tree: [7, "4,9,2", "3,8"], hi: ["L", "R"], label: "الجذر 7" },
        { kind: "tree", tree: [7, [9, 4, 2], "3,8"], hi: ["R"], label: "الأب 9 في اليسار" },
        { kind: "tree", tree: PLAIN, label: "الأب 3 في اليمين، وله ابن أيمن 8" },
      ]),
      XH("الكود، بلا مصفوفات جديدة", 3),
      XP("بدل نسخ أجزاء المصفوفتين نحفظ أين يبدأ الجزء في كل مصفوفة (`fromIn` و `fromPost`) وكم قيمة فيه (`size`)."),
      TRACE({ title: "`BuildFromPost` على شجرة من 3 قيم", code: FROM_POST, run: "int[] InA = { 9, 7, 3 };\nint[] PostA = { 9, 3, 7 };\nBinNode<int> bt = BuildFromPost(InA, PostA, 0, 0, 3);", input: "جذر وابنان", given: "`InA = {9, 7, 3}` و `PostA = {9, 3, 7}`، والاستدعاء `BuildFromPost(InA, PostA, 0, 0, 3)`.", description: "في كل استدعاء: أين يبدأ الجزء؟ ما آخر قيمة فيه؟", cases: [
        { label: "سلسلة", run: "int[] InA = { 5, 8 };\nint[] PostA = { 8, 5 };\nBinNode<int> bt = BuildFromPost(InA, PostA, 0, 0, 2);", given: "`InA = {5, 8}` و `PostA = {8, 5}`: للجذر 5 ابن أيمن فقط." },
        { label: "شجرة فارغة", run: "int[] InA = new int[0];\nint[] PostA = new int[0];\nBinNode<int> bt = BuildFromPost(InA, PostA, 0, 0, 0);\nConsole.WriteLine(bt == null);", given: "المصفوفتان بطول 0، و `size = 0`." },
      ] }),
      XNOTE("الشرط والنجاعة", "القيم لا تتكرّر، والمصفوفتان من الشجرة نفسها. لكل خلية نبحث عن الأب في `InA`. إذا كانت الشجرة سلسلة إلى اليسار نبحث كل مرة حتى نهاية الجزء، فالنجاعة `O(n²)`. في شجرة متوازنة `O(n log n)`. الشيء نفسه صحيح للعملية `BuildTree`."),
      XH("`Preorder` و `Postorder` وحدهما لا يكفيان", 3),
      FIG("شجرتان مختلفتان، والتمشيطان متساويان", [
        { kind: "tree", tree: [1, 2, null], label: "`Preorder`: 1 ثم 2، و `Postorder`: 2 ثم 1" },
        { kind: "tree", tree: [1, null, 2], label: "`Preorder`: 1 ثم 2، و `Postorder`: 2 ثم 1" },
      ]),
      XP("التمشيطان يقولان من الأب، لكن لا أحد منهما يقول في أي **جهة** الابن الوحيد. فقط `Inorder` يفصل بين اليسار واليمين."),
      proved(MC("معطى: `Inorder` هو `[6,1,8,5]` و `Postorder` هو `[6,8,5,1]`. ما الابن الأيمن للجذر؟", ["8", "*5", "6", "لا يوجد ابن أيمن"], "الجذر هو آخر قيمة في `Postorder`: 1. بعده في `Inorder` القيمتان 8 و5. من بينهما 5 تظهر أخيرًا في `Postorder`، فهي الأب، و8 ابنها الأيسر.", { hints: ["ما الجذر؟", "من القيم التي في اليمين، أيها تظهر أخيرًا في `Postorder`؟"] }), { code: FROM_POST, run: "int[] InA = { 6, 1, 8, 5 };\nint[] PostA = { 6, 8, 5, 1 };\nBinNode<int> bt = BuildFromPost(InA, PostA, 0, 0, 4);" + print("bt.GetRight().GetValue()"), out: "5" }),
      MC("معطى تمشيطان لشجرة بحث قيمها لا تتكرّر. أي معطى لا يكفي لإعادة بنائها؟", ["`Preorder` فقط", "`Postorder` فقط", "`Preorder` و `Postorder`", "*`Inorder` فقط"], "في شجرة بحث `Inorder` هو القيم مرتّبة، ونعرفه من أي تمشيط آخر بعد الترتيب. لكن `Inorder` وحده لا يقول شيئًا عن الشكل: كل أشجار البحث التي فيها القيم نفسها تعطي `Inorder` نفسه."),
    ],
  }, in: 7 },
  // ── درس 90 ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  { lesson: { num: 90, title: "الشكل يحدّد النجاعة", pages: [
    {
      num: 91, title: "مسار واحد أم كل الخلايا؟",
      objective: "أن تحدّد نجاعة عملية على شجرة بحث بسؤال واحد: كم خلية تزور من كل مستوى؟",
      keywords: ["نجاعة", "O(h)", "O(n)", "O(log n)", "منحنيات النموّ"],
      blocks: [
        XH("سؤال واحد يكفي", 2),
        XP("اسأل عن كل عملية: عند كل خلية، هل تنزل إلى **جهة واحدة** أم إلى **الجهتين**؟"),
        XLIST([
          ["جهة واحدة", "تزور خلية واحدة على الأكثر من كل مستوى: `O(h)`. مثل البحث، الإدخال، الحذف، أصغر قيمة وأكبر قيمة."],
          ["الجهتان عند كل خلية", "تزور كل الخلايا: `O(n)`، مهما كان شكل الشجرة. مثل `InOrder`، عدد الخلايا، المجموع، الارتفاع."],
          ["مرة جهة ومرة الجهتان", "تترك أحيانًا جهة كاملة، لكن في أسوأ الحالات تزور كل الخلايا: `O(n)`. مثل عدد القيم التي بين `Low` و `High`."],
        ]),
        XP("و `h` نفسه يتعلّق بالشكل: حوالي `log n` في شجرة متوازنة، و `n - 1` في سلسلة. لذلك نقول إنّ البحث `O(n)` في **أسوأ الحالات**، وأنّه `O(log n)` حين تكون الشجرة متوازنة."),
        GROWTH({
          title: "البحث عن قيمة غير موجودة، والبناء من قيم مرتّبة", what: "عدد الخلايا التي نزورها", ns: [1, 3, 7, 15, 31],
          description: "الأعداد حسبتها البرامج نفسها. قارن السلسلة بالشجرة القصيرة عند `n = 31`. العملية `FromSorted` في البرنامج الأول تبني شجرة قصيرة من مصفوفة مرتّبة؛ سنكتبها معًا في الصفحة التالية.",
          programs: [
            { name: "بحث في شجرة قصيرة", order: "O(log n)", code: STEPS_SHORT, lib: FROM_SORTED, quiet: ["FromSorted"] },
            { name: "بحث في سلسلة", order: "O(n)", code: STEPS_CHAIN },
            { name: "بناء سلسلة بالعملية ToBST", order: "O(n²)", code: COUNT_BUILD },
          ],
        }),
        CLASSIFY("شجرة بحث ارتفاعها `h` وفيها `n` خلايا. ما نجاعة كل عملية في أسوأ الحالات؟", ["`O(h)`", "`O(n)`"], [["اطبع القيم التي في المسار من الجذر إلى القيمة 40", 0], ["كم ورقة في الشجرة؟", 1], ["ما الفرق بين أكبر قيمة وأصغر قيمة؟", 0], ["هل كل القيم زوجية؟", 1], ["ما ثاني أصغر قيمة؟", 0], ["انسخ الشجرة إلى شجرة جديدة", 1]], "الفرق بين الأكبر والأصغر: مساران فقط، واحد إلى اليمين وواحد إلى اليسار. ثاني أصغر قيمة: ننزل دائمًا إلى الأسفل، ولا نزور كل الخلايا. الأوراق والقيم الزوجية والنسخ قد تحتاج كل الخلايا، لأنّ الترتيب لا يساعد فيها."),
        MC("شجرة بحث فيها 1000 خلية وارتفاعها 999. كم خلية يزور البحث على الأكثر؟", ["10", "500", "*1000", "2000"], "الارتفاع 999 يعني 1000 مستوى، وفي كل مستوى خلية واحدة: الشجرة سلسلة. البحث قد يمرّ عليها كلها. لذلك لا نقول إنّ البحث `O(log n)` دائمًا، بل `O(h)`."),
        XP("فكرة مهمّة: ترتيب مصفوفة بمساعدة شجرة بحث (`ToBST` ثم `InOrder`) كلفته الأساسية هي **البناء**: `O(n log n)` إذا خرجت الشجرة متوازنة، و `O(n²)` إذا كانت القيم مرتّبة من البداية."),
      ],
    },
    {
      num: 92, title: "من مصفوفة مرتّبة إلى شجرة قصيرة",
      objective: "أن تبني من مصفوفة مرتّبة شجرة بحث متوازنة، بدل سلسلة.",
      keywords: ["FromSorted", "مصفوفة مرتّبة", "شجرة متوازنة", "الوسط"],
      blocks: [
        XH("ابدأ من الوسط", 2),
        XP("إذا أعطينا `ToBST` مصفوفة مرتّبة نحصل على سلسلة، لأنّ الجذر هو أصغر قيمة. نريد جذرًا يقسم القيم إلى نصفين، وهذا هو **الوسط**. وبعد ذلك نفعل الشيء نفسه في كل نصف، بشكل تراجعي."),
        FIG("القيم نفسها من المصفوفة المرتّبة `[2,4,6,8,10]`", [
          { kind: "tree", tree: [2, null, [4, null, [6, null, [8, null, 10]]]], facts: true, label: "`ToBST`: سلسلة" },
          { kind: "tree", tree: [6, [2, null, 4], [8, null, 10]], facts: true, label: "`FromSorted`: الجذر هو الوسط" },
        ]),
        TRACE({ title: "`FromSorted`: الوسط يصير جذرًا", code: FROM_SORTED, run: "int[] A = { 2, 4, 6, 8, 10 };\nBinNode<int> bt = FromSorted(A, 0, A.Length - 1);", input: "5 قيم", given: "المصفوفة المرتّبة `A = {2, 4, 6, 8, 10}`، والاستدعاء `FromSorted(A, 0, 4)`.", description: "`from` و `to` هما حدود الجزء الذي نبني منه الآن.", cases: [
          { label: "قيمتان", run: "int[] A = { 3, 9 };\nBinNode<int> bt = FromSorted(A, 0, A.Length - 1);", given: "المصفوفة `A = {3, 9}`: الوسط هو الخانة 0." },
          { label: "مصفوفة فارغة", run: "int[] A = new int[0];\nBinNode<int> bt = FromSorted(A, 0, A.Length - 1);\nConsole.WriteLine(bt == null);", given: "مصفوفة طولها 0: الاستدعاء `FromSorted(A, 0, -1)` يعيد شجرة فارغة." },
        ] }),
        XNOTE("النجاعة", "`O(n)`: كل خانة في المصفوفة تصير خلية واحدة، ولا يوجد أي بحث. وارتفاع الشجرة حوالي `log n`. الشرط: المصفوفة مرتّبة ترتيبًا تصاعديًا، والقيم لا تتكرّر."),
        XP("إذا كانت عندك شجرة بحث صارت طويلة، تستطيع أن تجعلها متوازنة: تنسخ قيمها إلى مصفوفة بتمشيط `Inorder`، ثم تبني شجرة جديدة بالعملية `FromSorted`."),
        proved(SHORT("ما الجذر الذي تختاره `FromSorted` للمصفوفة `[1,3,5,7]`؟", "3", "`mid = (0 + 3) / 2 = 1`، لأنّ القسمة صحيحة. القيمة في الخانة 1 هي 3.", { hints: ["احسب `mid` بقسمة أعداد صحيحة."] }), { code: FROM_SORTED, run: "int[] A = { 1, 3, 5, 7 };" + print("FromSorted(A, 0, 3).GetValue()"), out: "3" }),
        MC("ماذا يحدث إذا كتبنا `FromSorted(A, from, mid)` بدل `FromSorted(A, from, mid - 1)`؟", ["نحصل على الشجرة نفسها", "*التراجعية لا تتوقّف: قيمة الوسط تبقى في الجزء إلى ما لا نهاية", "تخرج شجرة ليست شجرة بحث، لكنّ البرنامج ينتهي", "نحصل على سلسلة"], "إذا بقيت قيمة واحدة فإنّ `from` و `to` و `mid` متساوية. الاستدعاء يعود إلى الجزء نفسه بلا نقصان، فلا نصل إلى شرط التوقّف."),
        ORDER("رتّب خطوات تحويل شجرة بحث طويلة إلى شجرة متوازنة:", ["نعدّ خلايا الشجرة", "نبني مصفوفة بهذا الطول", "نملأ المصفوفة بتمشيط `Inorder`", "نستدعي `FromSorted` على كل المصفوفة"], "نحتاج العدد قبل المصفوفة، والمصفوفة الممتلئة والمرتّبة قبل البناء."),
      ],
    },
    {
      num: 93, title: "إدخال بلا تكرار، وحذف يحافظ على الأصل",
      objective: "أن تُدخل قيمة فقط إذا لم تكن موجودة، وأن تحافظ على شجرة قبل عملية تغيّرها.",
      keywords: ["InsertIfNew", "تكرار", "نسخ", "الحفاظ على الأصل"],
      blocks: [
        XH("هل نُدخل قيمة موجودة؟", 2),
        XP("`InsertIntoBST` تُدخل القيمة المساوية في اليمين. أحيانًا لا نريد تكرارًا، مثل أرقام الزبائن في متجر. العملية التالية تنزل في المسار نفسه، وإذا وجدت القيمة في الطريق تتوقّف وتعيد `false`. هذا ما يفعله أيضًا مختبر شجرة البحث."),
        TRACE({ title: "`InsertIfNew`: ندخل فقط قيمة جديدة", code: INSERT_NEW, run: treeOf("bt", [50, [30, null, 40], 70]) + "\nConsole.WriteLine(InsertIfNew(bt, 35));", input: "قيمة جديدة: 35", given: "الشجرة `bt`: الجذر 50، ابنه الأيسر 30 (وله ابن أيمن 40)، وابنه الأيمن 70. الاستدعاء `InsertIfNew(bt, 35)`.", description: "العملية تعيد `true` إذا أدخلت، و `false` إذا كانت القيمة موجودة.", cases: [
          { label: "قيمة موجودة: 40", run: treeOf("bt", [50, [30, null, 40], 70]) + "\nConsole.WriteLine(InsertIfNew(bt, 40));", given: "القيمة 40 موجودة في الشجرة نفسها." },
          { label: "قيمة مساوية للجذر", run: treeOf("bt", 50) + "\nConsole.WriteLine(InsertIfNew(bt, 50));", given: "شجرة فيها الجذر 50 فقط." },
        ] }),
        XNOTE("الشرط والنجاعة", "الشجرة غير فارغة، والعملية تغيّرها. النجاعة `O(h)`: مسار واحد. لا حاجة إلى استدعاء `ExistsInBST` أولًا ثم الإدخال: هذا يمشي المسار نفسه مرتين."),
        XH("الإدخال والحذف يغيّران الشجرة", 2),
        XP("بعد `bt = DeleteFromBST(bt, 30);` لا توجد طريقة لإرجاع الشجرة القديمة. إذا طلب السؤال أن تبقى الشجرة الأصلية، ننسخها أولًا بالعملية `CopyTree` من الوحدة السابقة، ونغيّر النسخة."),
        proved(XCS("BinNode<int> smaller = CopyTree(bt);\nsmaller = DeleteFromBST(smaller, 30);"), { code: COPY_TREE, lib: [DELETE, MIN_OF_BST, ORDERS], run: treeOf("bt", [50, [30, 10, 40], 70]) + "\nBinNode<int> smaller = CopyTree(bt);\nsmaller = DeleteFromBST(smaller, 30);\nInOrder(bt);\nConsole.WriteLine();\nInOrder(smaller);", out: "10 30 40 50 70 \n10 40 50 70 " }),
        proved(MC("الشجرة `bt` جذرها 50 وابناه 30 و70. نفّذنا `BinNode<int> other = bt;` ثم `other = DeleteFromBST(other, 30);`. ماذا يطبع `InOrder(bt);`؟", ["`[30,50,70]`، لأنّنا حذفنا من `other`", "*`[50,70]`", "لا شيء: الشجرة صارت فارغة", "خطأ في التشغيل"], "`other = bt` ينسخ المؤشّر فقط. الشجرة واحدة، والخلية 50 نفسها فقدت ابنها الأيسر. لذلك نحتاج `CopyTree`."), { code: DELETE, lib: [MIN_OF_BST, ORDERS], run: treeOf("bt", [50, 30, 70]) + "\nBinNode<int> other = bt;\nother = DeleteFromBST(other, 30);\nInOrder(bt);", out: "50 70 ", loose: true }),
        proved(SHORT("شجرة بحث فيها الجذر 8 فقط. أدخلنا بالعملية `InsertIfNew` القيم 3 و8 و10 و3 و9 بهذا الترتيب. كم خلية في الشجرة الآن؟", "4", "القيم 3 و10 و9 جديدة. القيمتان 8 و3 (المرة الثانية) كانتا موجودتين. مع الجذر: 4 خلايا."), { code: INSERT_NEW, lib: "public static int Size(BinNode<int> bt)\n{\n    if (bt == null) return 0;\n    return 1 + Size(bt.GetLeft()) + Size(bt.GetRight());\n}", run: treeOf("bt", 8) + "\nint[] A = { 3, 8, 10, 3, 9 };\nfor (int i = 0; i < A.Length; i++)\n    InsertIfNew(bt, A[i]);" + print("Size(bt)"), out: "4" }),
      ],
    },
  ] } },
  // ── درس 94 ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  { lesson: { num: 94, title: "ملخص الوحدة وأخطاء شائعة", pages: [
    {
      num: 91, title: "ملخص الوحدة",
      objective: "أن تراجع في صفحة واحدة قواعد شجرة البحث وعملياتها ونجاعتها.",
      keywords: ["ملخص", "نجاعة", "شجرة بحث"],
      blocks: [
        XLIST([
          ["شجرة بحث", "عند كل خلية: كل ما في يسارها ليس أكبر منها، وكل ما في يمينها ليس أصغر منها. عند الإدخال نضع القيمة المساوية في اليمين."],
          ["`Inorder`", "يطبع قيم شجرة البحث بترتيب تصاعدي."],
          ["حذف", "ورقة: تختفي. ابن واحد: يحلّ مكانها. ابنان: ننسخ أصغر قيمة في اليمين ثم نحذفها من هناك."],
          ["إعادة بناء", "`Preorder` أو `Postorder` يحدّد الأب، و `Inorder` يحدّد الجهتين. القيم لا تتكرّر."],
        ], { title: "أهم القواعد" }),
        XTABLE(["العملية", "ما تفعله", "النجاعة", "سلسلة", "متوازنة"], [
          ["`ExistsInBST`", "تبحث عن قيمة", "`O(h)`", "`O(n)`", "`O(log n)`"],
          ["`InsertIntoBST`", "تُدخل قيمة", "`O(h)`", "`O(n)`", "`O(log n)`"],
          ["`DeleteFromBST`", "تحذف قيمة", "`O(h)`", "`O(n)`", "`O(log n)`"],
          ["`MinOfBST`، `MaxOfBST`", "أصغر أو أكبر قيمة", "`O(h)`", "`O(n)`", "`O(log n)`"],
          ["`InOrder`", "تطبع كل القيم", "`O(n)`", "`O(n)`", "`O(n)`"],
          ["`ToBST`", "تبني شجرة من مصفوفة", "`O(n * h)`", "`O(n²)`", "`O(n log n)`"],
          ["`FromSorted`", "تبني شجرة قصيرة من مصفوفة مرتّبة", "`O(n)`", "لا تُبنى سلسلة", "`O(n)`"],
        ], { caption: "`h` ارتفاع الشجرة و `n` عدد خلاياها" }),
        XLIST([
          ["أنزل إلى جهة أم إلى الجهتين؟", "إذا كانت المقارنة مع قيمة الخلية تكفي لأعرف الجهة: جهة واحدة. إذا كان الشرط لا يتعلّق بالترتيب (زوجي، ورقة): الجهتان."],
          ["متى أستعمل `Inorder`؟", "حين نحتاج **كل** القيم بترتيبها: طباعة مرتّبة، الفرق الأصغر، هل تتكرّر قيمة؟ لقيمة واحدة فقط، مثل أكبر قيمة أصغر من `x`، يكفي مسار واحد."],
          ["متى أكتب `bt = …`؟", "حين قد يتبدّل الجذر: في الحذف."],
        ], { title: "كيف أعرف؟" }),
      ],
    },
    {
      num: 92, title: "أخطاء شائعة",
      objective: "أن تتعرّف على أخطاء متكرّرة في عمليات شجرة البحث وأن تصحّحها.",
      keywords: ["أخطاء شائعة", "أين الخطأ؟", "NullReferenceException"],
      blocks: [
        XP("كل مقطع في هذه الصفحة **فيه خطأ** أو يعمل ببطء بلا سبب. حاول أن تجد المشكلة قبل أن تقرأ ما تحت الكود."),
        XH("خطأ 1: خلية جديدة لا يربطها أحد", 3),
        proved(XCS(M_INSERT), { code: M_INSERT, lib: ORDERS, run: treeOf("bt", [50, 30, null]) + "\nInsertIntoBST(bt, 70);\nInOrder(bt);", out: "30 50 " }),
        XP("أدخلنا 70 إلى شجرة فيها 50 و30، وطبعنا: `30 50`. القيمة 70 ضاعت. البارامتر `bt` نسخة من المؤشّر: الخلية الجديدة حُفظت في النسخة فقط، وأبوها لا يشير إليها. **التصحيح:** نتوقّف عند الأب ونربط من عنده. في جهة اليمين: إذا كان `bt.GetRight() == null` نكتب `bt.SetRight(new BinNode<int>(Value));`، وإلا نستدعي العملية على الابن الأيمن. في جهة اليسار نفعل الشيء نفسه مع `GetLeft` و `SetLeft`."),
        XH("خطأ 2: نتوقّف متأخّرين خطوة", 3),
        proved(XCS(M_MIN), { code: M_MIN, run: treeOf("bt", [50, 30, 70]) + print("MinOfBST(bt)"), out: "", allowError: true }),
        XP("الحلقة تنتهي حين يصير `bt` هو `null`، ثم نطلب منه قيمة: `NullReferenceException`، لكل شجرة. **التصحيح:** شرط الحلقة `while (bt.GetLeft() != null)`. نتوقّف **عند** آخر خلية، لا بعدها."),
        XH("خطأ 3: ننسخ أصغر قيمة ولا نحذفها", 3),
        proved(XCS(M_COPY_ONLY), { code: M_COPY_FULL, lib: [MIN_OF_BST, ORDERS], run: treeOf("bt", [50, 30, [70, 60, 80]]) + "\nbt = DeleteFromBST(bt, 50);\nInOrder(bt);", out: "30 60 60 70 80 " }),
        XP("حذفنا 50 من شجرة فيها 30 و50 و60 و70 و80، وطبعنا: `30 60 60 70 80`. القيمة 60 موجودة مرتين. **التصحيح:** قبل `return` نكتب `bt.SetRight(DeleteFromBST(bt.GetRight(), Min));`."),
        XH("خطأ 4: نحذف الجذر ولا نحفظ الجذر الجديد", 3),
        proved(XCS(M_ROOT), { code: ORDERS, lib: [DELETE, MIN_OF_BST], run: treeOf("bt", [50, null, 70]) + "\nDeleteFromBST(bt, 50);\nInOrder(bt);", out: "50 70 " }),
        XP("للجذر 50 ابن أيمن فقط (70). العملية أعادت الخلية 70، لكنّنا لم نحفظ الجواب. `bt` ما زال يشير إلى 50، فطُبع `50 70`. **التصحيح:** `bt = DeleteFromBST(bt, 50);`."),
        XH("أين الخطأ؟", 2),
        XCS(M_SIDE),
        proved(MC("في شجرة جذرها 50 وابناه 30 و70، الاستدعاء `ExistsInBST(bt, 70)` يعيد `False`. ما الخطأ؟", ["الشجرة الفارغة يجب أن تعيد `true`", "يجب أن نبحث في الجهتين دائمًا", "*اتجاه النزول معكوس عند كل خلية", "يجب أن نفحص الأبناء قبل الخلية"], "50 أصغر من 70، فالقيمة 70 في **اليمين**. العملية نزلت إلى اليسار. البحث في الجهتين يعطي جوابًا صحيحًا، لكنّه يضيّع فائدة الترتيب.", { hints: ["تتبّع عند الجذر: إلى أي جهة ننزل؟"] }), { code: M_SIDE, run: treeOf("bt", [50, 30, 70]) + print("ExistsInBST(bt, 70)"), out: "False", loose: true }),
        XCS(M_SEARCH),
        proved(MC("العملية أعلاه تعيد دائمًا جوابًا صحيحًا. لماذا لا نقبلها لشجرة بحث؟", ["لأنّها تفشل مع قيمة غير موجودة", "*لأنّها لا تستعمل ترتيب القيم", "لأنّها تغيّر الشجرة", "لأنّها لا تتوقّف حين تجد القيمة"], "عند قيمة غير موجودة تمرّ العملية على الجهتين عند كل خلية: `O(n)`. البحث الصحيح ينزل إلى جهة واحدة: `O(h)`."), { code: M_SEARCH, run: treeOf("bt", [50, 30, 70]) + print("ExistsInBST(bt, 60)"), out: "False", loose: true }),
      ],
    },
  ] } },
];
