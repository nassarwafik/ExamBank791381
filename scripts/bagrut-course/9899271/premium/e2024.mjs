// DS4 — the layer of «بجروت صيف 2024» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, XTABLE, FIG, EXERCISE, queueOf, chainOf } from "../../../ds-course/dsl.mjs";

/** Shows a chain of ints as «1 → 3 → null» (hidden helper of a trace). */
const SHOW = `
static string Show(Node<int> lst)
{
    string s = "";
    while (lst != null)
    {
        s += lst.GetValue() + " → ";
        lst = lst.GetNext();
    }
    return s + "null";
}`;
const show = what => `\nConsole.WriteLine(Show(${what}));`;

const PATIENT = `
public class Patient
{
    private int id;
    private int priority;
    public Patient(int id, int priority) { this.id = id; this.priority = priority; }
    public int GetId() { return id; }
    public int GetPriority() { return priority; }
    public void SetPriority(int priority) { this.priority = priority; }
    public override string ToString() { return id + "(" + priority + ")"; }
}`;
const patients = list => "PriorQueue pq = new PriorQueue();\n" + list.map(([id, pri]) => `pq.PriorityInsert(new Patient(${id}, ${pri}));`).join("\n");
const ER = [[1, 7], [2, 6], [3, 4]];

const CHAIN = [1, 3, 5, 3, 1, 9, 4];

const STATION = `
public class BusStation
{
    private int num;
    private int[] arr = new int[10];
    private int amount;
    public BusStation(int num, int[] lines)
    {
        this.num = num;
        for (int i = 0; i < lines.Length; i++)
            arr[i] = lines[i];
        amount = lines.Length;
    }
    public int[] GetArr() { return arr; }
    public int GetAmount() { return amount; }
    public bool IsStopping(int n)
    {
        for (int i = 0; i < amount; i++)
        {
            if (arr[i] == n)
                return true;
        }
        return false;
    }
    public override string ToString() { return "محطّة " + num; }
}`;
/** An array of stations from the lines of each one. */
const city = lines => `BusStation[] city = { ${lines.map((l, i) => `new BusStation(${i + 1}, new int[] { ${l.join(", ")} })`).join(", ")} };`;
const PRINT = `
Node<int> p = result;
while (p != null)
{
    Console.Write(p.GetValue() + " ");
    p = p.GetNext();
}
Console.WriteLine(result == null);`;
const all = lines => city(lines) + "\nNode<int> result = Program.AllStations(city);" + PRINT;

const OPP = [-9, -1, 1, 22, 10, -2, 9, -10, 4];

const jobs = n => "Printer pr = new Printer();\n" + Array.from({ length: n }, (_, i) => `pr.Add(new PrintJob(${i + 1}));`).join("\n");
const once = lists => `Shop[] shops = { ${lists.map(l => `new Shop(new int[] { ${l.join(", ")} })`).join(", ")} };\nNode<int> result = OnlyOnce(shops);
for (int v = 1; v <= 9; v++)   // نطبع من الأصغر إلى الأكبر، لأنّ ترتيب السلسلة حرّ
{
    for (Node<int> p = result; p != null; p = p.GetNext())
    {
        if (p.GetValue() == v)
            Console.Write(v + " ");
    }
}
Console.WriteLine(result == null);`;

const EXAM_Q = [5, 11, 6, 9, 3, 6, 3];
const isMagic = (v, m) => queueOf("q", "int", v) + `\nConsole.WriteLine(IsMagic(q, ${m}));\nConsole.WriteLine(q);`;

export default {
  1: {
    topic: "الدور: نظرة إلى القيمة السابقة والقيمة التالية",
    skills: ["مرور على دور مع الحفاظ عليه", "عدّ الأماكن", "حفظ قيم متجاورة", "استعمال عملية داخل عملية"],
    level: "متوسط",
    read: ["m05-l02-p01", "m05-l90-p91"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم الدور، واكتب فوق كل قيمة مكانها. ضع إصبعك على مكان `m`، واسأل: أي ثلاث قيم أحتاج؟"),
      FIG("الدور الذي في السؤال: القيمة 5 في الرأس", [{ kind: "queue", label: "`q`", items: EXAM_Q }]),
    ],
    hints: [
      "كم قيمة تحتاج كي تحكم على مكان واحد؟ وأين تقع هذه القيم بالنسبة إلى `m`؟",
      "الدور يُظهر الرأس فقط. أخرج القيم واحدة واحدة وعُدّ الأماكن، وفي الطريق احفظ القيم الثلاث.",
      "أين تذهب كل قيمة خرجت، وكيف ترجع إلى مكانها؟ وبعد أن تنتهي من العدّ: ماذا تعرف عن طول الدور، وفي أي سؤال يفيدك ذلك؟",
    ],
    steps: [
      "نُخرج القيم من `q` واحدة واحدة، ونعدّ المكان في `pos`، وندخل كل قيمة إلى الدور المساعد `temp`.",
      "عندما نمرّ بالأماكن `m - 1` و `m` و `m + 1` نحفظ قيمها في ثلاثة متغيّرات.",
      "نعيد كل القيم من `temp` إلى `q`. الترتيب لا يتغيّر، لأن الدور يُخرج القيم بترتيب دخولها.",
      "إذا كان `m` أول مكان أو آخر مكان نُعيد `false`. وإلا نقارن القيمة بمجموع جارتيها.",
      "في البند **ب** نحسب طول الدور بعملية مساعدة `Size`، وهي تحافظ على الدور.",
      "نفحص الأماكن `n` ثم `2n` ثم `3n` بواسطة `IsMagic` حتى نهاية الدور، ونتوقّف عند أول مكان لا يحقّق الشرط.",
    ],
    efficiency: "نسمّي طول الدور `L`. تمرّ `IsMagic` على الدور مرتين: `O(L)`. أما `NMagic` فتستدعيها لكل مضاعف للعدد `n`، أي نحو `L / n` مرات. أسوأ حالة هي `n = 2` عندما تنجح كل الفحوص، وعندها `O(L²)`. مع `n = 1` يفشل الفحص الأول، فتتوقّف العملية بعد `O(L)`.",
    trace: { run: isMagic([5, 11, 6], 2), given: "الدور `q = [5,11,6]` و `m = 2`.", max: 150 },
    after: [{ kind: "queue", label: "`q` بعد `IsMagic`: كما كان", items: EXAM_Q }],
    tests: [
      { given: "دور السؤال، `m = 2`", run: isMagic(EXAM_Q, 2), out: "True\n[5,11,6,9,3,6,3]" },
      { given: "المكان الأول: `m = 1`", run: isMagic(EXAM_Q, 1), out: "False\n[5,11,6,9,3,6,3]" },
      { given: "المكان الأخير: `m = 7`", run: isMagic(EXAM_Q, 7), out: "False\n[5,11,6,9,3,6,3]" },
      { given: "دور بقيمة واحدة: `[4]`، `m = 1`", run: isMagic([4], 1), out: "False\n[4]" },
      { given: "`NMagic` مع `n = 1`: المكان الأول ليس سحريًّا", run: queueOf("q", "int", EXAM_Q) + "\nConsole.WriteLine(NMagic(q, 1));", out: "False" },
    ],
    mistakes: [
      "إيقاف المرور بعد المكان `m + 1`، ثم إعادة القيم المُخرجة: تدخل في نهاية الدور، فيتغيّر ترتيبه.",
      "نسيان حالة المكان الأخير: لا قيمة بعده، فيبقى `after` صفرًا وتكون المقارنة خاطئة.",
      "استعمال `q` بعد مرور يُفرغه، بلا إعادة القيم.",
    ],
    alternative: {
      why: "نفحص كل الأماكن في مرور واحد: نحفظ دائمًا آخر قيمتين خرجتا، ومع كل قيمة جديدة نحكم على القيمة التي قبلها. بهذه الطريقة يصير البند ب `O(L)`، لكن الدور لا يبقى كما كان. البند ب يسمح بذلك.",
      code: `
        public static bool NMagicOnePass(Queue<int> q, int n)
        {
            int before = 0, cur = 0, pos = 0;
            while (!q.IsEmpty())
            {
                int next = q.Remove();
                if (pos > 0 && pos % n == 0 && (pos == 1 || cur != before + next))
                    return false;
                before = cur;
                cur = next;
                pos++;
            }
            return pos % n != 0;
        }`,
      run: queueOf("q", "int", EXAM_Q) + "\nConsole.WriteLine(NMagicOnePass(q, 2));\n" + queueOf("r", "int", EXAM_Q) + "\nConsole.WriteLine(NMagicOnePass(r, 7));", out: "True\nFalse",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "قمم في الدور",
      ask: "«قمّة» هي قيمة أكبر من القيمة التي قبلها ومن القيمة التي بعدها. القيمة الأولى والقيمة الأخيرة ليستا قمّتين. اكتب عملية تُعيد عدد القمم في دور أعداد. يجب أن يبقى الدور كما كان.",
      signature: "public static int CountPeaks(Queue<int> q)",
      input: "دور أعداد صحيحة `q`، وقد يكون فارغًا.", output: "عدد القمم في `q`.", keep: true,
      before: [{ kind: "queue", label: "المثال: قمّتان، 7 و 9", items: [2, 7, 4, 9, 1] }], figure: "المثال",
      hints: ["هل تعرف أن القيمة قمّة لحظة خروجها، أم تحتاج القيمة التي بعدها؟", "احفظ آخر قيمتين خرجتا. عندما تخرج قيمة ثالثة احكم على الوسطى."],
      steps: ["نُخرج القيم إلى دور مساعد، ونحفظ `before` و `cur`: آخر قيمتين.", "من القيمة الثالثة فصاعدًا: إذا كانت `cur` أكبر من `before` ومن القيمة الجديدة، نزيد العدّاد.", "نعيد القيم إلى `q`."],
      code: `
        public static int CountPeaks(Queue<int> q)
        {
            Queue<int> temp = new Queue<int>();
            int before = 0, cur = 0, pos = 0, count = 0;
            while (!q.IsEmpty())
            {
                int next = q.Remove();
                temp.Insert(next);
                pos++;
                if (pos >= 3 && cur > before && cur > next)
                    count++;
                before = cur;
                cur = next;
            }
            while (!temp.IsEmpty())
                q.Insert(temp.Remove());
            return count;
        }`,
      prove: { run: queueOf("q", "int", [2, 7, 4, 9, 1]) + "\nConsole.WriteLine(CountPeaks(q));\nConsole.WriteLine(q);", out: "2\n[2,7,4,9,1]" },
      efficiency: "`O(n)`: كل قيمة تخرج وتدخل مرتين.",
      tests: [
        { given: "دور فارغ", run: "Queue<int> q = new Queue<int>();\nConsole.WriteLine(CountPeaks(q));", out: "0" },
        { given: "قيمتان: `[5,1]`", run: queueOf("q", "int", [5, 1]) + "\nConsole.WriteLine(CountPeaks(q));", out: "0" },
        { given: "قيم متساوية: `[3,3,3]`", run: queueOf("q", "int", [3, 3, 3]) + "\nConsole.WriteLine(CountPeaks(q));", out: "0" },
      ],
      mistakes: ["عدّ القيمة الأولى قمّة لأن ما قبلها صفر في المتغيّر: لذلك نشترط `pos >= 3`."],
    }),
  },
  2: {
    topic: "دور من كائنات مرتّب حسب الأولويّة: إدخال وتحديث",
    skills: ["كتابة عملية داخل فئة لها صفة من نمط دور", "إدخال في المكان المناسب", "الحفاظ على ترتيب المتساوين", "إخراج عنصر حسب رقمه"],
    level: "متوسط",
    read: ["m05-l05-p01", "m05-l06-p04"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم دورًا صغيرًا من ثلاثة مرضى، واكتب رقم المريض وبجانبه أولويّته. جرّب بيدك: أين يقف مريض جديد أولويّته 5؟ وأين يقف مريض جديد أولويّته 7؟"),
      FIG("دور صغير: رقم المريض، وبين القوسين أولويّته", [{ kind: "queue", label: "`q`", items: ["1(7)", "2(6)", "3(4)"] }]),
    ],
    hints: [
      "كل مريض في الدور يقف إمّا قبل `p` وإمّا بعده. ما السؤال الذي تسأله عن أولويّته لتعرف؟",
      "انقل المرضى إلى دور جديد بالترتيب، وراقب لحظة الانتقال من المجموعة الأولى إلى المجموعة الثانية. ماذا يحدث إذا لم تأتِ هذه اللحظة أبدًا؟",
      "تحتاج متغيّرًا بوليانيًّا يذكر هل دخل `p`. وفي البند ب اسأل نفسك: ما العمل الذي كتبتَه في البند أ ولا داعي لكتابته من جديد؟",
    ],
    steps: [
      "**أ.** ننقل المرضى من `q` إلى دور مساعد بالترتيب نفسه.",
      "قبل أن ننقل أول مريض أولويّته أقلّ من أولويّة `p` نُدخل `p`. المتغيّر `done` يمنع إدخاله مرة ثانية.",
      "إذا انتهى المرور ولم يدخل `p` نُدخله في النهاية. ثم يصير الدور المساعد هو `q`.",
      "**ب.** نمرّ على الدور، ونحفظ المريض صاحب الرقم `id` في `found`، وننقل الآخرين بترتيبهم.",
      "نغيّر أولويّة `found`، ثم نستدعي `PriorityInsert`. هي تضعه بعد كل من أولويّته أعلى أو مساوية.",
      "نعتمد على ما كُتب في السؤال: المريض `id` موجود في الدور، لذلك `found` ليس `null`.",
    ],
    efficiency: "نسمّي عدد المرضى `n`. في `PriorityInsert` كل مريض يخرج مرة ويدخل مرة: `O(n)`. في `Update` مرور واحد لإخراج المريض، ثم استدعاء واحد للعملية `PriorityInsert`: `O(n) + O(n) = O(n)`.",
    trace: {
      code: `
        public class PriorQueue
        {
            private Queue<Patient> q = new Queue<Patient>();

            public void PriorityInsert(Patient p)
            {
                Queue<Patient> temp = new Queue<Patient>();
                bool done = false;
                while (!q.IsEmpty())
                {
                    Patient x = q.Remove();
                    if (!done && x.GetPriority() < p.GetPriority())
                    {
                        temp.Insert(p);
                        done = true;
                    }
                    temp.Insert(x);
                }
                if (!done)
                    temp.Insert(p);
                q = temp;
            }

            public void Update(int id, int pri)
            {
                Queue<Patient> temp = new Queue<Patient>();
                Patient found = null;
                while (!q.IsEmpty())
                {
                    Patient x = q.Remove();
                    if (x.GetId() == id)
                        found = x;
                    else
                        temp.Insert(x);
                }
                q = temp;
                found.SetPriority(pri);
                PriorityInsert(found);
            }

            public override string ToString() { return q.ToString(); }
        }`,
      lib: PATIENT, run: patients([[1, 4], [2, 7], [3, 7]]) + "\npq.Update(1, 7);\nConsole.WriteLine(pq);",
      given: "نبدأ بدور فارغ. ندمج 1 (أولويّة 4)، ثم 2 (أولويّة 7)، ثم 3 (أولويّة 7)، ثم نستدعي `Update(1, 7)`.", max: 150,
    },
    after: [{ kind: "queue", label: "`q` قبل `Update(3, 7)`", items: ["1(7)", "2(6)", "3(4)"] }, { kind: "queue", label: "`q` بعد `Update(3, 7)`: المريض 3 يقف بعد المريض 1", items: ["1(7)", "3(7)", "2(6)"] }],
    tests: [
      { given: "دور فارغ، ندمج مريضًا واحدًا", run: patients([[1, 5]]) + "\nConsole.WriteLine(pq);", out: "[1(5)]" },
      { given: "`p` أولويّته الأعلى: يقف في الرأس", run: patients([...ER, [4, 10]]) + "\nConsole.WriteLine(pq);", out: "[4(10),1(7),2(6),3(4)]" },
      { given: "`p` أولويّته 6 مثل المريض 2: يقف بعده", run: patients([...ER, [4, 6]]) + "\nConsole.WriteLine(pq);", out: "[1(7),2(6),4(6),3(4)]" },
      { given: "`Update` بالأولويّة نفسها: المريض 1 ينتقل إلى ما بعد المتساوين معه", run: patients([[1, 7], [2, 7], [3, 4]]) + "\npq.Update(1, 7);\nConsole.WriteLine(pq);", out: "[2(7),1(7),3(4)]" },
      { given: "`Update` لمريض وحيد في الدور", run: patients([[1, 7]]) + "\npq.Update(1, 2);\nConsole.WriteLine(pq);", out: "[1(2)]" },
    ],
    mistakes: [
      "كتابة `<=` بدل `<` في المقارنة: يدخل `p` قبل مرضى بنفس الأولويّة وصلوا قبله.",
      "نسيان `done`: يدخل `p` مرة قبل كل مريض أولويّته أقلّ، فيظهر عدّة مرات.",
      "نسيان الإدخال بعد الحلقة: إذا لم يوجد مريض أولويّته أقلّ، يضيع `p`.",
      "تغيير الأولويّة في `Update` بلا نقل المريض: يبقى في مكانه القديم، فلا يكون الدور مرتّبًا.",
    ],
    alternative: {
      why: "نعمل في البند أ بلا متغيّر بولياني، بثلاث مراحل: ننقل كل من أولويّته أعلى أو مساوية، ثم نُدخل `p`، ثم ننقل الباقين. هنا كتبناها كعملية تتلقّى الدور وتُعيد الدور الجديد.",
      code: `
        public static Queue<Patient> InsertInOrder(Queue<Patient> q, Patient p)
        {
            Queue<Patient> temp = new Queue<Patient>();
            while (!q.IsEmpty() && q.Head().GetPriority() >= p.GetPriority())
                temp.Insert(q.Remove());
            temp.Insert(p);
            while (!q.IsEmpty())
                temp.Insert(q.Remove());
            return temp;
        }`,
      lib: PATIENT,
      run: "Queue<Patient> q = new Queue<Patient>();\n" + [[1, 7], [2, 6], [3, 4], [4, 6], [5, 1]].map(([i, k]) => `q = InsertInOrder(q, new Patient(${i}, ${k}));`).join("\n") + "\nConsole.WriteLine(q);", out: "[1(7),2(6),4(6),3(4),5(1)]",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "تأجيل ملف في طابعة",
      ask: "الفئة `PrintJob` تمثّل ملفًا ينتظر الطباعة، والفئة `Printer` تحفظ الملفات في دور `q`. اكتب في الفئة `Printer` العملية `Delay`. العملية تنقل الملف صاحب الرقم `id` إلى الخلف `k` أماكن، والملفات الأخرى تبقى بترتيبها. إذا كان بعده أقلّ من `k` ملفات، ينتقل إلى نهاية الدور. إذا لم يكن الملف في الدور، لا يتغيّر شيء.",
      signature: "public void Delay(int id, int k)",
      input: "رقم ملف `id`، وعدد `k` أكبر من 0.", output: "لا تُعيد العملية قيمة. الدور `q` يتغيّر.", keep: false, keepNote: "ترتيب الملفات الأخرى لا يتغيّر.",
      before: [{ kind: "queue", label: "قبل `Delay(2, 2)`", items: [1, 2, 3, 4, 5] }],
      after: [{ kind: "queue", label: "بعد `Delay(2, 2)`", items: [1, 3, 4, 2, 5] }],
      hints: ["عندما تُخرج الملف المطلوب، هل تعرف أين تضعه، أم يجب أن تنتظر؟", "احفظ الملف في متغيّر، وعُدّ كم ملفًّا نقلتَ منذ ذلك الوقت.", "هناك حالتان لإدخال الملف: عندما يصل العدّاد إلى `k`، أو عندما ينتهي الدور قبل ذلك."],
      steps: ["ننقل الملفات من `q` إلى دور مساعد `temp`.", "عندما نجد الملف نحفظه في `found` ولا ننقله.", "بعد ذلك نعدّ في `passed` كل ملف ننقله. عندما يصل `passed` إلى `k` نُدخل `found`.", "إذا انتهى المرور و `passed` أصغر من `k`، نُدخل `found` في النهاية.", "الدور المساعد يصير `q`."],
      code: `
        public class PrintJob
        {
            private int id;
            public PrintJob(int id) { this.id = id; }
            public int GetId() { return id; }
            public override string ToString() { return "" + id; }
        }

        public class Printer
        {
            private Queue<PrintJob> q = new Queue<PrintJob>();

            public void Add(PrintJob job) { q.Insert(job); }

            public void Delay(int id, int k)
            {
                Queue<PrintJob> temp = new Queue<PrintJob>();
                PrintJob found = null;
                int passed = 0;
                while (!q.IsEmpty())
                {
                    PrintJob x = q.Remove();
                    if (x.GetId() == id)
                        found = x;
                    else
                    {
                        temp.Insert(x);
                        if (found != null)
                        {
                            passed++;
                            if (passed == k)
                                temp.Insert(found);
                        }
                    }
                }
                if (found != null && passed < k)
                    temp.Insert(found);
                q = temp;
            }

            public override string ToString() { return q.ToString(); }
        }`,
      prove: { run: jobs(5) + "\npr.Delay(2, 2);\nConsole.WriteLine(pr);", out: "[1,3,4,2,5]" },
      efficiency: "`O(n)`، و `n` هو عدد الملفات: مرور واحد، وكل ملف يخرج مرة ويدخل مرة.",
      tests: [
        { given: "`Delay(4, 3)` وبعد الملف 4 ملف واحد فقط", run: jobs(5) + "\npr.Delay(4, 3);\nConsole.WriteLine(pr);", out: "[1,2,3,5,4]" },
        { given: "الملف هو الأخير: `Delay(5, 1)`", run: jobs(5) + "\npr.Delay(5, 1);\nConsole.WriteLine(pr);", out: "[1,2,3,4,5]" },
        { given: "الملف غير موجود: `Delay(9, 2)`", run: jobs(3) + "\npr.Delay(9, 2);\nConsole.WriteLine(pr);", out: "[1,2,3]" },
        { given: "ملف واحد في الدور: `Delay(1, 1)`", run: jobs(1) + "\npr.Delay(1, 1);\nConsole.WriteLine(pr);", out: "[1]" },
      ],
      mistakes: ["نسيان الإدخال بعد الحلقة: إذا كان بعد الملف أقلّ من `k` ملفات، يضيع الملف.", "العدّ من أول الدور وليس من بعد الملف: يدخل الملف في مكان خاطئ."],
    }),
  },
  3: {
    topic: "تتبّع عمليات تراجعية على سلسلة حلقات، ومعرفة ما تفعله",
    skills: ["تتبّع استدعاءات تراجعية", "تغيير روابط السلسلة بواسطة SetNext", "وصف عمل العملية بكلمات", "حساب درجة النجاعة"],
    level: "متقدّم",
    read: ["m03-l06-p01", "m03-l04-p01", "m01-l90-p91"],
    before: [
      XH("قبل أن تتتبّع", 3),
      XP("ارسم السلسلة، واكتب استدعاءً واحدًا لكل حلقة. لا تغيّر أي سهم في طريق النزول. ابدأ بتغيير الأسهم فقط بعد أن تصل إلى `null`."),
      FIG("السلسلة التي في السؤال", [{ kind: "chain", items: CHAIN, pointers: [["lst", 0]] }]),
    ],
    hints: [
      "أيّ استدعاء ينتهي أولًا: استدعاء الحلقة الأولى أم استدعاء الحلقة الأخيرة؟",
      "ارسم جدولًا بعمودين: قيمة الحلقة، والسلسلة التي يُعيدها استدعاؤها. املأ الجدول من الحلقة الأخيرة إلى الأولى.",
      "في كل سطر قارن قيمة الحلقة بالعدد `x`، وتابع أيّ أمر `return` يُنفَّذ. في `Guess` اسأل: ما قيمة `x` في كل مرة، وعلى أيّ جزء من السلسلة تعمل `What`؟",
    ],
    steps: [
      "في `What` ننزل حتى `null`، ثم نبني الجواب في طريق العودة، من الحلقة الأخيرة إلى الأولى.",
      "حلقة قيمتها لا تساوي `x`: نربطها بالسلسلة التي عادت، ونُعيدها.",
      "حلقة قيمتها `x`: نُعيد السلسلة التي بعدها مباشرة، فلا تدخل هذه الحلقة السلسلة المُعادة.",
      "في المثال تُعيد `What(lst, 1)` السلسلة `3 → 5 → 3 → 9 → 4`. الحلقتان اللتان قيمتهما 1 خرجتا.",
      "تبدأ `Guess` من الحلقة الأولى: تستدعي `What` على باقي السلسلة مع قيمة هذه الحلقة، ثم تنتقل إلى الحلقة التالية.",
      "لذلك يبقى الظهور الأول لكل قيمة، وتصير السلسلة `1 → 3 → 5 → 9 → 4`.",
      "جرّب أيضًا «تشغيل مرئي» في المحرّر لترى الاستدعاءات التراجعية.",
    ],
    efficiency: "نسمّي عدد الحلقات `n`. في `What` استدعاء واحد لكل حلقة، وفي كل استدعاء عمل ثابت: `O(n)`. تستدعي `Guess` العملية `What` لكل حلقة باقية. أسوأ حالة: كل القيم مختلفة، والمجموع `(n-1) + (n-2) + … + 1`، أي `O(n²)`. أفضل حالة: كل القيم متساوية، وعندها `O(n)`.",
    trace: {
      code: `
        public static Node<int> What(Node<int> lst, int x)
        {
            if (lst == null)
                return null;
            Node<int> temp = What(lst.GetNext(), x);
            if (lst.GetValue() == x)
                return temp;
            lst.SetNext(temp);
            return lst;
        }`,
      lib: SHOW, run: chainOf("lst", "int", CHAIN) + "\nNode<int> result = What(lst, 1);" + show("result"), given: "السلسلة `1 → 3 → 5 → 3 → 1 → 9 → 4` و `x = 1`، كما في الامتحان.", max: 150,
    },
    after: [
      { kind: "chain", label: "ما تُعيده `What(lst, 1)`", items: [3, 5, 3, 9, 4], pointers: [["result", 0]] },
      { kind: "chain", label: "من `lst` بعد `What(lst, 1)`: الحلقة الأولى بقيت", items: [1, 3, 5, 3, 9, 4], pointers: [["lst", 0]] },
      { kind: "chain", label: "بعد `Guess(lst)` على السلسلة الأصلية", items: [1, 3, 5, 9, 4], pointers: [["lst", 0]] },
    ],
    tests: [
      { given: "`What` و `x` غير موجود: السلسلة لا تتغيّر", run: chainOf("lst", "int", [2, 6, 8]) + show("What(lst, 5)"), out: "2 → 6 → 8 → null" },
      { given: "`What` وكل القيم تساوي `x`: لا يبقى شيء", run: chainOf("lst", "int", [7, 7, 7]) + show("What(lst, 7)"), out: "null" },
      { given: "نستدعي `What(lst, 1)` ولا نحفظ ما تُعيده، ثم نعرض `lst`", run: chainOf("lst", "int", CHAIN) + "\nWhat(lst, 1);" + show("lst"), out: "1 → 3 → 5 → 3 → 9 → 4 → null" },
      { given: "`Guess` وكل القيم متساوية: `2, 2, 2`", run: chainOf("lst", "int", [2, 2, 2]) + "\nGuess(lst);" + show("lst"), out: "2 → null" },
      { given: "`Guess(null)`: لا خطأ", run: "Node<int> lst = null;\nGuess(lst);" + show("lst"), out: "null" },
    ],
    mistakes: [
      "كتابة الجواب من أول السلسلة إلى آخرها أثناء النزول: لا سهم يتغيّر قبل أن يعود الاستدعاء الداخلي.",
      "التوقّف بعد حذف أول حلقة قيمتها `x`: الاستدعاءات الأخرى تكمل عملها، فتُحذف كل حلقة قيمتها `x`.",
      "في `Guess` حذف الظهور الأول أيضًا: `What` تعمل على ما بعد الحلقة، والحلقة نفسها تبقى.",
      "كتابة أن `Guess` نجاعتها `O(n)` لأن فيها استدعاءً تراجعيًّا واحدًا: في كل استدعاء تعمل أيضًا `What`، وهي تمرّ على باقي السلسلة.",
    ],
    alternative: {
      why: "نكتب ما تفعله `Guess` بحلقات تكرار. لكل حلقة `p` نمرّ على ما بعدها بمؤشّر `prev`، ونحذف كل تكرار بأمر `SetNext`. النجاعة هي نفسها، `O(n²)`، لكن بلا استدعاءات تراجعية.",
      code: `
        public static void GuessLoop(Node<int> lst)
        {
            Node<int> p = lst;
            while (p != null)
            {
                Node<int> prev = p;
                while (prev.GetNext() != null)
                {
                    if (prev.GetNext().GetValue() == p.GetValue())
                        prev.SetNext(prev.GetNext().GetNext());
                    else
                        prev = prev.GetNext();
                }
                p = p.GetNext();
            }
        }`,
      lib: SHOW, run: chainOf("lst", "int", CHAIN) + "\nGuessLoop(lst);" + show("lst"), out: "1 → 3 → 5 → 9 → 4 → null",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "تتبّع العملية `Riddle`",
      ask: "أمامك عملية تراجعية، والسلسلة `5 → 8 → 3 → 6 → 4 → 4 → 1`. **أ.** تتبّع الاستدعاء `Riddle(lst)`، واكتب السلسلة التي يُعيدها. **ب.** اشرح بجملة واحدة ماذا تفعل العملية لكل سلسلة. **ج.** ما درجة نجاعتها؟",
      signature: `
        public static Node<int> Riddle(Node<int> lst)
        {
            if (lst == null || lst.GetNext() == null)
                return lst;
            Node<int> rest = Riddle(lst.GetNext());
            if (lst.GetValue() < rest.GetValue())
                return rest;
            lst.SetNext(rest);
            return lst;
        }`,
      input: "سلسلة أعداد صحيحة `lst`، وقد تكون فارغة.", output: "السلسلة المُعادة، وجملة تشرح عمل العملية، ودرجة النجاعة.", keep: false,
      before: [{ kind: "chain", label: "`lst`", items: [5, 8, 3, 6, 4, 4, 1], pointers: [["lst", 0]] }], figure: "المثال",
      hints: ["ابدأ من نهاية السلسلة: ماذا يُعيد استدعاء الحلقة الأخيرة؟", "القيمة الأولى في `rest` لها معنى خاص. قارنها بكل القيم التي بعد الحلقة."],
      steps: [
        "الحلقة 1 هي الأخيرة، فتُعاد كما هي.", "الحلقة 4 ليست أصغر من 1، فتبقى: `4 → 1`. الحلقة 4 التي قبلها تساوي 4، فتبقى أيضًا.", "الحلقة 6 أكبر من 4، فتبقى. الحلقة 3 أصغر من 6، فتُحذف.", "الحلقة 8 أكبر من 6، فتبقى. الحلقة 5 أصغر من 8، فتُحذف.",
        "الحلقة الأولى في `rest` هي دائمًا أكبر قيمة بعد الحلقة. لذلك تحذف العملية كل حلقة توجد بعدها قيمة أكبر منها.",
      ],
      answer: "السلسلة المُعادة هي `8 → 6 → 4 → 4 → 1`.",
      code: `
        public static Node<int> Riddle(Node<int> lst)
        {
            if (lst == null || lst.GetNext() == null)
                return lst;
            Node<int> rest = Riddle(lst.GetNext());
            if (lst.GetValue() < rest.GetValue())
                return rest;
            lst.SetNext(rest);
            return lst;
        }`,
      trace: { lib: SHOW, run: chainOf("lst", "int", [5, 8, 3, 6, 4, 4, 1]) + "\nNode<int> result = Riddle(lst);" + show("result"), given: "السلسلة `5 → 8 → 3 → 6 → 4 → 4 → 1`." },
      efficiency: "`O(n)`: استدعاء واحد لكل حلقة، وفي كل استدعاء مقارنة واحدة.",
      lib: SHOW,
      tests: [
        { given: "سلسلة تصاعدية: `1, 2, 3`", run: chainOf("lst", "int", [1, 2, 3]) + show("Riddle(lst)"), out: "3 → null" },
        { given: "سلسلة تنازلية: `3, 2, 1`", run: chainOf("lst", "int", [3, 2, 1]) + show("Riddle(lst)"), out: "3 → 2 → 1 → null" },
        { given: "قيمة أكبر ليست مجاورة: `5, 3, 8`", run: chainOf("lst", "int", [5, 3, 8]) + show("Riddle(lst)"), out: "8 → null" },
        { given: "قيم متساوية: `4, 4`", run: chainOf("lst", "int", [4, 4]) + show("Riddle(lst)"), out: "4 → 4 → null" },
        { given: "سلسلة فارغة", run: "Node<int> lst = null;" + show("Riddle(lst)"), out: "null" },
      ],
      mistakes: ["مقارنة كل حلقة بالحلقة التي بعدها في السلسلة الأصلية: المقارنة هي مع أول حلقة في السلسلة التي عادت. في السلسلة `5 → 3 → 8` تُحذف الحلقة 5 أيضًا، مع أن الحلقة التي بعدها أصغر منها.", "حذف القيم المتساوية: الشرط هو `<`، لذلك تبقى."],
    }),
  },
  4: {
    topic: "مصفوفة كائنات وبناء سلسلة حلقات من نتائج الفحص",
    skills: ["المرور على مصفوفة داخل كائن", "كتابة عملية داخل فئة واستعمالها من الخارج", "فحص شرط على كل الكائنات", "بناء سلسلة حلقات"],
    level: "متوسط",
    read: ["m03-l03-p02", "m03-l01-p02"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("السؤال لا يعطي مثالًا، فخذ مثالًا صغيرًا من عندك. هذه مدينة فيها ثلاث محطّات. ضع دائرة حول كل رقم باص يظهر في المحطّات الثلاث كلها، ثم ارسم السلسلة التي يجب أن تُعيدها العملية."),
      XTABLE(["المحطّة", "الخطوط التي تتوقّف فيها"], [["1", "`5, 12, 7`"], ["2", "`7, 5`"], ["3", "`9, 7, 1, 5`"]]),
    ],
    hints: [
      "خطّ لا يتوقّف في محطّة ما: هل يمكن أن يكون في الجواب؟ ما أقلّ عدد من الخطوط يجب أن تفحصه؟",
      "افصل بين سؤالين: «هل الخطّ يتوقّف في هذه المحطّة؟» و«هل الخطّ يتوقّف في كل المحطّات؟». أيّ سؤال منهما كتبتَ له عملية؟",
      "لكل خطّ مرشّح تحتاج متغيّرًا بوليانيًّا يبدأ بـ `true`. متى يتغيّر؟ ومتى فقط يجوز أن تنشئ حلقة جديدة؟",
    ],
    steps: [
      "**أ.** في `IsStopping` نمرّ على الخلايا من 0 حتى `amount - 1`، ونقارن كل خلية بالعدد `n`.",
      "إذا وجدنا الخطّ نُعيد `true`. نُعيد `false` فقط بعد نهاية المرور.",
      "**ب.** خطّ يتوقّف في كل المحطّات يتوقّف أيضًا في المحطّة الأولى. لذلك نفحص خطوط المحطّة الأولى فقط.",
      "لكل خطّ منها نمرّ على باقي المحطّات ونستدعي `IsStopping`. محطّة واحدة لا يتوقّف فيها تكفي لرفض الخطّ.",
      "إذا نجح الخطّ في كل المحطّات نضيف حلقة في بداية السلسلة. الترتيب لا يهمّ، فلا نحتاج إلى مؤشّر إلى آخر السلسلة.",
      "نفترض أن في المصفوفة محطّة واحدة على الأقلّ.",
    ],
    efficiency: "نسمّي عدد المحطّات `S`، وأكبر عدد خطوط في محطّة `a`. نجاعة `IsStopping` هي `O(a)`. في `AllStations` نفحص حتى `a` خطوط، وكل خطّ في `S` محطّات: `O(a · S · a) = O(S · a²)`. في هذا السؤال `a` لا يزيد على 10، لذلك يمكن أن نكتب `O(S)`.",
    trace: {
      code: `
        public static Node<int> AllStations(BusStation[] arr)
        {
            Node<int> result = null;
            int[] lines = arr[0].GetArr();
            for (int i = 0; i < arr[0].GetAmount(); i++)
            {
                int line = lines[i];
                bool inAll = true;
                for (int k = 1; k < arr.Length && inAll; k++)
                {
                    if (!arr[k].IsStopping(line))
                        inAll = false;
                }
                if (inAll)
                    result = new Node<int>(line, result);
            }
            return result;
        }`,
      lib: STATION, run: city([[5, 12, 7], [7, 5], [9, 7, 1, 5]]) + "\nNode<int> result = AllStations(city);" + PRINT,
      given: "ثلاث محطّات، وخطوطها: `5, 12, 7` ثم `7, 5` ثم `9, 7, 1, 5`.", max: 150,
    },
    after: [{ kind: "chain", label: "السلسلة في المثال الصغير", items: [7, 5], pointers: [["result", 0]] }],
    tests: [
      { given: "لا خطّ مشترك: المحطّتان `1, 2` و `3, 4`", run: all([[1, 2], [3, 4]]), out: "True", result: "السلسلة فارغة: `null`" },
      { given: "محطّة واحدة فقط: `8, 6`", run: all([[8, 6]]), out: "6 8 False", result: "`6 → 8 → null`" },
      { given: "كل المحطّات لها الخطوط نفسها، بترتيب مختلف", run: all([[1, 2], [2, 1], [1, 2]]), out: "2 1 False", result: "`2 → 1 → null`" },
      { given: "`IsStopping(0)` في محطّة خطوطها `5, 7`", run: "BusStation s = new BusStation(1, new int[] { 5, 7 });\nConsole.WriteLine(s.IsStopping(0));", out: "False" },
      { given: "الخطّ موجود في المحطّتين الأوليين وغائب عن الأخيرة", run: all([[4, 9], [4], [9, 3]]), out: "True", result: "السلسلة فارغة: `null`" },
    ],
    mistakes: [
      "المرور حتى `arr.Length` بدل `amount`: الخلايا غير المستعملة فيها 0، فتُعيد `IsStopping(0)` القيمة `true`.",
      "كتابة `return false` داخل `else` في الحلقة: العملية تفحص الخلية الأولى فقط وتخرج.",
      "إضافة الخطّ لحظة وجوده في محطّة واحدة: يدخل السلسلة قبل أن نفحص الباقي، وقد يدخل عدّة مرات.",
      "نسيان إرجاع `inAll` إلى `true` لكل خطّ جديد: بعد أول رفض تُرفض كل الخطوط التالية.",
    ],
    alternative: {
      why: "ننقل الفحص «هل الخطّ يتوقّف في كل المحطّات؟» إلى عملية مساعدة. لا نحتاج إلى متغيّر بولياني، لأن `return false` توقف الفحص فورًا، وتصير العملية الرئيسية قصيرة.",
      code: `
        public static bool InAll(BusStation[] arr, int line)
        {
            for (int k = 0; k < arr.Length; k++)
            {
                if (!arr[k].IsStopping(line))
                    return false;
            }
            return true;
        }

        public static Node<int> AllStations(BusStation[] arr)
        {
            Node<int> result = null;
            for (int i = 0; i < arr[0].GetAmount(); i++)
            {
                int line = arr[0].GetArr()[i];
                if (InAll(arr, line))
                    result = new Node<int>(line, result);
            }
            return result;
        }`,
      lib: STATION, run: city([[5, 12, 7], [7, 5], [9, 7, 1, 5]]) + "\nNode<int> result = AllStations(city);" + PRINT, out: "7 5 False",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "منتج في متجر واحد فقط",
      ask: "الفئة `Shop` تحفظ أرقام المنتجات التي يبيعها متجر: مصفوفة `products` بكِبَر 20، و `amount` منتجات محفوظة من بدايتها. لا يتكرّر منتج في المتجر نفسه. العملية `Sells(int p)` معطاة، وتُعيد `true` إذا كان المتجر يبيع المنتج `p`. اكتب عملية خارجية تُعيد سلسلة بأرقام المنتجات التي تُباع في متجر واحد فقط. مثال: المتجر 1 يبيع `3, 8, 5`، والمتجر 2 يبيع `8, 6`، والمتجر 3 يبيع `5, 8`.",
      signature: "public static Node<int> OnlyOnce(Shop[] shops)",
      input: "مصفوفة متاجر `shops`، وفيها متجر واحد على الأقلّ.", output: "سلسلة أرقام المنتجات، بأيّ ترتيب. إذا لم يوجد منتج كهذا تُعيد `null`.", keep: true,
      after: [{ kind: "chain", label: "الجواب", items: [6, 3] }], figure: "الجواب في المثال",
      hints: ["هل يكفي هنا أن تفحص منتجات المتجر الأول فقط؟ لماذا؟", "لكل منتج في كل متجر عُدّ في كم متجر يُباع.", "إذا كان العدد 1، هل يمكن أن يدخل المنتج السلسلة مرتين؟"],
      steps: ["نمرّ على كل المتاجر، وفي كل متجر على كل منتجاته.", "لكل منتج نعدّ بواسطة `Sells` في كم متجر يُباع.", "إذا كان العدد 1 نضيف حلقة في بداية السلسلة.", "منتج كهذا يظهر في متجر واحد، لذلك نصل إليه مرة واحدة فقط ولا يتكرّر في السلسلة."],
      code: `
        public class Shop
        {
            private int[] products = new int[20];
            private int amount;
            public Shop(int[] list)
            {
                for (int i = 0; i < list.Length; i++)
                    products[i] = list[i];
                amount = list.Length;
            }
            public int[] GetProducts() { return products; }
            public int GetAmount() { return amount; }
            public bool Sells(int p)
            {
                for (int i = 0; i < amount; i++)
                {
                    if (products[i] == p)
                        return true;
                }
                return false;
            }
        }

        public static Node<int> OnlyOnce(Shop[] shops)
        {
            Node<int> result = null;
            for (int s = 0; s < shops.Length; s++)
            {
                for (int i = 0; i < shops[s].GetAmount(); i++)
                {
                    int product = shops[s].GetProducts()[i];
                    int count = 0;
                    for (int k = 0; k < shops.Length; k++)
                    {
                        if (shops[k].Sells(product))
                            count++;
                    }
                    if (count == 1)
                        result = new Node<int>(product, result);
                }
            }
            return result;
        }`,
      prove: { run: once([[3, 8, 5], [8, 6], [5, 8]]), out: "3 6 False" },
      efficiency: "`S` هو عدد المتاجر، و `a` هو أكبر عدد منتجات في متجر. نفحص حتى `S · a` منتجات، وكل فحص يستدعي `Sells` عدد `S` مرات: `O(S² · a²)`.",
      tests: [
        { given: "متجر واحد: `4, 2`", run: once([[4, 2]]), out: "2 4 False", result: "`2` و `4`، بأيّ ترتيب" },
        { given: "متجران يبيعان المنتجات نفسها", run: once([[1, 2], [2, 1]]), out: "True", result: "`null`" },
        { given: "لا منتج مشترك: `1` و `2`", run: once([[1], [2]]), out: "1 2 False", result: "`1` و `2`، بأيّ ترتيب" },
      ],
      mistakes: ["فحص منتجات المتجر الأول فقط: نفقد منتجات تُباع في متجر آخر وحده.", "كتابة `count = 0` قبل الحلقات بدل داخلها: العدّ يجمع منتجات مختلفة."],
    }),
  },
  5: {
    topic: "المرور على سلسلة حلقات مع حفظ الأماكن، وإيجاد الأكبر",
    skills: ["عدّ أماكن الحلقات", "البحث عن قيمتين في مرور واحد", "حساب الطول من مكانين", "استعمال عملية داخل عملية لإيجاد الأكبر"],
    level: "متوسط",
    read: ["m03-l03-p01", "m03-l02-p01", "m02-l02-p02"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("انسخ السلسلة، واكتب تحت كل حلقة مكانها، من المكان 1. صِل بخطّ بين كل عدد ومعاكسه. الآن انظر: هل يأتي `num` دائمًا قبل معاكسه؟"),
      FIG("سلسلة المثال في السؤال", [{ kind: "chain", items: OPP, pointers: [["lst", 0]] }]),
    ],
    hints: [
      "ماذا يجب أن تعرف عن `num` وعن معاكسه لكي تحسب الطول؟",
      "مرور واحد يكفي: عُدّ الأماكن، واحفظ معلومتين في الطريق. كيف تعرف في النهاية أن المعاكس لم يظهر؟",
      "جرّب حسابك على عددين متجاورين، ثم على الحالة التي فيها المعاكس يأتي أولًا. في البند ب: أيّ قيمة ابتدائية للأكبر تصلح أيضًا عندما لا توجد متوالية؟",
    ],
    steps: [
      "**أ.** نمرّ بمؤشّر مساعد `p`، ونعدّ الأماكن في `pos`. السلسلة لا تتغيّر.",
      "نحفظ مكان `num` في `numPos` ومكان المعاكس في `oppPos`.",
      "إذا بقي `oppPos` صفرًا، فالمعاكس لا يظهر، ونُعيد `-1`.",
      "وإلا نحسب الفرق بين المكانين بواسطة `Math.Abs`، وهي تحذف إشارة السالب، ونزيد 1 لأن الطول يشمل الطرفين.",
      "**ب.** نستدعي `Width` لقيمة كل حلقة، ونحفظ أكبر نتيجة.",
      "نبدأ `max` من `-1`. إذا لم توجد متوالية معاكسة، يبقى كما هو ويكون هو الجواب.",
    ],
    efficiency: "`n` هو عدد الحلقات. في `Width` مرور واحد: `O(n)`. تستدعي `Longest` العملية `Width` لكل حلقة: `n` مرات عمل `O(n)`، أي `O(n²)`.",
    trace: {
      code: `
        public static int Width(Node<int> lst, int num)
        {
            int pos = 1, numPos = 0, oppPos = 0;
            Node<int> p = lst;
            while (p != null)
            {
                if (p.GetValue() == num) numPos = pos;
                if (p.GetValue() == -num) oppPos = pos;
                pos++;
                p = p.GetNext();
            }
            if (oppPos == 0)
                return -1;
            return Math.Abs(oppPos - numPos) + 1;
        }

        public static int Longest(Node<int> lst)
        {
            int max = -1;
            Node<int> p = lst;
            while (p != null)
            {
                int w = Width(lst, p.GetValue());
                if (w > max)
                    max = w;
                p = p.GetNext();
            }
            return max;
        }`,
      run: chainOf("lst", "int", [-2, 5, 2]) + "\nConsole.WriteLine(Longest(lst));", given: "السلسلة `-2 → 5 → 2`، والاستدعاء `Longest(lst)`.", max: 150,
    },
    after: [{ kind: "chain", label: "`lst` كما كانت، والمتوالية الكبرى مظلّلة", items: OPP, hi: [0, 1, 2, 3, 4, 5, 6], pointers: [["lst", 0]] }],
    tests: [
      { given: "العدد ومعاكسه متجاوران: `4, -4`", run: chainOf("lst", "int", [4, -4]) + "\nConsole.WriteLine(Width(lst, 4));", out: "2" },
      { given: "المعاكس يأتي قبل `num`: `-3, 1, 3` و `num = 3`", run: chainOf("lst", "int", [-3, 1, 3]) + "\nConsole.WriteLine(Width(lst, 3));", out: "3" },
      { given: "حلقة واحدة: `6`", run: chainOf("lst", "int", [6]) + "\nConsole.WriteLine(Width(lst, 6));\nConsole.WriteLine(Longest(lst));", out: "-1\n-1" },
      { given: "متوالية داخل متوالية: `2, 7, -7, -2`", run: chainOf("lst", "int", [2, 7, -7, -2]) + "\nConsole.WriteLine(Longest(lst));", out: "4" },
      { given: "`Longest` لسلسلة فارغة", run: "Node<int> lst = null;\nConsole.WriteLine(Longest(lst));", out: "-1" },
    ],
    mistakes: [
      "طرح المكانين بلا زيادة 1: الناتج أصغر من الطول بواحد، لأن أحد الطرفين لا يُحسب.",
      "افتراض أن `num` يأتي أولًا والطرح بلا `Math.Abs`: إذا جاء المعاكس قبله يكون الناتج سالبًا.",
      "كتابة `return -1` داخل `while`، عند أول حلقة قيمتها ليست المعاكس: العملية تتوقّف قبل أن تفحص الباقي.",
      "بدء `max` من 0 بدل `-1`: لسلسلة بلا متوالية معاكسة تُعيد العملية 0، والمطلوب `-1`.",
    ],
    alternative: {
      why: "نحسب الطول بلا أماكن. نتقدّم حتى أول واحد من العددين، ثم نعدّ الحلقات حتى نصل إلى الثاني. لا نحتاج إلى `Math.Abs`، ونتوقّف عند الطرف الثاني.",
      code: `
        public static int WidthByCount(Node<int> lst, int num)
        {
            Node<int> p = lst;
            while (p.GetValue() != num && p.GetValue() != -num)
                p = p.GetNext();
            int first = p.GetValue(), count = 1;
            p = p.GetNext();
            while (p != null)
            {
                count++;
                if (p.GetValue() == -first)
                    return count;
                p = p.GetNext();
            }
            return -1;
        }`,
      run: chainOf("lst", "int", OPP) + "\nConsole.WriteLine(WidthByCount(lst, 9));\nConsole.WriteLine(WidthByCount(lst, -1));\nConsole.WriteLine(WidthByCount(lst, 22));", out: "7\n2\n-1",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "أطول فترة عمل بين إغلاقين",
      ask: "جهاز يسجّل عدد الزوّار كل ساعة في سلسلة. القيمة 0 تعني أن المكان أُغلق في تلك الساعة. اكتب عملية تُعيد أكبر عدد من الحلقات الموجودة بين صفرين متتاليين (الصفران لا يُحسبان). مثلًا بين الصفرين في `0 → 4 → 6 → 0` توجد حلقتان. إذا كان في السلسلة أقلّ من صفرين تُعيد العملية `-1`. مرّ على السلسلة مرة واحدة فقط.",
      signature: "public static int LongestOpen(Node<int> lst)",
      input: "سلسلة أعداد غير سالبة `lst`، وقد تكون فارغة.", output: "أكبر عدد حلقات بين صفرين متتاليين، أو `-1`.", keep: true,
      before: [{ kind: "chain", label: "المثال: الجواب 3", items: [5, 0, 4, 0, 2, 7, 1, 0, 9], hi: [4, 5, 6] }], figure: "المثال",
      hints: ["عندما تصل إلى صفر، ما المعلومة التي تحتاجها عن الصفر السابق؟", "احفظ مكان آخر صفر. ماذا تضع فيه قبل أن ترى أيّ صفر؟"],
      steps: ["نمرّ على السلسلة ونعدّ الأماكن في `pos`.", "نحفظ في `lastZero` مكان آخر صفر. القيمة 0 في هذا المتغيّر تعني: لم نرَ صفرًا بعد.", "عند كل صفر، إذا رأينا صفرًا قبله، نحسب عدد الحلقات بينهما: `pos - lastZero - 1`، ونحفظ الأكبر.", "نبدأ `max` من `-1`، فيبقى هو الجواب إذا وُجد أقلّ من صفرين."],
      code: `
        public static int LongestOpen(Node<int> lst)
        {
            int pos = 1, lastZero = 0, max = -1;
            Node<int> p = lst;
            while (p != null)
            {
                if (p.GetValue() == 0)
                {
                    if (lastZero != 0 && pos - lastZero - 1 > max)
                        max = pos - lastZero - 1;
                    lastZero = pos;
                }
                pos++;
                p = p.GetNext();
            }
            return max;
        }`,
      prove: { run: chainOf("lst", "int", [5, 0, 4, 0, 2, 7, 1, 0, 9]) + "\nConsole.WriteLine(LongestOpen(lst));", out: "3" },
      efficiency: "`O(n)`: مرور واحد على السلسلة.",
      tests: [
        { given: "صفران متجاوران: `0, 0`", run: chainOf("lst", "int", [0, 0]) + "\nConsole.WriteLine(LongestOpen(lst));", out: "0" },
        { given: "صفر واحد: `3, 0, 8`", run: chainOf("lst", "int", [3, 0, 8]) + "\nConsole.WriteLine(LongestOpen(lst));", out: "-1" },
        { given: "سلسلة فارغة", run: "Node<int> lst = null;\nConsole.WriteLine(LongestOpen(lst));", out: "-1" },
      ],
      mistakes: ["نسيان تحديث `lastZero` عند كل صفر: نقيس من الصفر الأول دائمًا، فنحسب أصفارًا في الوسط.", "بدء `max` من 0: لا نميّز بين صفرين متجاورين وبين سلسلة بلا صفرين."],
    }),
  },
};
