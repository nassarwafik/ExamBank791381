// إثراء الوحدة 6 — التمشيط على أشكال مختلفة من الأشجار (ليس من الكتاب).
import { XP, XH, XTABLE, XNOTE, TRACE, FIG, MC, SHORT, proved, treeOf } from "../dsl.mjs";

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
  { label: "شجرة غير متوازنة", run: treeOf("bt", LEFT) + "\n" + call, given: "شجرة كل خلاياها إلى اليسار: 5 ثم 3 ثم 1." },
  { label: "خلية واحدة", run: treeOf("bt", 8) + "\n" + call, given: "شجرة فيها الجذر 8 فقط (وهو ورقة)." },
  { label: "شجرة فارغة", run: treeOf("bt", null) + "\n" + call, given: "الشجرة الفارغة: `bt = null`." },
];

export default [
  { page: {
    num: 90, title: "التمشيط على كل أشكال الأشجار",
    objective: "أن تتابع المسار من الجذر إلى الخلية الحالية، وأن تتأكّد من عمل العملية على شجرة فارغة وعلى شجرة مائلة.",
    keywords: ["PostOrder", "شجرة فارغة", "شجرة غير متوازنة", "مسار", "Height"],
    blocks: [
      XH("أين نحن في الشجرة الآن؟", 2),
      XP("في كل لحظة تعمل خلية واحدة، والخلايا التي فوقها تنتظر. في الرسم: الحلقة المتقطّعة حول الخلية تعني أنها على **المسار من الجذر إلى الخلية الحالية**، وعلامة ✓ تعني أننا وصلنا إليها."),
      TRACE({ title: "`PostOrder`: الأب يُطبع بعد ابنيه", code: POST, run: treeOf("bt", FULL) + "\nPostOrder(bt);", input: "3 خلايا", given: "الشجرة: الجذر 5، ابنه الأيسر 3 وابنه الأيمن 7.", description: "الجذر أول خلية نصل إليها وآخر خلية نطبعها.", cases: shapes("PostOrder(bt);") }),
      TRACE({ title: "`PreOrder` على الأشجار نفسها", code: PRE, run: treeOf("bt", FULL) + "\nPreOrder(bt);", input: "3 خلايا", given: "الشجرة: الجذر 5، ابنه الأيسر 3 وابنه الأيمن 7.", description: "قارن: المسار نفسه، وموضع أمر الطباعة وحده تغيّر.", cases: shapes("PreOrder(bt);") }),
      XH("الارتفاع على الأشكال نفسها", 2),
      XP("ارتفاع الشجرة هو أكبر مستوى فيها، والجذر في المستوى 0. لذلك ارتفاع شجرة فيها خلية واحدة 0، ونعيد للشجرة الفارغة `-1` كي ينجح الحساب `1 + (-1) = 0` عند الورقة."),
      TRACE({ title: "`Height`: القيم تصعد من الأوراق", code: HEIGHT, run: treeOf("bt", FULL) + "\nConsole.WriteLine(Height(bt));", input: "3 خلايا", given: "الشجرة: الجذر 5، ابنه الأيسر 3 وابنه الأيمن 7.", description: "في شجرة الاستدعاءات تظهر القيمة التي أعادها كل استدعاء.", cases: shapes("Console.WriteLine(Height(bt));") }),
      FIG("الأشكال الثلاثة", [{ kind: "tree", tree: FULL, label: "متوازنة: الارتفاع 1" }, { kind: "tree", tree: LEFT, label: "مائلة إلى اليسار: الارتفاع 2" }, { kind: "tree", tree: 8, label: "خلية واحدة: الارتفاع 0" }]),
      XTABLE(["العملية على الشجرة", "ما تعيده للشجرة الفارغة", "لماذا؟"], [["عدد الخلايا، مجموع القيم", "`0`", "لا تضيف شيئًا إلى الجمع"], ["الارتفاع", "`-1`", "كي يكون ارتفاع الورقة 0"], ["هل القيمة موجودة؟", "`false`", "لم نجدها هنا"], ["هل كل القيم موجبة؟", "`true`", "لا توجد قيمة تخالف الشرط"], ["طباعة", "لا تفعل شيئًا", "لا قيمة نطبعها"]]),
      XNOTE("النجاعة", "كل عملية هنا تصل إلى كل خلية مرة واحدة: `O(n)` لشجرة فيها `n` خلايا، مهما كان شكلها. الشكل يؤثّر في عمق الاستدعاءات: في شجرة مائلة ينتظر `n` استدعاءات في اللحظة نفسها."),
      proved(SHORT("ما ارتفاع شجرة فيها 4 خلايا، لكل خلية ابن أيسر فقط (ما عدا الأخيرة)؟", "3", "المستويات 0 و1 و2 و3، والارتفاع هو أكبر مستوى.", { hints: ["في أي مستوى تقع الخلية الأخيرة؟"] }), { code: HEIGHT, run: treeOf("bt", [4, [3, [2, 1, null], null], null]) + "\nConsole.Write(Height(bt));", out: "3" }),
      MC("غيّرنا في `Height` القيمة المُعادة للشجرة الفارغة من `-1` إلى `0`. ماذا تعيد العملية لشجرة فيها خلية واحدة؟", ["0", "*1", "2", "`-1`"], "`1 + Math.Max(0, 0) = 1`. هكذا نعدّ المستويات بدل أن نحسب الارتفاع كما يعرّفه المنهاج."),
    ],
  }, in: 4 },
];
