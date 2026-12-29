// إثراء الوحدة 3 — عمليات السلسلة خطوة بخطوة (ليس من الكتاب). تستعمل الفئة `Node<T>` كما في الكتاب.
import { ADD, XP, XH, XNOTE, XTABLE, XOL, XLIST, XCS, XTIP, TRACE, FIG, MC, TF, SHORT, ORDER, CLASSIFY, proved, provedCount, chainOf } from "../dsl.mjs";

const chain = (name, values) => chainOf(name, "int", values);
const SHOW = `
public static string Show(Node<int> Head)
{
    string s = "[";
    Node<int> Pos = Head;
    while (Pos != null)
    {
        s += Pos.GetValue();
        if (Pos.HasNext()) s += ",";
        Pos = Pos.GetNext();
    }
    return s + "]";
}`;
const inMain = body => "public static void Main()\n{\n" + body.split("\n").map(l => (l ? "    " + l : l)).join("\n") + "\n}";

const REFERENCE = inMain(`${chain("A", [4, 7])}
Node<int> B = A;
B.SetValue(9);
Console.WriteLine(A.GetValue());`);
const COPY = `
public static Node<int> CopyChain(Node<int> Head)
{
    if (Head == null)
        return null;
    Node<int> First = new Node<int>(Head.GetValue());
    Node<int> Last = First;
    Node<int> Pos = Head.GetNext();
    while (Pos != null)
    {
        Last.SetNext(new Node<int>(Pos.GetValue()));
        Last = Last.GetNext();
        Pos = Pos.GetNext();
    }
    return First;
}`;
const COPY_RUN = v => chain("Head", v) + "\nNode<int> Copy = CopyChain(Head);\nif (Copy != null) Copy.SetValue(100);\nConsole.WriteLine(Show(Head));\nConsole.WriteLine(Show(Copy));";
const REVERSE = `
public static Node<int> Reverse(Node<int> Head)
{
    Node<int> Done = null;
    Node<int> Pos = Head;
    while (Pos != null)
    {
        Node<int> Next = Pos.GetNext();
        Pos.SetNext(Done);
        Done = Pos;
        Pos = Next;
    }
    return Done;
}`;
const REVERSE_RUN = v => chain("Head", v) + "\nConsole.WriteLine(Show(Reverse(Head)));";
const MERGE = `
public static Node<int> Merge(Node<int> A, Node<int> B)
{
    Node<int> Start = new Node<int>(0);
    Node<int> Last = Start;
    while (A != null && B != null)
    {
        if (A.GetValue() <= B.GetValue())
        {
            Last.SetNext(A);
            A = A.GetNext();
        }
        else
        {
            Last.SetNext(B);
            B = B.GetNext();
        }
        Last = Last.GetNext();
    }
    if (A != null)
        Last.SetNext(A);
    else
        Last.SetNext(B);
    return Start.GetNext();
}`;
const MERGE_RUN = (a, b) => chain("A", a) + "\n" + chain("B", b) + "\nConsole.WriteLine(Show(Merge(A, B)));";
const LOST = inMain(`${chain("Head", [5, 8, 6])}
Node<int> Added = new Node<int>(7);
Head.SetNext(Added);
Added.SetNext(Head.GetNext());`);
const KEPT = inMain(`${chain("Head", [5, 8, 6])}
Node<int> Added = new Node<int>(7);
Added.SetNext(Head.GetNext());
Head.SetNext(Added);`);

// ── added pieces: the head, neighbours, deleting ─────────────────────────────────────────────────────────────────────
// the book's class of units 3.1–3.4 (no <T>), for the additions beside its DeleteNode
const SHOW_NODE = SHOW.replaceAll("Node<int>", "Node");
const DELETE_NODE = `
public static bool DeleteNode(Node Head, int Num)
{
    Node Pos = Head;
    Node Previous = null, PosToDelete = null;
    while (Pos != null)
    {
        if (Pos.HasNext() && Pos.GetNext().GetValue() == Num)
        {
            Previous = Pos;
            PosToDelete = Pos.GetNext();
            break;
        }
        Pos = Pos.GetNext();
    }
    if (Pos == null)
        return false;
    Previous.SetNext(PosToDelete.GetNext());
    PosToDelete.SetNext(null);
    return true;
}`;
const GET_PREVIOUS = `
public static Node<int> GetPrevious(Node<int> Head, Node<int> Pos)
{
    Node<int> Previous = Head;
    while (Previous != null && Previous.GetNext() != Pos)
    {
        Previous = Previous.GetNext();
    }
    return Previous;
}`;
const GET_POS_REC = `
public static Node<int> GetPos(Node<int> Head, int N)
{
    if (Head == null)
        return null;
    if (Head.GetValue() == N)
        return Head;
    return GetPos(Head.GetNext(), N);
}`;
const ADD_FIRST_WRONG = `
public static void AddFirst(Node<int> Head, int N)
{
    Head = new Node<int>(N, Head);
}`;
const ADD_FIRST = `
public static Node<int> AddFirst(Node<int> Head, int N)
{
    return new Node<int>(N, Head);
}`;
const DELETE_VALUE = `
public static Node<int> DeleteValue(Node<int> Head, int Num)
{
    if (Head == null)
        return null;
    if (Head.GetValue() == Num)
        return Head.GetNext();
    Node<int> Pos = Head;
    while (Pos.HasNext() && Pos.GetNext().GetValue() != Num)
        Pos = Pos.GetNext();
    if (Pos.HasNext())
        Pos.SetNext(Pos.GetNext().GetNext());
    return Head;
}`;
const DELETE_VALUE_RUN = (v, n) => chain("Head", v) + "\nHead = DeleteValue(Head, " + n + ");\nConsole.WriteLine(Show(Head));";
const IS_SORTED = `
public static bool IsSorted(Node<int> Head)
{
    Node<int> Pos = Head;
    while (Pos != null && Pos.HasNext())
    {
        if (Pos.GetValue() > Pos.GetNext().GetValue())
            return false;
        Pos = Pos.GetNext();
    }
    return true;
}`;
const IS_SORTED_RUN = v => chain("Head", v) + "\nConsole.WriteLine(IsSorted(Head));";

// ── common mistakes: the wrong operation and the right one ───────────────────────────────────────────────────────────
const SORTED_WRONG = IS_SORTED.replace("Pos != null && Pos.HasNext()", "Pos != null");
const EXISTS = cond => `
public static bool Exists(Node<int> Head, int Num)
{
    Node<int> Pos = Head;
    while (${cond})
        Pos = Pos.GetNext();
    return Pos != null;
}`;
const DELETE_ALL_WRONG = `
// افترض أنّ الخلية الأولى لا تحوي Num
public static void DeleteAll(Node<int> Head, int Num)
{
    Node<int> Pos = Head;
    while (Pos != null && Pos.HasNext())
    {
        if (Pos.GetNext().GetValue() == Num)
            Pos.SetNext(Pos.GetNext().GetNext());
        Pos = Pos.GetNext();
    }
}`;
const DELETE_ALL_RIGHT = `
public static void DeleteAll(Node<int> Head, int Num)
{
    Node<int> Pos = Head;
    while (Pos != null && Pos.HasNext())
    {
        if (Pos.GetNext().GetValue() == Num)
            Pos.SetNext(Pos.GetNext().GetNext());
        else
            Pos = Pos.GetNext();
    }
}`;
const MAX = (init, from) => `
public static int GetMax(Node<int> Head)
{
    int MaxValue = ${init};
    Node<int> Pos = ${from};
    while (Pos != null)
    {
        if (Pos.GetValue() > MaxValue)
            MaxValue = Pos.GetValue();
        Pos = Pos.GetNext();
    }
    return MaxValue;
}`;
const DELETE_FIRST_VOID = `
public static void DeleteFirst(Node<int> Head)
{
    Head = Head.GetNext();
}`;
const BUILD_STUCK = `Node<int> Head = new Node<int>(1);
Node<int> Last = Head;
for (int i = 2; i <= 5; i++)
    Last.SetNext(new Node<int>(i));`;
const LENGTH_STUCK = `
public static int GetLength(Node<int> Head)
{
    if (Head == null)
        return 0;
    return 1 + GetLength(Head);
}`;

export default [
  { in: [1, 1], after: "start", blocks: [
    ADD("d01", XLIST([
      ["ستتعلّم أن", "تبني سلسلة وتمشّطها، وتُدخل فيها خلية وتحذف خلية، وتكتب عليها عملية تراجعية، وتحدّد نجاعة كل عملية."],
      ["راجع قبل أن تبدأ", "كتابة فئة فيها `Get` و `Set`، وشرط التوقّف في العملية التراجعية (الوحدة 1)، ومعنى `O(1)` و `O(n)` (الوحدة 2)."],
    ], { title: "قبل أن تبدأ", variant: "cards" })),
  ] },
  { in: [4, 1], after: "b10", blocks: [
    ADD("d04", XNOTE("انتبه قبل أن تقرأ الكود", "ننقل الكود كما هو مطبوع في الكتاب، وفيه خطأ مطبعي في السطر الأخير. بعد حذف ناجح يجب أن تعيد العملية `true`: اقرأ السطر الأخير `return true;` وانسخه هكذا.")),
  ] },
  { in: [4, 1], after: "b13", blocks: [
    ADD("d01", XTABLE(["السطر", "لماذا؟"], [
      ["while (Pos != null)", "نتوقّف حين نجد القيمة (`break`)، أو حين تنتهي السلسلة."],
      ["Pos.HasNext() && …", "قبل أن نقرأ قيمة الخلية التالية نفحص أنّها موجودة."],
      ["Pos.GetNext().GetValue() == Num", "ننظر إلى الخلية التالية. هكذا يبقى `Pos` على الخلية السابقة، وهي التي سنغيّر مؤشّرها."],
      ["if (Pos == null)", "وصلنا إلى النهاية بلا `break`: القيمة غير موجودة."],
    ], { ltr: [0], caption: "حلقة `DeleteNode` سطرًا سطرًا" })),
    ADD("d02", proved(XTABLE(["الاستدعاء", "ما تعيده", "السلسلة بعده"], [
      ["حذف 17 من `[13,15,17]` (الخلية الأخيرة)", "`true`", "`[13,15]`"],
      ["حذف 99 من `[13,15,17]` (غير موجودة)", "`false`", "`[13,15,17]`"],
      ["حذف 13 من `[13,15,17]` (الخلية الأولى)", "`false`", "`[13,15,17]`"],
      ["حذف 5 من سلسلة فارغة", "`false`", "فارغة"],
    ], { caption: "حالات خاصة لـ `DeleteNode`" }), {
      code: DELETE_NODE, lib: SHOW_NODE,
      run: [17, 99, 13].map((x, i) => `Node H${i} = new Node(13, new Node(15, new Node(17)));\nConsole.Write(DeleteNode(H${i}, ${x}) + " ");\nConsole.WriteLine(Show(H${i}));`).join("\n") + "\nConsole.WriteLine(DeleteNode(null, 5));",
      out: "True [13,15]\nFalse [13,15,17]\nFalse [13,15,17]\nFalse\n", loose: true,
    })),
    ADD("d03", XNOTE("ما نجاعة الحذف؟", "تغيير المؤشّر نفسه `O(1)`. لكن إيجاد الخلية السابقة قد يحتاج إلى المرور على السلسلة كلها، فدرجة نجاعة `DeleteNode` هي `O(n)`.")),
  ] },
  { in: [5, 2], after: "b14", blocks: [
    ADD("d01", TRACE({ title: "`GetPrevious` تبحث عن الخلية السابقة", code: GET_PREVIOUS, run: chain("Head", [2, 4, 6]) + "\nNode<int> Last = Head.GetNext().GetNext();\nConsole.WriteLine(GetPrevious(Head, Last).GetValue());", given: "السلسلة `Head = [2,4,6]`، والمؤشّر `Last` على الخلية 6. الاستدعاء `GetPrevious(Head, Last)`.", description: "الحلقة تقارن مؤشّرات لا قيمًا: هل الخلية التي بعد `Previous` هي الخلية `Pos` نفسها؟" })),
    ADD("d02", XNOTE("الرجوع إلى الوراء يكلّف", "الخلية تعرف التي بعدها فقط. لذلك نصل إلى الخلية السابقة بمرور من الرأس، والنجاعة `O(n)`.")),
  ] },
  { in: [5, 3], after: "b04", blocks: [
    ADD("d01", FIG("بين «قبل» و«بعد»: لحظة يشير فيها سهمان إلى الخلية 4", [
      { kind: "chain", items: [2, 4, 6], pointers: [["Pos", 0]], hi: [1], label: "بعد الأمر الأول: الخلية 2 ما زالت تشير إلى الخلية 4" },
      { kind: "chain", items: [3, 4, 6], pointers: [["NewNode", 0]], hi: [1], label: "وفي اللحظة نفسها تشير الخلية الجديدة 3 إلى الخلية 4 نفسها" },
    ], { description: "الرسمان يصوّران الذاكرة في اللحظة نفسها. الخليتان 4 و6 موجودتان مرة واحدة فقط." })),
    ADD("d02", XNOTE("هل نحتاج إلى `Head` هنا؟", "البارامتر `Head` لا يُستعمل في الكود: يكفي المؤشّر `Pos`. لكن لو طُلب الإدخال **قبل** الخلية لاحتجنا إلى الرأس، لنجد الخلية السابقة أولًا.")),
  ] },
  { in: [6, 1], after: "end", blocks: [
    ADD("d01", XTABLE(["", "حلقة", "عملية تراجعية"], [
      ["عدد الخطوات", "`O(n)`", "`O(n)`: استدعاء واحد لكل خلية، واستدعاء أخير للسلسلة الفارغة"],
      ["ذاكرة إضافية", "`O(1)`: مؤشّر مساعد واحد", "`O(n)`: كل استدعاء ينتظر في الراصّة المخفية حتى يعود الذي بعده"],
    ], { caption: "حساب الطول أو المجموع بطريقتين" })),
    ADD("d02", provedCount(SHORT("السلسلة `Head = [13,15,17,19,21]`، ونستدعي `GetPos(Head, 15)` التراجعية. كم استدعاءً على الأكثر يكون مفتوحًا في اللحظة نفسها؟", "2", "الاستدعاء الأول ينتظر، والثاني يجد 15 ويعيد المؤشّر حالًا. لا نصل إلى الخلايا التي بعدها. لو كانت القيمة غير موجودة لكان العدد 6: خمسة استدعاءات تنتظر، والسادس تلقّى `null`.", { hints: ["عند أي خلية يتوقّف البحث؟", "هل ينتهي الاستدعاء الأول قبل أن يبدأ الثاني؟"] }), { code: GET_POS_REC, run: chain("Head", [13, 15, 17, 19, 21]) + "\nConsole.Write(GetPos(Head, 15).GetValue());" }, "if (Head == null)", 2)),
  ] },
  { lesson: { num: 90, title: "عمليات السلسلة أمام عينيك", pages: [
    {
      num: 91, title: "نسخ مؤشّر أم نسخ سلسلة؟",
      objective: "أن تميّز بين مؤشّرين إلى السلسلة نفسها وسلسلتين مستقلّتين، وأن تكتب عملية تنسخ سلسلة.",
      keywords: ["نسخ", "مرجع", "CopyChain", "نسخة مستقلّة"],
      blocks: [
        XH("أمر واحد لا ينسخ السلسلة", 2),
        XP("مفتاحان للباب نفسه لا يعنيان بيتين. كذلك الأمر `B = A`: يعطي **اسمًا ثانيًا** للخلية نفسها، ولا يبني أي خلية جديدة. كل تغيير عن طريق `B` يظهر عن طريق `A`."),
        TRACE({ title: "`B = A`: مؤشّران إلى الخلية نفسها", code: REFERENCE, description: "بعد السطر `B = A` انظر إلى الرسم: كم سلسلة ترى؟" }),
        XH("نسخ المبنى: خلية جديدة لكل خلية", 2),
        XOL(["نبني خلية جديدة للقيمة الأولى ونحفظها في `First`.", "نمرّ على السلسلة الأصلية بالمؤشّر `Pos`.", "لكل قيمة نبني خلية جديدة، نربطها بعد `Last`، ونتقدّم."], { title: "الفكرة" }),
        TRACE({
          title: "`CopyChain` تبني سلسلة مستقلّة", code: COPY, lib: SHOW, run: COPY_RUN([3, 8, 5]), input: "`[3,8,5]`", given: "السلسلة `Head = [3,8,5]`. بعد النسخ نغيّر القيمة الأولى في النسخة إلى 100.",
          description: "راقب `Last`: دائمًا آخر خلية في النسخة. في النهاية تغيّرت النسخة وبقي الأصل كما هو.",
          cases: [{ label: "خلية واحدة", run: COPY_RUN([6]), given: "سلسلة فيها خلية واحدة `[6]`: لا تعمل الحلقة أبدًا." }, { label: "سلسلة فارغة", run: COPY_RUN([]), given: "`Head = null`: النسخة هي `null`." }],
        }),
        XTABLE(["", "`B = A`", "`B = CopyChain(A)`"], [["خلايا جديدة", "لا شيء", "خلية لكل خلية في الأصل"], ["تغيير `B` يغيّر `A`؟", "نعم", "لا"], ["عدد الخطوات لسلسلة طولها `n`", "`O(1)`", "`O(n)`"]]),
        proved(SHORT("نفّذنا على `A = [4,7]` الأمرين `Node<int> B = CopyChain(A);` ثم `B.SetValue(9);`. ما القيمة التي يعيدها `A.GetValue()` الآن؟", "4", "`B` سلسلة مستقلّة، فتغييرها لا يمسّ `A`.", { hints: ["كم خلية قيمتها 4 كانت في الذاكرة بعد النسخ؟"] }), { code: COPY, run: chain("A", [4, 7]) + "\nNode<int> B = CopyChain(A);\nB.SetValue(9);\nConsole.Write(A.GetValue());", out: "4" }),
      ],
    },
    {
      num: 92, title: "المؤشّر المفقود: ترتيب الأوامر يحسم",
      objective: "أن تربط خلية جديدة بترتيب لا يُضيّع بقية السلسلة.",
      keywords: ["مؤشّر مفقود", "ترتيب الأوامر", "SetNext"],
      blocks: [
        XH("أمسك الجديد قبل أن تترك القديم", 2),
        XP("سلسلة الخلايا مثل متسلّقين يمسك كل واحد بيد الذي بعده. إن ترك أحدهم اليد قبل أن يمسك بها غيره، ضاع كل من بعده. نريد أن نُدخل 7 بعد الخلية الأولى في `[5,8,6]`."),
        TRACE({ title: "ترتيب خاطئ: نفقد `[8,6]`", code: LOST, description: "بعد السطر `Head.SetNext(Added)` لم يبقَ أي مؤشّر إلى الخلية 8. ثم صارت الخلية 7 تشير إلى نفسها." }),
        TRACE({ title: "الترتيب الصحيح: نربط الجديدة أولًا", code: KEPT, description: "الأمران نفسهما، بترتيب معكوس. لا تضيع أي خلية." }),
        XNOTE("ماذا حدث في الترتيب الخاطئ؟", "`Head.GetNext()` بعد الأمر الأول هو الخلية الجديدة نفسها. لذلك أشارت الخلية إلى نفسها، ومن يمرّ على السلسلة الآن يدور بلا نهاية."),
        ORDER("رتّب خطوات إدخال خلية جديدة `Added` بعد الخلية `Pos`:", ["نبني الخلية الجديدة `Added`", "`Added.SetNext(Pos.GetNext())`", "`Pos.SetNext(Added)`"], "الخلية الجديدة تمسك ببقية السلسلة أولًا، ثم نغيّر مؤشّر الخلية السابقة."),
        TF("إذا نفّذنا `Pos.SetNext(Added)` قبل `Added.SetNext(Pos.GetNext())` ولم نحفظ بقية السلسلة في متغيّر، نفقد كل الخلايا التي كانت بعد `Pos`.", true, "كان `Pos` وحده يشير إلى ما بعده. بعد تغييره لا يبقى طريق إلى تلك الخلايا."),
      ],
    },
    {
      num: 93, title: "عكس السلسلة بلا خلايا جديدة",
      objective: "أن تعكس سلسلة بتغيير المؤشّرات فقط، بثلاثة متغيّرات.",
      keywords: ["عكس", "Reverse", "Next", "Done"],
      blocks: [
        XH("ثلاثة متغيّرات", 2),
        XTABLE(["المتغيّر", "إلى ماذا يشير"], [["`Done`", "الجزء الذي انتهينا من عكسه"], ["`Pos`", "الخلية التي نعمل عليها الآن"], ["`Next`", "بقية السلسلة: نحفظها قبل أن نغيّر المؤشّر"]]),
        TRACE({
          title: "`Reverse` خلية بعد خلية", code: REVERSE, lib: SHOW, run: REVERSE_RUN([2, 5, 9]), input: "`[2,5,9]`", given: "السلسلة `Head = [2,5,9]`.",
          description: "في كل دورة ينقلب سهم واحد. فعّل «توقّع الخطوة التالية» وحاول أن ترسم السلسلتين قبل أن تراهما.",
          cases: [{ label: "خلية واحدة", run: REVERSE_RUN([4]), given: "سلسلة فيها خلية واحدة." }, { label: "سلسلة فارغة", run: REVERSE_RUN([]), given: "`Head = null`." }],
        }),
        FIG("قبل وبعد", [{ kind: "chain", items: [2, 5, 9], pointers: [["Head", 0]], label: "قبل" }, { kind: "chain", items: [9, 5, 2], pointers: [["Done", 0], ["Head", 2]], label: "بعد: `Head` ما زال يشير إلى الخلية 2، وهي الآن الأخيرة" }]),
        XNOTE("الأصل يتغيّر", "العملية لا تبني خلايا جديدة، فالسلسلة الأصلية لا تبقى كما كانت. من يستدعيها يكتب `Head = Reverse(Head);`. إن طُلب الحفاظ على الأصل، نعكس نسخة منه. النجاعة `O(n)`: مرور واحد."),
        proved(MC("نفّذنا `Reverse` على السلسلة `[2,5,9]`، لكن حذفنا السطر `Node<int> Next = Pos.GetNext();` وكتبنا في آخر الحلقة `Pos = Pos.GetNext();`. أي سلسلة تعيد العملية؟", ["`[9,5,2]`", "`[2,5,9]`", "*`[2]`", "لا تعيد شيئًا: الحلقة لا تتوقّف"], "في الدورة الأولى `Done` يساوي `null`. بعد `Pos.SetNext(Done)` لا شيء بعد الخلية 2، فيعيد `Pos.GetNext()` القيمة `null` وتتوقّف الحلقة. ضاعت الخليتان 5 و 9."),
          { code: REVERSE.replace("        Node<int> Next = Pos.GetNext();\n", "").replace("Pos = Next;", "Pos = Pos.GetNext();"), lib: SHOW, run: REVERSE_RUN([2, 5, 9]), out: "[2]\n" }),
      ],
    },
    {
      num: 94, title: "دمج سلسلتين مرتّبتين",
      objective: "أن تدمج سلسلتين مرتّبتين في سلسلة مرتّبة واحدة بمرور واحد.",
      keywords: ["دمج", "Merge", "مرتّبة", "خلية مساعدة"],
      blocks: [
        XH("نقارن أول كل سلسلة", 2),
        XP("كومتان من الأوراق المرتّبة أمامك، والأصغر فوق. في كل مرة تأخذ الورقة الأصغر بين الورقتين العلويّتين. حين تنتهي إحدى الكومتين، تضيف ما بقي من الأخرى كما هو."),
        TRACE({
          title: "`Merge` على `[2,6]` و`[3,4,9]`", code: MERGE, lib: SHOW, run: MERGE_RUN([2, 6], [3, 4, 9]), input: "`[2,6]` و`[3,4,9]`", given: "سلسلتان مرتّبتان تصاعديًا: `A = [2,6]` و`B = [3,4,9]`.",
          description: "الخلية المساعدة `Start` قيمتها 0 ولا تدخل في النتيجة. فائدتها أن الخلية الأولى تُربط مثل غيرها.",
          cases: [{ label: "إحداهما فارغة", run: MERGE_RUN([], [1, 5]), given: "`A = null` و`B = [1,5]`." }, { label: "قيم متساوية", run: MERGE_RUN([3, 3], [3]), given: "`A = [3,3]` و`B = [3]`: عند التساوي نأخذ من `A`." }],
        }),
        XNOTE("ما ثمن الدمج؟", "كل خلية تُربط مرة واحدة على الأكثر، فالنجاعة `O(n + m)` لسلسلتين طولهما `n` و`m`. لا تُبنى إلا خلية مساعدة واحدة، لكن السلسلتين الأصليتين لا تبقيان كما كانتا."),
        proved(SHORT("ما ناتج دمج `[1,4,8]` مع `[2,8]`؟ اكتبه هكذا: `[1,2,3]`.", "[1,2,4,8,8]", "القيم المتساوية تبقى كلها.", { hints: ["ابدأ بمقارنة 1 مع 2."] }), { code: MERGE, lib: SHOW, run: chain("A", [1, 4, 8]) + "\n" + chain("B", [2, 8]) + "\nConsole.Write(Show(Merge(A, B)));", out: "[1,2,4,8,8]" }),
      ],
    },
  ] } },
  { lesson: { num: 91, title: "الرأس والخلية المجاورة", pages: [
    {
      num: 91, title: "متى تعيد العملية رأسًا جديدًا؟",
      objective: "أن تعرف متى يتغيّر رأس السلسلة، وأن تُدخل خلية في البداية وتحذف خلية من أي مكان.",
      keywords: ["رأس السلسلة", "AddFirst", "DeleteValue", "إدخال في البداية", "حذف الخلية الأولى"],
      blocks: [
        XH("العملية تتلقّى نسخة من المؤشّر", 2),
        XP("كتبت عنوان بيت على ورقتين. إذا غيّرت العنوان في ورقة، لم تتغيّر الورقة الأخرى. كذلك البارامتر `Head`: هو متغيّر جديد يشير إلى الخلية الأولى نفسها. تغيير **خلية** يراه من استدعى العملية، أمّا تغيير **المتغيّر** نفسه فلا يراه."),
        TRACE({ title: "خطأ: `AddFirst` لا تعيد شيئًا", code: ADD_FIRST_WRONG, lib: SHOW, run: chain("Head", [5, 8]) + "\nAddFirst(Head, 3);\nConsole.WriteLine(Show(Head));", given: "السلسلة `Head = [5,8]`، والاستدعاء `AddFirst(Head, 3)`.", description: "بُنيت الخلية 3، لكن حين انتهت العملية ضاع المؤشّر إليها. السلسلة المطبوعة هي القديمة." }),
        XP("الحل: العملية **تعيد** الرأس الجديد، ومن يستدعيها يحفظه."),
        proved(XCS(ADD_FIRST + "\n\n// الاستدعاء:\n// Head = AddFirst(Head, 3);"), { code: ADD_FIRST, lib: SHOW, run: chain("Head", [5, 8]) + "\nHead = AddFirst(Head, 3);\nConsole.WriteLine(Show(Head));\nNode<int> Empty = null;\nEmpty = AddFirst(Empty, 7);\nConsole.WriteLine(Show(Empty));", out: "[3,5,8]\n[7]\n" }),
        XH("حذف أول ظهور لقيمة، أينما كانت", 2),
        TRACE({
          title: "`DeleteValue` على `[5,8,6]`", code: DELETE_VALUE, lib: SHOW, run: DELETE_VALUE_RUN([5, 8, 6], 8), input: "حذف 8 من الوسط", given: "السلسلة `Head = [5,8,6]`، والاستدعاء `Head = DeleteValue(Head, 8);`.",
          description: "للخلية الأولى حالة خاصة: لا خلية قبلها، فنعيد الخلية الثانية رأسًا جديدًا.",
          cases: [
            { label: "حذف الأولى", run: DELETE_VALUE_RUN([5, 8, 6], 5), given: "حذف 5: يتغيّر الرأس." },
            { label: "حذف الأخيرة", run: DELETE_VALUE_RUN([5, 8, 6], 6), given: "حذف 6: الخلية 8 تصير الأخيرة." },
            { label: "غير موجودة", run: DELETE_VALUE_RUN([5, 8, 6], 9), given: "القيمة 9 غير موجودة: السلسلة لا تتغيّر." },
            { label: "سلسلة فارغة", run: DELETE_VALUE_RUN([], 9), given: "`Head = null`: لا شيء لنحذفه." },
          ],
        }),
        XTABLE(["العملية", "هل قد يتغيّر الرأس؟", "ماذا تعيد؟"], [
          ["تمشيط: عدّ، مجموع، بحث", "لا", "النتيجة المطلوبة"],
          ["إدخال بعد خلية معيّنة", "لا", "لا شيء (`void`)"],
          ["إدخال في البداية، أو في سلسلة مرتّبة", "نعم", "`Node<int>`: الرأس"],
          ["حذف قيمة قد تكون في الخلية الأولى", "نعم", "`Node<int>`: الرأس"],
          ["عكس السلسلة", "نعم", "`Node<int>`: الرأس"],
        ], { caption: "القاعدة: إذا كان الرأس قد يتغيّر، فالعملية تعيده" }),
        XNOTE("النجاعة", "`AddFirst` نجاعتها `O(1)`: خلية جديدة واحدة، بلا تمشيط. `DeleteValue` نجاعتها `O(n)` في أسوأ حالة: القيمة في الخلية الأخيرة أو غير موجودة."),
        proved(MC("السلسلة `Head = [5,8]`. نفّذنا `DeleteValue(Head, 5);` ولم نحفظ ما أعادته. أي سلسلة نجد إذا مشّطنا من `Head`؟", ["`[8]`", "*`[5,8]`", "`[5]`", "خطأ في التشغيل"], "العملية أعادت مؤشّرًا إلى الخلية 8، ولم يحفظه أحد. المتغيّر `Head` ما زال يشير إلى الخلية 5، وهي ما زالت تشير إلى 8.", { hints: ["ما الذي تغيّره `DeleteValue` حين تكون القيمة في الخلية الأولى: خلية، أم القيمة المعادة فقط؟"] }), { code: DELETE_VALUE, lib: SHOW, run: chain("Head", [5, 8]) + "\nDeleteValue(Head, 5);\nConsole.Write(Show(Head));", out: "[5,8]" }),
        CLASSIFY("هل يجب أن تعيد العملية الرأس؟", ["نعم", "لا"], [["تحذف كل الخلايا التي قيمتها سالبة", 0], ["تضرب كل القيم في 2", 1], ["تُدخل 0 قبل الخلية الأولى", 0], ["تُدخل 0 بعد كل خلية", 1]], "اسأل: هل يمكن أن تصير خلية أخرى هي الأولى؟ في الحذف قد تكون الخلية الأولى نفسها سالبة."),
      ],
    },
    {
      num: 92, title: "مقارنة كل خلية بالتي بعدها",
      objective: "أن تكتب حلقة تنظر إلى خليتين متجاورتين، وأن تختار شرط الحلقة الصحيح.",
      keywords: ["IsSorted", "سلسلة مرتّبة", "خليتان متجاورتان", "HasNext", "شرط الحلقة"],
      blocks: [
        XH("هل السلسلة مرتّبة تصاعديًا؟", 2),
        XP("صفّ طلاب مرتّب بحسب الطول. لتتأكّد، انظر إلى كل طالب وإلى الذي يقف بعده فقط. إذا وجدت طالبًا أطول من الذي بعده، فالصفّ غير مرتّب ولا حاجة إلى أن تكمل."),
        TRACE({
          title: "`IsSorted` على `[2,5,5,9]`", code: IS_SORTED, run: IS_SORTED_RUN([2, 5, 5, 9]), input: "`[2,5,5,9]`", given: "السلسلة `Head = [2,5,5,9]`. قيمتان متساويتان لا تفسدان الترتيب.",
          description: "راقب أين تتوقّف الحلقة: `Pos` على الخلية الأخيرة، لأنه لا توجد بعدها خلية نقارن بها.",
          cases: [{ label: "غير مرتّبة", run: IS_SORTED_RUN([2, 7, 4, 9]), given: "السلسلة `[2,7,4,9]`: الجواب معروف قبل النهاية." }, { label: "خلية واحدة", run: IS_SORTED_RUN([6]), given: "السلسلة `[6]`: مرتّبة دائمًا." }, { label: "سلسلة فارغة", run: IS_SORTED_RUN([]), given: "`Head = null`: لا يوجد زوج يخالف الترتيب، فالجواب `true`." }],
        }),
        XH("أي شرط أكتب للحلقة؟", 2),
        XTABLE(["الشرط", "متى تنتهي الحلقة؟", "متى أستعمله؟"], [
          ["Pos != null", "`Pos` يساوي `null`", "عندما أقرأ خلية واحدة في كل دورة"],
          ["Pos != null && Pos.HasNext()", "`Pos` على الخلية الأخيرة (أو السلسلة فارغة)", "عندما أقرأ الخلية التي بعد `Pos` أيضًا"],
        ], { ltr: [0], caption: "شرطان للتمشيط" }),
        XNOTE("ترتيب الشرطين مهمّ", "في `A && B` تفحص لغة `C#` الشرط `A` أولًا. إذا كان خاطئًا لا تفحص `B`. لذلك نكتب `Pos != null` أولًا: في سلسلة فارغة لا نصل إلى `Pos.HasNext()`."),
        XNOTE("النجاعة", "في أسوأ حالة السلسلة مرتّبة، فنقارن `n - 1` زوجًا: `O(n)`. في أفضل حالة نجد المخالفة في الزوج الأول ونتوقّف: `O(1)`."),
        provedCount(SHORT("كم مرة تُنفَّذ المقارنة داخل الحلقة للسلسلة `[2,5,4,9,1]`؟", "2", "نقارن 2 مع 5، ثم 5 مع 4. الزوج الثاني يخالف الترتيب، فتنتهي العملية فورًا.", { hints: ["متى يُنفَّذ `return false`؟"] }), { code: IS_SORTED, run: IS_SORTED_RUN([2, 5, 4, 9, 1]) }, "if (Pos.GetValue() > Pos.GetNext().GetValue())", 2),
        MC("نريد أن نفحص أنّ السلسلة مرتّبة تصاعديًا بلا قيم متساوية. ماذا نغيّر في `IsSorted`؟", ["نكتب `return true` بدل `return false`", "*نكتب `>=` بدل `>`", "نكتب `<` بدل `>`", "نغيّر شرط الحلقة إلى `Pos != null`"], "القيمتان المتساويتان يجب أن توقفا الفحص أيضًا، فالمخالفة هي أن تكون القيمة أكبر من التالية أو تساويها. الإشارة `<` تفحص ترتيبًا تنازليًا، وشرط الحلقة `Pos != null` يسبّب خطأ في التشغيل عند الخلية الأخيرة."),
      ],
    },
  ] } },
  { lesson: { num: 94, title: "ملخص الوحدة وأخطاء شائعة", pages: [
    {
      num: 91, title: "ملخص الوحدة",
      objective: "أن تراجع الوحدة في صفحة واحدة قبل الأسئلة.",
      keywords: ["ملخص", "نجاعة", "عمليات السلسلة"],
      blocks: [
        XLIST([
          ["الخلية", "كائن فيه قيمة ومؤشّر إلى الخلية التالية."],
          ["السلسلة", "خلايا مرتبطة. نعرفها بالمؤشّر إلى خليتها الأولى: الرأس."],
          ["السلسلة الفارغة", "الرأس يساوي `null`."],
          ["التمشيط", "مؤشّر مساعد يبدأ من الرأس ويتقدّم خلية خلية."],
        ], { title: "تعريفات", variant: "cards" }),
        XTABLE(["العملية", "ما تفعله", "النجاعة"], [
          ["إدخال في البداية", "خلية جديدة تشير إلى الرأس القديم", "`O(1)`"],
          ["إدخال بعد خلية معطاة", "نربط الجديدة بما بعدها، ثم نربط الخلية بها", "`O(1)`"],
          ["إدخال في النهاية (نعرف الرأس فقط)", "نصل إلى الخلية الأخيرة ثم نربط", "`O(n)`"],
          ["حذف الخلية التي بعد خلية معطاة", "مؤشّر واحد يتخطّى الخلية", "`O(1)`"],
          ["حذف قيمة", "نبحث عن الخلية السابقة ثم نتخطّى", "`O(n)`"],
          ["بحث، عدّ، مجموع، أكبر قيمة", "تمشيط واحد", "`O(n)`"],
          ["نسخ، عكس", "تمشيط واحد، وعمل ثابت لكل خلية", "`O(n)`"],
          ["دمج سلسلتين مرتّبتين", "كل خلية تُربط مرة واحدة على الأكثر", "`O(n + m)`"],
          ["بحث في سلسلة ثانية لكل خلية من الأولى", "تمشيط داخل تمشيط", "`O(n · m)`"],
        ], { caption: "العمليات ونجاعتها (`n` و `m`: طول السلسلة)" }),
        XLIST([
          ["هل أستعمل `HasNext` في شرط الحلقة؟", "نعم، إذا كنت أقرأ في الدورة قيمة الخلية التالية أيضًا. لا، إذا كنت أقرأ خلية واحدة فقط."],
          ["هل تعيد العملية الرأس؟", "نعم، إذا كان يمكن أن تصير خلية أخرى هي الأولى."],
          ["هل أبني خلايا جديدة؟", "نعم، إذا طُلب أن تبقى السلسلة الأصلية كما هي، والنتيجة سلسلة أخرى."],
        ], { title: "كيف أعرف؟" }),
        XTIP("قبل أن تسلّم الحل", "جرّبه على أربع سلاسل: فارغة، وخلية واحدة، والحالة المطلوبة في الخلية الأولى، والحالة المطلوبة في الخلية الأخيرة."),
      ],
    },
    {
      num: 92, title: "أخطاء شائعة",
      objective: "أن تعرف أربعة أخطاء متكرّرة، وماذا يحدث بسببها، وكيف تصحّحها.",
      keywords: ["أخطاء شائعة", "null", "خطأ في التشغيل"],
      blocks: [
        XH("1. نقرأ الخلية التالية ولا نفحص أنّها موجودة", 3),
        proved(XCS(SORTED_WRONG), { code: SORTED_WRONG, run: chain("Head", [2, 5]) + "\nConsole.WriteLine(IsSorted(Head));", out: "", allowError: true }),
        XP("على `[2,5]` يصل `Pos` إلى الخلية الأخيرة 5. هناك `Pos.GetNext()` يساوي `null`، والاستدعاء `GetValue()` عليه خطأ في التشغيل: `NullReferenceException`. التصحيح في شرط الحلقة:"),
        proved(XCS("while (Pos != null && Pos.HasNext())"), { code: IS_SORTED, run: chain("Head", [2, 5]) + "\nConsole.WriteLine(IsSorted(Head));", out: "True\n" }),
        XH("2. نقرأ القيمة قبل أن نفحص `null`", 3),
        proved(XCS("while (Pos.GetValue() != Num && Pos != null)\n    Pos = Pos.GetNext();"), { code: EXISTS("Pos.GetValue() != Num && Pos != null"), run: chain("Head", [4, 7]) + "\nConsole.WriteLine(Exists(Head, 7));\nConsole.WriteLine(Exists(Head, 9));", out: "True\n", allowError: true }),
        XP("البحث عن 7 في `[4,7]` ينجح، فيبدو الكود صحيحًا. لكن البحث عن 9 يوصل `Pos` إلى `null`، ثم تُقرأ `Pos.GetValue()` أولًا: خطأ في التشغيل. التصحيح: نفحص `null` أولًا."),
        proved(XCS("while (Pos != null && Pos.GetValue() != Num)\n    Pos = Pos.GetNext();"), { code: EXISTS("Pos != null && Pos.GetValue() != Num"), run: chain("Head", [4, 7]) + "\nConsole.WriteLine(Exists(Head, 7));\nConsole.WriteLine(Exists(Head, 9));", out: "True\nFalse\n" }),
        XH("3. نتقدّم مباشرة بعد الحذف", 3),
        proved(XCS(DELETE_ALL_WRONG), { code: DELETE_ALL_WRONG, lib: SHOW, run: chain("Head", [1, 4, 4, 2]) + "\nDeleteAll(Head, 4);\nConsole.Write(Show(Head));", out: "[1,4,2]" }),
        XP("نحذف 4 من `[1,4,4,2]` فنحصل على `[1,4,2]`: بقيت 4 واحدة. بعد الحذف صارت بعد `Pos` خلية **جديدة لم نفحصها**، والتقدّم قفز إليها. التصحيح: نتقدّم فقط إذا لم نحذف."),
        proved(XCS("if (Pos.GetNext().GetValue() == Num)\n    Pos.SetNext(Pos.GetNext().GetNext());\nelse\n    Pos = Pos.GetNext();"), { code: DELETE_ALL_RIGHT, lib: SHOW, run: chain("Head", [1, 4, 4, 2]) + "\nDeleteAll(Head, 4);\nConsole.Write(Show(Head));", out: "[1,2]" }),
        XH("4. أكبر قيمة تبدأ من الصفر", 3),
        proved(XCS("int MaxValue = 0;\nNode<int> Pos = Head;"), { code: MAX("0", "Head"), run: chain("Head", [-5, -2, -9]) + "\nConsole.Write(GetMax(Head));", out: "0" }),
        XP("للسلسلة `[-5,-2,-9]` تعيد العملية 0، وهو عدد غير موجود فيها. التصحيح: نبدأ من قيمة الخلية الأولى، ونفترض أنّ السلسلة غير فارغة."),
        proved(XCS("int MaxValue = Head.GetValue();\nNode<int> Pos = Head.GetNext();"), { code: MAX("Head.GetValue()", "Head.GetNext()"), run: chain("Head", [-5, -2, -9]) + "\nConsole.Write(GetMax(Head));", out: "-2" }),
      ],
    },
    {
      num: 93, title: "أين الخطأ؟", layout: "practice",
      objective: "أن تجد الخطأ في كود قصير وتقول ماذا يحدث عند تشغيله.",
      keywords: ["أين الخطأ", "تدريب"],
      blocks: [
        XCS(BUILD_STUCK),
        proved(MC("أراد طالب بناء السلسلة `[1,2,3,4,5]`، فكتب الكود أعلاه. أي سلسلة بنى فعلًا؟", ["`[1,2,3,4,5]`", "`[1,2]`", "*`[1,5]`", "`[5,4,3,2,1]`"], "نسي أن يقدّم `Last`. فبقي على الخلية 1، وكل دورة تربط بها خلية جديدة مكان السابقة. بقيت الأخيرة فقط: 5. السطر الناقص: `Last = Last.GetNext();`.", { hints: ["إلى أي خلية يشير `Last` في كل دورة؟", "ارسم الأسهم بعد `i = 2` ثم بعد `i = 3`."] }), { code: inMain(BUILD_STUCK + "\nConsole.Write(Show(Head));"), lib: SHOW, out: "[1,5]" }),
        XCS(DELETE_FIRST_VOID),
        proved(MC("السلسلة `Head = [6,3,8]`. استدعينا `DeleteFirst(Head);` ثم مشّطنا السلسلة وطبعناها. ماذا طُبع؟", ["`[3,8]`", "*`[6,3,8]`", "لا شيء: السلسلة صارت فارغة", "`[8]`"], "العملية غيّرت المتغيّر الذي بداخلها فقط. لا خلية تغيّرت، و `Head` عند من استدعاها ما زال على 6. التصحيح: العملية تعيد `Head.GetNext()`، ونكتب `Head = DeleteFirst(Head);`."), { code: DELETE_FIRST_VOID, lib: SHOW, run: chain("Head", [6, 3, 8]) + "\nDeleteFirst(Head);\nConsole.Write(Show(Head));", out: "[6,3,8]" }),
        XCS(chain("A", [1, 2]) + "\n" + chain("B", [1, 2]) + "\nConsole.Write(A == B);"),
        proved(MC("السلسلتان `A` و `B` فيهما القيم نفسها. ماذا يطبع المقطع أعلاه، ولماذا؟", ["*`False`: المقارنة بين مؤشّرين إلى خليتين مختلفتين", "`True`: القيم متساوية", "خطأ في الترجمة: لا يجوز استعمال `==` هنا", "`True`: لأن الطولين متساويان"], "الأمر `A == B` يسأل: هل المؤشّران على الخلية نفسها؟ لمقارنة المحتوى نمشّط السلسلتين معًا ونقارن قيمة بقيمة.", { hints: ["كم خلية أُنشئت في المقطع؟"] }), { code: inMain(chain("A", [1, 2]) + "\n" + chain("B", [1, 2]) + "\nConsole.Write(A == B);"), out: "False" }),
        XCS(LENGTH_STUCK),
        MC("أين الخطأ في العملية أعلاه؟", ["شرط التوقّف يجب أن يعيد 1", "ينقصها متغيّر `Pos`", "*السلسلة لا تقصر من استدعاء إلى آخر", "لا خطأ: تعيد طول السلسلة"], "الاستدعاء هو على `Head` نفسه، ويجب أن نكتب `GetLength(Head.GetNext())`. بالكود الحالي تتراكم الاستدعاءات حتى تمتلئ الراصّة المخفية، فيتوقّف البرنامج بخطأ. أمّا شرط التوقّف فصحيح: طول السلسلة الفارغة 0، والتراجعية لا تحتاج إلى `Pos`."),
      ],
    },
  ] } },
];
