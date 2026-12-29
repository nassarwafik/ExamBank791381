// إثراء الوحدة 3 — عمليات السلسلة خطوة بخطوة (ليس من الكتاب). تستعمل الفئة `Node<T>` كما في الكتاب.
import { XP, XH, XNOTE, XTABLE, XOL, TRACE, FIG, MC, TF, SHORT, ORDER, proved, chainOf } from "../dsl.mjs";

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

export default [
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
        XP("صفّان من الأوراق المرتّبة أمامك. في كل مرة تأخذ الورقة الأصغر بين الورقتين العلويّتين. حين ينتهي أحد الصفّين، تضيف ما بقي من الآخر كما هو."),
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
];
