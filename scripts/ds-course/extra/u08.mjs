// إثراء الوحدة 8 — المباني معًا: ماذا يبقى بعد العملية، والشجرة مع مبنى مساعد، وملخص المادة وأخطاؤها الشائعة (ليس من الكتاب).
import { ADD, XP, XH, XNOTE, XTABLE, XLIST, XCS, TRACE, FIG, MC, SHORT, CLASSIFY, proved, stackOf, chainOf, treeOf } from "../dsl.mjs";

const inMain = body => "public static void Main()\n{\n" + body.split("\n").map(l => (l ? "    " + l : l)).join("\n") + "\n}";
const EXISTS = `
public static bool Exists(Node<int> chain, int x)
{
    Node<int> pos = chain;
    while (pos != null)
    {
        if (pos.GetValue() == x)
            return true;
        pos = pos.GetNext();
    }
    return false;
}`;
const COUNT_COMMON = `
public static int CountCommon(Stack<int> s, Node<int> chain)
{
    Stack<int> temp = new Stack<int>();
    int count = 0;
    while (!s.IsEmpty())
    {
        int x = s.Pop();
        if (Exists(chain, x))
            count++;
        temp.Push(x);
    }
    while (!temp.IsEmpty())
        s.Push(temp.Pop());
    return count;
}`;
const COMMON_RUN = (s, c) => stackOf("s", "int", s) + "\n" + chainOf("chain", "int", c) + "\nConsole.WriteLine(CountCommon(s, chain));\nConsole.WriteLine(s);";
const THERE_AND_BACK = `
public static void ThereAndBack(Stack<int> s, Queue<int> q)
{
    while (!s.IsEmpty())
        q.Insert(s.Pop());
    while (!q.IsEmpty())
        s.Push(q.Remove());
}`;
const ADD_LEAVES = `
public static void AddLeaves(BinNode<int> bt, Queue<int> q)
{
    if (bt == null)
        return;
    if (!bt.HasLeft() && !bt.HasRight())
        q.Insert(bt.GetValue());
    AddLeaves(bt.GetLeft(), q);
    AddLeaves(bt.GetRight(), q);
}`;
const LEAVES_TREE = [8, [3, 1, null], 9];
const LEAVES_RUN = t => treeOf("bt", t) + "\nQueue<int> q = new Queue<int>();\nAddLeaves(bt, q);\nConsole.WriteLine(q);";

// ── common mistakes ──────────────────────────────────────────────────────────────────────────────────────────────────
const COUNT = search => `
public static int CountCommon(Stack<int> s, Node<int> chain)
{
    int count = 0;
    while (!s.IsEmpty())
    {
        int x = s.Pop();
${search}
    }
    return count;
}`;
const SEARCH_MOVES = "        while (chain != null && chain.GetValue() != x)\n            chain = chain.GetNext();\n        if (chain != null)\n            count++;";
const SEARCH_POS = "        Node<int> pos = chain;\n        while (pos != null && pos.GetValue() != x)\n            pos = pos.GetNext();\n        if (pos != null)\n            count++;";
const searchRun = stackOf("s", "int", [6, 2]) + "\n" + chainOf("chain", "int", [2, 4, 6]) + "\nConsole.Write(CountCommon(s, chain));";
const inLoop = lines => "int x = s.Pop();\n" + lines.replace(/^ {8}/gm, "");
const LEVELS = body => `
public static void PrintLevels(BinNode<int> bt)
{
    Queue<BinNode<int>> q = new Queue<BinNode<int>>();
    q.Insert(bt);
    while (!q.IsEmpty())
    {
        BinNode<int> cell = q.Remove();
        Console.Write(cell.GetValue() + " ");
${body}
    }
}`;
const LEVELS_WRONG = "        q.Insert(cell.GetLeft());\n        q.Insert(cell.GetRight());";
const LEVELS_RIGHT = "        if (cell.HasLeft())\n            q.Insert(cell.GetLeft());\n        if (cell.HasRight())\n            q.Insert(cell.GetRight());";
const levelsRun = treeOf("bt", [8, 3, 9]) + "\nPrintLevels(bt);";
const ALIAS = stackOf("s", "int", [9, 4]) + "\nStack<int> t = s;\nt.Pop();\nConsole.Write(s.Top());";
const UNTIL_ZERO = `
public static int SumUntilZero(Stack<int> s)
{
    int sum = 0;
    while (s.Top() != 0 && !s.IsEmpty())
        sum += s.Pop();
    return sum;
}`;

export default [
  { in: [1, 1], after: "start", blocks: [
    ADD("d01", XLIST([
      ["في هذه الوحدة", "تختار المبنى المناسب، وتتتبّع عملية تعمل على مبنيين، وتكتب عملية كهذه، وتقول: ماذا بقي في كل مبنى، وما النجاعة."],
      ["راجع قبل أن تبدأ", "تمشيط سلسلة (الوحدة 3)، وإرجاع قيم الراصّة والدور (الوحدتان 4 و5)، والتراجعية على شجرة (الوحدة 6)."],
    ], { title: "قبل أن تبدأ", variant: "cards" })),
  ] },
  { in: [2, 1], after: "b03", blocks: [ADD("d01", FIG("المعطى", [{ kind: "chain", items: [13, 15, 17], pointers: [["chain", 0]] }]))] },
  { in: [2, 1], after: "b11", blocks: [ADD("d02", FIG("المبنيان قبل الاستدعاء", [
    { kind: "stack", items: [5, 2, 7, 4], label: "الراصّة `s`: الرأس 5" }, { kind: "queue", items: [1, 3], label: "الدور `q`: الرأس 1" },
  ], { description: "ارسم في دفترك جدولًا من ثلاثة أعمدة: القيمة التي خرجت، زوجية أم فردية، الدور بعد الخطوة." }))] },
  { lesson: { num: 90, title: "المباني معًا", pages: [
    {
      num: 91, title: "ماذا يبقى في المبنى بعد العملية؟",
      objective: "أن تعرف أي مبنى تُفرغه القراءة، وأن تعيده كما كان.",
      keywords: ["الحفاظ على المبنى", "مبنى مساعد", "CountCommon", "نجاعة"],
      blocks: [
        XH("القراءة لا تكلّف الشيء نفسه", 2),
        XP("تقرأ كتابًا فتبقى صفحاته في مكانها. لكن في رزمة صحون ترى الصحن العلوي فقط: لترى الذي تحته يجب أن ترفعه. السلسلة والشجرة مثل الكتاب، والراصّة والدور مثل الرزمة."),
        XTABLE(["المبنى", "هل تغيّره القراءة؟", "كيف نحافظ عليه؟"], [
          ["سلسلة", "لا، نتحرّك بمؤشّر مساعد", "لا نستعمل `SetNext` ولا `SetValue`"],
          ["شجرة", "لا، نتحرّك بالمؤشّرات", "لا نستعمل عمليات `Set`"],
          ["راصّة", "نعم، نُخرج القيم", "راصّة مساعدة ثم إرجاع: القلب مرتين يعيد الترتيب"],
          ["دور", "نعم، نُخرج القيم", "دور مساعد ثم إرجاع: الترتيب لا ينقلب"],
        ]),
        TRACE({
          title: "`CountCommon`: كم قيمة من الراصّة موجودة في السلسلة؟", code: COUNT_COMMON, lib: EXISTS, quiet: ["Exists"], run: COMMON_RUN([4, 9, 2], [2, 4, 6]), input: "ثلاث قيم",
          given: "الراصّة `s = [4,9,2]` والسلسلة `[2,4,6]`. العملية `Exists` تبحث عن قيمة في السلسلة.",
          description: "قارن المبنيين في النهاية: السلسلة لم تتغيّر أصلًا، والراصّة فرغت ثم عادت كما كانت.",
          cases: [{ label: "راصّة فارغة", run: COMMON_RUN([], [2, 4]), given: "`s` فارغة: الجواب 0." }, { label: "سلسلة فارغة", run: COMMON_RUN([5], []), given: "`chain = null`: الجواب 0، والراصّة تبقى `[5]`." }],
        }),
        XNOTE("النجاعة", "لكل قيمة من `n` قيم في الراصّة نبحث في سلسلة طولها `m`: `O(n · m)`. إرجاع القيم `O(n)`، وهو لا يغيّر الدرجة."),
        proved(MC("نقلنا قيم الراصّة إلى دور ثم أعدناها إلى الراصّة، فصارت مقلوبة. ماذا نفعل كي تعود كما كانت، بالدور نفسه فقط؟", ["ندوّر الدور قبل الإرجاع بعدد قيمه", "نُخرج رأس الراصّة ثم نعيده", "*نكرّر الذهاب والإياب مرة ثانية", "لا يمكن ذلك بلا راصّة مساعدة"], "كل ذهاب وإياب يقلب الراصّة، وقلب مرتين يعيد الترتيب. تدوير الدور بعدد قيمه يعيد الدور نفسه، فلا يغيّر شيئًا. وإخراج الرأس وإعادته لا يحرّك بقية القيم.", { hints: ["جرّب على راصّة فيها قيمتان فقط."] }), { code: THERE_AND_BACK, run: stackOf("s", "int", [4, 9, 2]) + "\nQueue<int> q = new Queue<int>();\nThereAndBack(s, q);\nConsole.WriteLine(s);\nThereAndBack(s, q);\nConsole.WriteLine(s);", out: "[2,9,4]\n[4,9,2]\n", loose: true }),
        CLASSIFY("العملية يجب أن تحافظ على المبنى. هل تحتاج إلى إرجاع قيم؟", ["نعم", "لا"], [["أكبر قيمة في راصّة", 0], ["أكبر قيمة في سلسلة", 1], ["عدد القيم في دور", 0], ["مجموع القيم في شجرة", 1]], "في الراصّة والدور لا نصل إلى كل القيم إلا إذا أخرجناها. في السلسلة والشجرة نصل إليها بالمؤشّرات."),
      ],
    },
    {
      num: 92, title: "شجرة مع مبنى مساعد",
      objective: "أن تنقل معلومات من شجرة إلى دور، وأن تحدّد ترتيبها فيه.",
      keywords: ["AddLeaves", "أوراق", "تمشيط الشجرة", "دور"],
      blocks: [
        XH("أوراق الشجرة في دور", 2),
        XP("العملية تتلقّى الدور من الخارج، وكل استدعاء تراجعي يُدخل إلى **الدور نفسه**. الترتيب في الدور هو ترتيب الزيارة: ما نزوره أولًا يدخل أولًا."),
        FIG("الشجرة المعطاة", [{ kind: "tree", tree: LEAVES_TREE, pointers: [["bt", ""]], hi: ["LL", "R"], label: "الأوراق ملوّنة: 1 و9" }]),
        TRACE({
          title: "`AddLeaves` من اليسار إلى اليمين", code: ADD_LEAVES, run: LEAVES_RUN(LEAVES_TREE), input: "الشجرة التي في الرسم", given: "الشجرة `bt` التي في الرسم، ودور فارغ `q`.",
          description: "انتبه إلى الخلية 3: لها ابن أيسر فقط، فهي ليست ورقة.",
          cases: [{ label: "خلية واحدة", run: LEAVES_RUN(5), given: "شجرة فيها خلية واحدة: الجذر نفسه ورقة." }, { label: "شجرة فارغة", run: LEAVES_RUN(null), given: "`bt = null`: الدور يبقى فارغًا." }],
        }),
        XTABLE(["ماذا أريد من الشجرة؟", "كيف أمشي؟", "المبنى المساعد"], [
          ["مجموع، عدد، ارتفاع", "تراجعية", "لا شيء: الراصّة المخفية تكفي"],
          ["القيم مستوى بعد مستوى", "حلقة", "دور من الخلايا"],
          ["قيم مرتّبة من شجرة بحث ثنائية", "تمشيط داخلي", "سلسلة أو دور للنتيجة"],
        ]),
        XNOTE("النجاعة", "نزور كل خلية مرة واحدة، و `Insert` نجاعتها `O(1)`. لذلك `AddLeaves` نجاعتها `O(n)`، حيث `n` عدد خلايا الشجرة، لا عدد الأوراق."),
        proved(SHORT("شجرة جذرها 6. ابنه الأيسر 2 ورقة. ابنه الأيمن 7، وله ابنان: 4 و5. كيف يبدو الدور بعد `AddLeaves` على دور فارغ؟ اكتبه من الرأس هكذا: `[1,2,3]`.", "[2,4,5]", "الأوراق من اليسار إلى اليمين: 2 ثم 4 ثم 5. الخليتان 6 و7 ليستا ورقتين.", { hints: ["ارسم الشجرة، وضع دائرة حول كل خلية بلا أبناء."] }), { code: ADD_LEAVES, run: treeOf("bt", [6, 2, [7, 4, 5]]) + "\nQueue<int> q = new Queue<int>();\nAddLeaves(bt, q);\nConsole.Write(q);", out: "[2,4,5]" }),
      ],
    },
  ] } },
  { lesson: { num: 94, title: "ملخص الوحدة وأخطاء شائعة", pages: [
    {
      num: 91, title: "ملخص الوحدة",
      objective: "أن تراجع نجاعة العمليات في كل المباني، وأن تعرف إلى أي وحدة ترجع.",
      keywords: ["ملخص", "نجاعة", "مراجعة"],
      blocks: [
        XTABLE(["العملية", "ما تفعله", "النجاعة"], [
          ["إدخال أو إخراج في راصّة أو دور", "تعمل عند طرف واحد فقط", "`O(1)`"],
          ["إدخال بعد خلية معطاة في سلسلة", "تغيير مؤشّرين", "`O(1)`"],
          ["بحث في سلسلة", "تمشيط من الرأس", "`O(n)`"],
          ["مرور كامل على راصّة أو دور مع إرجاع القيم", "كل قيمة تخرج وتعود", "`O(n)`"],
          ["تمشيط شجرة", "زيارة كل خلية مرة واحدة", "`O(n)`"],
          ["بحث في شجرة بحث ثنائية ارتفاعها `h`", "نزول في مسار واحد", "`O(h)`"],
          ["بحث في سلسلة لكل قيمة من مبنى آخر", "تمشيط داخل حلقة", "`O(n · m)`"],
        ], { caption: "نجاعة العمليات في كل المباني" }),
        XNOTE("متى يكون البحث في الشجرة سريعًا؟", "`O(h)` هي نحو `O(log n)` حين تكون الشجرة ممتلئة أو كاملة. وهي `O(n)` حين تكون الشجرة على شكل سلسلة."),
        XLIST([
          ["ما ترتيب الخروج المطلوب؟", "الأحدث أولًا: راصّة. الأقدم أولًا: دور."],
          ["هل طُلب الحفاظ على المبنى؟", "في الراصّة والدور أكتب حلقة إرجاع قبل أن أعيد الجواب."],
          ["ما النجاعة؟", "أعدّ كم مرة تُزار كل قيمة. حلقة بعد حلقة تُجمعان، وحلقة داخل حلقة تُضربان."],
        ], { title: "كيف أعرف؟" }),
        XTABLE(["إذا صعب عليك", "ارجع إلى"], [
          ["معرفة ما يُطبع عند العودة من التراجعية", "الوحدة 1: التراجعية أمام عينيك"],
          ["تحديد درجة النجاعة", "الوحدة 2: قوالب سريعة"],
          ["ربط الخلايا وتغيير الرأس", "الوحدة 3: عمليات السلسلة أمام عينيك"],
          ["إرجاع القيم إلى الراصّة أو الدور", "الوحدتان 4 و5"],
          ["شرط التوقّف والأوراق في شجرة", "الوحدة 6"],
          ["اختيار اليمين أو اليسار عند البحث", "الوحدة 7"],
        ], { caption: "أين أراجع؟" }),
      ],
    },
    {
      num: 92, title: "أخطاء شائعة",
      objective: "أن تعرف خطأين يتكرّران حين يعمل مبنيان معًا، وأن تجد الخطأ في كود قصير.",
      keywords: ["أخطاء شائعة", "مؤشّر مساعد", "بحث داخل حلقة", "null"],
      blocks: [
        XP("خطآن تعرفهما من قبل: `Pop` مرتين في دورة واحدة (الوحدة 4)، وإرجاع قيم الدور من راصّة (الوحدة 5). وهذان خطآن يظهران حين يعمل مبنيان معًا."),
        XH("1. نتابع البحث من المكان الذي وقفنا فيه", 3),
        proved(XCS("// داخل الحلقة: لكل قيمة في الراصّة نبحث في السلسلة\n" + inLoop(SEARCH_MOVES)), { code: COUNT(SEARCH_MOVES), run: searchRun, out: "1" }),
        XP("نعدّ كم قيمة من الراصّة `[6,2]` موجودة في السلسلة `[2,4,6]`. الجواب الصحيح 2، لكننا نحصل على 1. البحث عن 6 أوصل `chain` إلى الخلية الأخيرة، فبدأ البحث عن 2 من هناك. التصحيح: كل بحث يبدأ من الرأس، بمؤشّر مساعد جديد."),
        proved(XCS(inLoop(SEARCH_POS)), { code: COUNT(SEARCH_POS), run: searchRun, out: "2" }),
        XH("2. نُدخل ابنًا غير موجود إلى الدور", 3),
        proved(XCS(LEVELS_WRONG.replace(/^ {8}/gm, "")), { code: LEVELS(LEVELS_WRONG), run: levelsRun, out: "8 3 9 ", allowError: true }),
        XP("في التمشيط بحسب المستوى، الورقة تُدخل `null` مرتين. البرنامج يطبع `8 3 9` ثم يتوقّف بخطأ في التشغيل، حين يُخرج `null` ويطلب قيمته. التصحيح: نفحص قبل الإدخال."),
        proved(XCS(LEVELS_RIGHT.replace(/^ {8}/gm, "")), { code: LEVELS(LEVELS_RIGHT), run: levelsRun, out: "8 3 9 " }),
        XH("أين الخطأ؟", 2),
        XCS(ALIAS),
        proved(MC("أراد طالب أن يغيّر نسخة من الراصّة `s` دون أن يمسّ الأصل. ماذا يطبع المقطع أعلاه؟", ["9، لأن `t` نسخة مستقلّة", "*4، لأن `t` و `s` اسمان للراصّة نفسها", "خطأ في التشغيل، لأن `t` فارغة", "13"], "الأمر `Stack<int> t = s;` لا ينشئ راصّة جديدة. إخراج 9 عن طريق `t` أخرجها من `s`، فصار الرأس 4.", { hints: ["كم مرة كُتب `new` في المقطع؟"] }), { code: inMain(ALIAS), out: "4" }),
        XCS(UNTIL_ZERO),
        proved(MC("العملية أعلاه تجمع القيم حتى نصل إلى 0. متى تفشل؟", ["حين يكون الرأس 0 منذ البداية", "*حين لا يوجد 0 في الراصّة", "حين توجد قيمة سالبة", "لا تفشل أبدًا، لأن فيها فحص `IsEmpty`"], "الفحص موجود لكنه الثاني. حين تفرغ الراصّة تُستدعى `Top` أولًا: خطأ في التشغيل. نكتب `!s.IsEmpty() && s.Top() != 0`. إذا كان الرأس 0 تعيد العملية 0، وهذا صحيح.", { hints: ["أي شرط يُفحص أولًا في كل دورة؟"] }), { code: UNTIL_ZERO, run: stackOf("a", "int", [0, 5]) + "\nConsole.Write(SumUntilZero(a) + \" \");\n" + stackOf("b", "int", [2, -1, 0]) + "\nConsole.Write(SumUntilZero(b) + \" \");\n" + stackOf("c", "int", [2, 3]) + "\nConsole.Write(SumUntilZero(c));", out: "0 1 ", allowError: true, loose: true }),
      ],
    },
  ] } },
];
