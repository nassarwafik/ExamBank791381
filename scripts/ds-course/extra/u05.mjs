// إثراء الوحدة 5 — أربع طرق للمرور على الدور (ليس من الكتاب).
import { XP, XH, XNOTE, XTABLE, TRACE, MC, CLASSIFY, SHORT, proved, queueOf } from "../dsl.mjs";

const LOSE = `
public static int SumAndEmpty(Queue<int> q)
{
    int sum = 0;
    while (!q.IsEmpty())
        sum += q.Remove();
    return sum;
}`;
const RESTORE = `
public static int SumAndRestore(Queue<int> q)
{
    Queue<int> Temp = new Queue<int>();
    int sum = 0;
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        sum += x;
        Temp.Insert(x);
    }
    while (!Temp.IsEmpty())
        q.Insert(Temp.Remove());
    return sum;
}`;
const ROTATE = `
public static int SumByRotation(Queue<int> q, int size)
{
    int sum = 0;
    for (int i = 0; i < size; i++)
    {
        int x = q.Remove();
        sum += x;
        q.Insert(x);
    }
    return sum;
}`;
const COPY = `
public static Queue<int> Copy(Queue<int> q)
{
    Queue<int> Temp = new Queue<int>();
    Queue<int> Result = new Queue<int>();
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        Temp.Insert(x);
        Result.Insert(x);
    }
    while (!Temp.IsEmpty())
        q.Insert(Temp.Remove());
    return Result;
}`;
const run = (call, v, name = "q") => queueOf(name, "int", v) + "\nConsole.WriteLine(" + call + ");\nConsole.WriteLine(" + name + ");";

export default [
  { lesson: { num: 90, title: "المرور على الدور بأربع طرق", pages: [
    {
      num: 91, title: "من يفقد القيم ومن يحافظ عليها؟",
      objective: "أن تختار طريقة المرور المناسبة بحسب ما يُطلب: هل يجب أن يبقى الدور كما كان؟",
      keywords: ["مرور", "الحفاظ على الدور", "دور مساعد", "إرجاع القيم", "تدوير"],
      blocks: [
        XH("السؤال نفسه، أربع طرق", 2),
        XP("الدور لا يسمح لنا أن ننظر إلى القيم التي خلف الرأس. لنرى القيمة الثانية علينا أن نُخرج الأولى. لذلك كل مرور على الدور يُخرج القيم، والسؤال المهمّ: **ماذا نفعل بما أخرجناه؟**"),
        XH("الطريقة 1: مرور يُفرغ الدور", 3),
        TRACE({ title: "`SumAndEmpty`: القيم تضيع", code: LOSE, run: run("SumAndEmpty(q)", [4, 7, 2]), input: "`[4,7,2]`", given: "الدور `q = [4,7,2]`، والرأس هو 4.", description: "المجموع صحيح، لكن الدور فارغ في النهاية.", cases: [{ label: "دور فارغ", run: run("SumAndEmpty(q)", []), given: "الدور `q` فارغ: المجموع 0." }] }),
        XH("الطريقتان 2 و3: دور مساعد، ثم إرجاع القيم", 3),
        TRACE({ title: "`SumAndRestore`: نحفظ القيم ثم نعيدها", code: RESTORE, run: run("SumAndRestore(q)", [4, 7, 2]), input: "`[4,7,2]`", given: "الدور `q = [4,7,2]`، والرأس هو 4.", description: "الحلقة الأولى تنقل القيم إلى `Temp`، والثانية تعيدها. الترتيب محفوظ لأن الدور يُخرج القيم بترتيب دخولها.", cases: [{ label: "قيمة واحدة", run: run("SumAndRestore(q)", [5]), given: "الدور `q = [5]`." }] }),
        XH("الطريقة 4: التدوير، حين نعرف الطول", 3),
        TRACE({ title: "`SumByRotation`: كل قيمة تخرج وتعود إلى النهاية", code: ROTATE, run: run("SumByRotation(q, 3)", [4, 7, 2]), given: "الدور `q = [4,7,2]` وطوله 3.", description: "بعد عدد دورات يساوي الطول تمامًا يعود الرأس إلى مكانه. لا حاجة إلى دور مساعد." }),
        XTABLE(["الطريقة", "هل يبقى الدور كما كان؟", "ذاكرة إضافية", "متى تناسب؟"], [
          ["مرور يُفرغ الدور", "لا", "لا شيء", "عندما لا نحتاج الدور بعد ذلك"],
          ["دور مساعد", "لا، حتى نعيد القيم", "`n` قيم", "عندما نبني دورًا جديدًا (تصفية، تقسيم)"],
          ["دور مساعد ثم إرجاع القيم", "نعم", "`n` قيم", "عندما لا نعرف الطول"],
          ["التدوير", "نعم", "لا شيء", "عندما نعرف الطول `n`"],
        ]),
        XNOTE("النجاعة", "الطرق الأربع كلها `O(n)`: كل قيمة تدخل وتخرج عددًا ثابتًا من المرات. الفرق في الذاكرة وفي حال الدور عند النهاية، لا في درجة النجاعة."),
        CLASSIFY("كيف يبدو الدور الأصلي بعد انتهاء العملية؟", ["كما كان", "فارغ"], [["مرور يُخرج القيم ويجمعها فقط", 1], ["نقل إلى `Temp` ثم إرجاع", 0], ["تدوير بعدد دورات يساوي الطول", 0], ["نقل القيم إلى `Temp` بلا إرجاع", 1]], "ما لم نُدخل القيم من جديد إلى الدور الأصلي، يبقى فارغًا."),
        proved(SHORT("الدور `q = [1,2,3,4]` والرأس هو 1. نفّذنا التدوير `SumByRotation(q, 2)` بدل 4. ما محتوى الدور الآن؟ اكتبه من الرأس هكذا: `[1,2,3,4]`.", "[3,4,1,2]", "خرجت 1 ثم 2 وعادتا إلى النهاية. عدد دورات أقلّ من الطول يترك الدور مُزاحًا.", { hints: ["نفّذ دورة واحدة وارسم الدور بعدها."] }), { code: ROTATE, run: queueOf("q", "int", [1, 2, 3, 4]) + "\nint s = SumByRotation(q, 2);\nConsole.Write(q);", out: "[3,4,1,2]" }),
      ],
    },
    {
      num: 92, title: "نسخ الدور: مؤشّر ثانٍ أم دور ثانٍ؟",
      objective: "أن تبني نسخة مستقلّة من دور وتحافظ على الأصل.",
      keywords: ["نسخ الدور", "مرجع", "Copy"],
      blocks: [
        XH("`Q2 = Q1` لا ينسخ الدور", 2),
        XP("الأمر `Q2 = Q1` يجعل الاسمين يشيران إلى الدور نفسه: إخراج قيمة عن طريق `Q2` يُخرجها من `Q1` أيضًا. لنسخة مستقلّة نحتاج دورين: واحد للنتيجة، وواحد مساعد نعيد منه القيم إلى الأصل."),
        TRACE({ title: "`Copy` تحافظ على الأصل", code: COPY, run: queueOf("q", "int", [6, 1]) + "\nQueue<int> c = Copy(q);\nc.Insert(9);\nConsole.WriteLine(q);\nConsole.WriteLine(c);", input: "`[6,1]`", given: "الدور `q = [6,1]`. بعد النسخ نُدخل 9 إلى النسخة فقط.", description: "كل قيمة تدخل دورين: `Temp` لنعيدها إلى الأصل، و`Result` للنسخة.", cases: [{ label: "دور فارغ", run: queueOf("q", "int", []) + "\nQueue<int> c = Copy(q);\nConsole.WriteLine(c.IsEmpty());", given: "الدور `q` فارغ: النسخة دور فارغ جديد." }] }),
        MC("نفّذنا `Queue<int> Q2 = Q1;` ثم `Q2.Remove();`. ماذا حدث للدور الذي يشير إليه `Q1`؟", ["لم يتغيّر", "*خرجت منه القيمة التي في الرأس", "صار فارغًا دائمًا", "صار `null`"], "الاسمان يشيران إلى الدور نفسه، فلا يوجد إلا دور واحد."),
      ],
    },
  ] } },
];
