// DS4 — the layer of «بجروت صيف 2026» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, FIG, EXERCISE, queueOf, chainOf, treeOf, dedent } from "../../../ds-course/dsl.mjs";
import { withoutMain } from "../premium.mjs";
import exam from "../e2026.mjs";

/**
 * The worked program of question 2 without its Main, its members outside `class Program`, and the type's reader named GetKind: the course
 * interpreter has no `new` modifier, which `public new char GetType()` needs.
 */
const Q2 = (() => {
  const core = withoutMain(exam.lessons.flatMap(l => l.pages).find(p => p.title.startsWith("السؤال 2 ")).blocks.at(-1).code).replace("public new char GetType()", "public char GetKind()").replaceAll("GetType()", "GetKind()");
  const at = core.indexOf("public class Program");
  return core.slice(0, at) + "\n" + dedent(core.slice(core.indexOf("{", at) + 1, core.lastIndexOf("}")));
})();
/** The two classes only (the hidden helpers of a trace), and the two outside operations (what the trace shows). */
const packAt = Q2.search(/^[^\n]*\n[^\n]*static Box PackBox/m);
const CLASSES = Q2.slice(0, packAt), PACK = Q2.slice(packAt, Q2.indexOf("static Queue<Cube> Make"));

const line = what => `\nConsole.WriteLine(${what});`;
const cubes = list => "Queue<Cube> q = new Queue<Cube>();\n" + list.map(([s, t]) => `q.Insert(new Cube(${s}, '${t}'));`).join("\n");
const EXAM_CUBES = ["2 b", "1 a", "1 a", "1 a", "3 b", "3 a"];

const DIGIT_COUNT = `
public class DigitCount
{
    private int digit;
    private int count;
    public DigitCount(int digit, int count) { this.digit = digit; this.count = count; }
    public int GetDigit() { return digit; }
    public int GetCount() { return count; }
    public override string ToString() { return "(" + digit + "," + count + ")"; }
}
public static int CountDigit(int num, int d)
{
    int c = 0;
    while (num > 0)
    {
        if (num % 10 == d)
            c++;
        num /= 10;
    }
    return c;
}`;
const SHOW_LIST = `
static string ShowList(Node<DigitCount> lst)
{
    string s = "";
    while (lst != null)
    {
        s += "(" + lst.GetValue().GetDigit() + "," + lst.GetValue().GetCount() + ") → ";
        lst = lst.GetNext();
    }
    return s + "null";
}`;
const SHOW_RUNS = `
static string ShowRuns(Node<Run> lst)
{
    string s = "";
    while (lst != null)
    {
        s += lst.GetValue() + " → ";
        lst = lst.GetNext();
    }
    return s + "null";
}`;

const TREE = [-10, [7, 6, [-3, -5, 20]], [10, null, 12]];
const HILL = [5, [3, [9, null, 2], 4], [8, 6, [8, null, 10]]];
const SOMETHING = `
        public static int Something(BinNode<int> root)
        {
            if (root == null)
                return 0;
            if (root.GetLeft() == null && root.GetRight() == null)
                return root.GetValue();
            int ans1 = Something(root.GetLeft());
            int ans2 = Something(root.GetRight());
            if (ans1 > ans2)
                return ans1 + root.GetValue();
            return ans2 + root.GetValue();
        }`;
const COUNT = `
        public static int Mystery(BinNode<int> t, int m)
        {
            if (t == null)
                return 0;
            if (t.GetValue() > m)
                return 1 + Mystery(t.GetLeft(), t.GetValue())
                         + Mystery(t.GetRight(), t.GetValue());
            return Mystery(t.GetLeft(), m) + Mystery(t.GetRight(), m);
        }`;

export default {
  1: {
    topic: "أرقام عدد، وبناء سلسلة من كائنات",
    skills: ["تفكيك عدد إلى أرقامه", "عدّ مرات الظهور", "بناء سلسلة حلقات مرتّبة", "تركيب عدد من أرقامه"],
    level: "متوسط",
    read: ["m01-l03-p02", "m03-l03-p02", "m03-l05-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("خذ العدد `3389920` من السؤال. اكتب كم مرة يظهر كل رقم من 0 حتى 9، ثم قارن بالسلسلة التي في الرسم. أيّ أرقام لم تدخل السلسلة؟"),
      FIG("السلسلة في مثال السؤال: الرقم، وبعده عدد المرات", [{ kind: "chain", items: ["9, 2", "8, 1", "3, 2", "2, 1", "0, 1"], pointers: [["head", 0]] }]),
    ],
    hints: [
      "كم رقمًا مختلفًا يمكن أن يوجد في عدد؟ هل أسهل أن تمرّ على أرقام العدد، أم على كل الأرقام الممكنة؟",
      "اكتب عملية مساعدة تعدّ كم مرة يظهر رقم واحد في العدد. تذكّر كيف نقرأ الرقم الأخير وكيف نحذفه.",
      "في البند ب عندك السلسلة المرتّبة. فكّر ماذا يحدث للعدد `22` عندما تريد أن تكتب بعده الرقم 1، وكم مرة تكرّر ذلك لكل حلقة.",
    ],
    steps: [
      "نكتب عملية مساعدة `CountDigit`: نقرأ الرقم الأخير بواسطة `% 10`، ونحذفه بواسطة `/ 10`، ونعدّ كم مرة يساوي `d`.",
      "**أ.** نمرّ على الأرقام `d` من 0 حتى 9، ونستدعي `CountDigit` لكل رقم.",
      "إذا ظهر الرقم، ننشئ حلقة جديدة ونضيفها في بداية السلسلة. الرقم الأكبر يدخل أخيرًا، فيقف في البداية.",
      "**ب.** نبني السلسلة بواسطة `BuildList`، ونمرّ عليها من البداية.",
      "نكتب كل رقم `count` مرات في نهاية العدد: `result = result * 10 + digit`.",
    ],
    efficiency: "نسمّي عدد أرقام `num` بالحرف `k`. نجاعة `CountDigit` هي `O(k)`: خطوة واحدة لكل رقم في العدد. تستدعيها `BuildList` عشر مرات دائمًا، و 10 عدد ثابت: `O(k)`. في `BuildMaxNum` نبني السلسلة ونكتب `k` أرقام: `O(k)`. عدد الأرقام ينمو مثل لوغاريتم العدد، لذلك يمكن أن نكتب أيضًا `O(log num)`.",
    trace: {
      code: `
        public static Node<DigitCount> BuildList(int num)
        {
            Node<DigitCount> first = null;
            for (int d = 0; d <= 9; d++)
            {
                int c = CountDigit(num, d);
                if (c > 0)
                    first = new Node<DigitCount>(new DigitCount(d, c), first);
            }
            return first;
        }

        public static int BuildMaxNum(int num)
        {
            int result = 0;
            Node<DigitCount> p = BuildList(num);
            while (p != null)
            {
                for (int i = 0; i < p.GetValue().GetCount(); i++)
                    result = result * 10 + p.GetValue().GetDigit();
                p = p.GetNext();
            }
            return result;
        }`,
      lib: DIGIT_COUNT, run: "Console.WriteLine(BuildMaxNum(303));", given: "الاستدعاء `BuildMaxNum(303)`. العملية المساعدة `CountDigit` تعمل بلا خطوات.", max: 150,
    },
    after: [{ kind: "chain", label: "السلسلة بعد `BuildList(303)`", items: ["3, 2", "0, 1"], pointers: [["first", 0]] }],
    tests: [
      { given: "رقم واحد: `BuildMaxNum(7)`", run: "Console.WriteLine(Program.BuildMaxNum(7));", out: "7" },
      { given: "رقم واحد يتكرّر: `BuildList(4444)`", lib: SHOW_LIST, run: "Console.WriteLine(ShowList(Program.BuildList(4444)));", out: "(4,4) → null" },
      { given: "صفر في الوسط: `BuildMaxNum(109)`", run: "Console.WriteLine(Program.BuildMaxNum(109));", out: "910" },
      { given: "العدد هو الأكبر من البداية: `BuildMaxNum(9510)`", run: "Console.WriteLine(Program.BuildMaxNum(9510));", out: "9510" },
      { given: "تسعة أرقام مختلفة: `BuildMaxNum(123456789)`", run: "Console.WriteLine(Program.BuildMaxNum(123456789));", out: "987654321" },
    ],
    mistakes: [
      "إنشاء حلقة لكل ظهور للرقم: الرقم 3 يظهر في السلسلة مرتين بدل حلقة واحدة فيها `count = 2`.",
      "إضافة أرقام لم تظهر في العدد، مع `count = 0`: السؤال يطلب فقط الأرقام الموجودة.",
      "تنفيذ `num = num / 10` قبل قراءة `num % 10`: الرقم الأخير يضيع ولا يُعدّ.",
      "في `BuildMaxNum` كتابة كل رقم مرة واحدة وإهمال `count`: للعدد 303 يخرج 30 بدل 330.",
    ],
    alternative: {
      why: "السؤال لا يمنع المصفوفة. نحفظ في مصفوفة من عشر خلايا كم مرة يظهر كل رقم، فنقرأ العدد مرة واحدة بدل عشر مرات. بعد ذلك نكتب الأرقام من 9 إلى 0. هذه طريقة للبند ب بلا سلسلة.",
      code: `
        public static int BuildMaxNumArray(int num)
        {
            int[] counts = new int[10];
            while (num > 0)
            {
                counts[num % 10]++;
                num /= 10;
            }
            int result = 0;
            for (int d = 9; d >= 0; d--)
            {
                for (int i = 0; i < counts[d]; i++)
                    result = result * 10 + d;
            }
            return result;
        }`,
      run: "Console.WriteLine(BuildMaxNumArray(3389920));\nConsole.WriteLine(BuildMaxNumArray(1000));", out: "9983320\n1000",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "ضغط سلسلة",
      ask: "لكي نوفّر مكانًا، نحفظ كل مجموعة قيم متساوية ومتجاورة في حلقة واحدة. الفئة `Run` معطاة: `value` هي القيمة، و `length` هو عدد المرات المتجاورة. اكتب عملية تتلقّى سلسلة أعداد وتُعيد سلسلة جديدة من نمط `Run` بالترتيب نفسه. قيمة تظهر من جديد بعد قيمة أخرى تأخذ حلقة جديدة.",
      signature: "public static Node<Run> Compress(Node<int> lst)",
      input: "سلسلة أعداد صحيحة `lst`، وقد تكون فارغة.", output: "سلسلة من نمط `Run`، أو `null` إذا كانت `lst` فارغة.", keep: true,
      before: [{ kind: "chain", label: "`lst`", items: [7, 7, 7, 2, 2, 7] }],
      after: [{ kind: "chain", label: "الجواب: القيمة، وبعدها الطول", items: ["7, 3", "2, 2", "7, 1"] }],
      hints: ["متى تنتهي مجموعة؟ انظر إلى الحلقة الحالية وإلى التي بعدها.", "من الحلقة الأولى في المجموعة تقدّم ما دامت القيمة نفسها، وعُدّ. ثم أنشئ حلقة واحدة.", "أين تضيف الحلقة الجديدة لكي يبقى الترتيب نفسه؟"],
      steps: ["نقف على أول حلقة في مجموعة، ونحفظ قيمتها في `value`.", "نتقدّم ما دامت القيمة تساوي `value`، ونعدّ في `length`.", "ننشئ كائن `Run`، ونضيفه في نهاية السلسلة الجديدة بواسطة `last`.", "الآن `p` يقف على أول حلقة في المجموعة التالية، أو هو `null`."],
      code: `
        public class Run
        {
            private int value;
            private int length;
            public Run(int value, int length) { this.value = value; this.length = length; }
            public int GetValue() { return value; }
            public int GetLength() { return length; }
            public override string ToString() { return "(" + value + "," + length + ")"; }
        }

        public static Node<Run> Compress(Node<int> lst)
        {
            Node<Run> first = null, last = null;
            Node<int> p = lst;
            while (p != null)
            {
                int value = p.GetValue(), length = 0;
                while (p != null && p.GetValue() == value)
                {
                    length++;
                    p = p.GetNext();
                }
                Node<Run> node = new Node<Run>(new Run(value, length));
                if (first == null)
                    first = node;
                else
                    last.SetNext(node);
                last = node;
            }
            return first;
        }`,
      prove: { lib: SHOW_RUNS, run: chainOf("lst", "int", [7, 7, 7, 2, 2, 7]) + line("ShowRuns(Compress(lst))"), out: "(7,3) → (2,2) → (7,1) → null" },
      efficiency: "`O(n)`، و `n` هو طول السلسلة: المؤشّر `p` يمرّ على كل حلقة مرة واحدة، مع أن في البرنامج حلقتي تكرار متداخلتين.",
      lib: SHOW_RUNS,
      tests: [
        { given: "كل القيم متساوية: `4, 4, 4`", run: chainOf("lst", "int", [4, 4, 4]) + line("ShowRuns(Compress(lst))"), out: "(4,3) → null" },
        { given: "كل القيم مختلفة: `1, 2`", run: chainOf("lst", "int", [1, 2]) + line("ShowRuns(Compress(lst))"), out: "(1,1) → (2,1) → null" },
        { given: "سلسلة فارغة", run: "Node<int> lst = null;" + line("ShowRuns(Compress(lst))"), out: "null" },
      ],
      mistakes: ["عدّ كل ظهور للقيمة في السلسلة كلها: المطلوب فقط القيم المتجاورة.", "فحص `p.GetValue()` قبل `p != null`: البرنامج يتوقّف بخطأ في المجموعة الأخيرة."],
    }),
  },
  2: {
    topic: "دور من كائنات، وتعبئتها في كائنات أخرى",
    skills: ["كتابة عملية داخل فئة لها مصفوفة", "نقل كائنات من دور إلى كائن آخر", "بناء دور من نتائج عملية مساعدة", "الاستعمال الصحيح لعملية معطاة"],
    level: "متقدّم",
    read: ["m05-l05-p01", "m05-l01-p02", "m05-l06-p03"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم الدور وعلبة فارغة فيها ثلاثة أماكن. انقل المكعّبات بيدك واحدًا واحدًا. عند كل مكعّب لا يدخل، توقّف واكتب السبب، وانظر أين يقف هذا المكعّب الآن."),
      FIG("الدور في مثال السؤال: الكِبَر ثم النوع", [{ kind: "queue", label: "`q`", items: ["1 a", "2 a", ...EXAM_CUBES] }]),
    ],
    hints: [
      "ماذا تُخبرك `Add` بالقيمة التي تُعيدها؟ وهل تتغيّر العلبة عندما تُعيد `false`؟",
      "رتّب عملين: محاولة الإدخال إلى العلبة، والإخراج من الدور. أيّ ترتيب يترك المكعّب المرفوض في مكانه؟",
      "في `PackAll` لا تكتب من جديد ما تفعله `PackBox`. فكّر: ما شرط التكرار، ومتى تفحص العلبة، ومتى فقط يجوز أن تطبع؟",
    ],
    steps: [
      "**أ.** العلبة مثالية إذا كان `count == 3`، والمكعّبان الثاني والثالث من نوع المكعّب الأول ومن كِبَره.",
      "**ب (1).** ننشئ علبة جديدة. ما دام الدور ليس فارغًا و `Add(q.Head())` تُعيد `true`، نُخرج المكعّب من الدور.",
      "أول مكعّب لا يدخل يبقى في رأس الدور، لأننا لم نُخرجه.",
      "**ب (2).** ما دام الدور ليس فارغًا، نبني علبة بواسطة `PackBox` وندخلها إلى دور العُلَب.",
      "إذا كانت العلبة مثالية نحفظ ذلك في المتغيّر `perfect`. نطبع مرة واحدة بعد نهاية الحلقة.",
      "علبة جديدة تقبل دائمًا أول مكعّب، لذلك يقصر الدور في كل مرة وتنتهي الحلقة. في النهاية يكون `q` فارغًا، والسؤال لا يمنع ذلك في هذا البند.",
    ],
    efficiency: "في العلبة ثلاثة أماكن فقط، لذلك `Add` و `IsPerfect` هما `O(1)`، و `PackBox` أيضًا `O(1)`: أربع محاولات على الأكثر. `n` هو عدد المكعّبات: في `PackAll` كل مكعّب يخرج مرة واحدة، فالنجاعة `O(n)`.",
    trace: {
      code: PACK, lib: CLASSES, run: cubes([[1, "a"], [2, "a"], [2, "b"]]) + "\nQueue<Box> boxes = PackAll(q);\nConsole.WriteLine(boxes);",
      given: "ثلاثة مكعّبات من الرأس: `(1,a)` ثم `(2,a)` ثم `(2,b)`. عمليات الفئة `Box` تعمل بلا خطوات.", max: 150,
    },
    after: [{ kind: "queue", label: "`q` بعد `PackBox` واحدة: خرج مكعّبان فقط", items: EXAM_CUBES }],
    tests: [
      { given: "دور فارغ: `PackAll`", code: Q2, run: "Queue<Cube> q = new Queue<Cube>();" + line("PackAll(q)"), out: "not perfect\n[]" },
      { given: "`PackBox` لدور فارغ: علبة فارغة", code: Q2, run: "Queue<Cube> q = new Queue<Cube>();" + line("PackBox(q)"), out: "{null null null count=0}" },
      { given: "أربعة مكعّبات متطابقة: الرابع يبقى في الدور بعد `PackBox`", code: Q2, run: cubes([[5, "c"], [5, "c"], [5, "c"], [5, "c"]]) + "\nBox b = PackBox(q);" + line("b.IsPerfect()") + line("q"), out: "True\n[(5,c)]" },
      { given: "العلبة المثالية هي الأولى، وبعدها علبة عادية", code: Q2, run: cubes([[5, "c"], [5, "c"], [5, "c"], [1, "a"]]) + line("PackAll(q)"), out: "perfect\n[{(5,c) (5,c) (5,c) count=3},{(1,a) null null count=1}]" },
      { given: "مكعّبان متطابقان فقط: `IsPerfect`", code: Q2, run: cubes([[5, "c"], [5, "c"]]) + line("PackBox(q).IsPerfect()"), out: "False" },
    ],
    mistakes: [
      "كتابة `b.Add(q.Remove())` في الشرط: المكعّب المرفوض خرج من الدور وضاع.",
      "إعادة المكعّب المرفوض بواسطة `Insert`: يدخل في نهاية الدور، فيتغيّر الترتيب.",
      "في `IsPerfect` المرور على الخلايا الثلاث قبل فحص `count`: في خلية فارغة يوجد `null`، والبرنامج يتوقّف بخطأ.",
      "كتابة `perfect = b.IsPerfect()` لكل علبة: علبة عادية في النهاية تمحو النتيجة. نغيّر المتغيّر فقط إلى `true`.",
      "الطباعة داخل الحلقة: السؤال يطلب طباعة واحدة بعد إدخال كل المكعّبات.",
    ],
    alternative: {
      why: "نكتب `PackAll` بلا `PackBox`. نحفظ علبة مفتوحة ونُخرج كل مكعّب مرة واحدة. إذا رفضته العلبة المفتوحة، نغلقها ونفتح علبة جديدة تقبله بالتأكيد. لا يضيع المكعّب، لأنه محفوظ في المتغيّر `c`.",
      code: `
        public static Queue<Box> PackAllOneLoop(Queue<Cube> q)
        {
            Queue<Box> boxes = new Queue<Box>();
            bool perfect = false;
            Box open = null;
            while (!q.IsEmpty())
            {
                Cube c = q.Remove();
                if (open == null || !open.Add(c))
                {
                    open = new Box();
                    open.Add(c);
                    boxes.Insert(open);
                }
                if (open.IsPerfect())
                    perfect = true;
            }
            if (perfect)
                Console.WriteLine("perfect");
            else
                Console.WriteLine("not perfect");
            return boxes;
        }`,
      lib: CLASSES, run: cubes([[1, "a"], [2, "a"], [2, "b"], [1, "a"], [1, "a"], [1, "a"], [3, "b"], [3, "a"]]) + line("PackAllOneLoop(q)"),
      out: "perfect\n[{(1,a) (2,a) null count=2},{(2,b) null null count=1},{(1,a) (1,a) (1,a) count=3},{(3,b) (3,a) null count=2}]",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "سيارات في عبّارة",
      ask: "سيارات تنتظر في دور لكي تعبر النهر على عبّارة (سفينة تنقل سيارات). كل عدد في الدور هو طول سيارة. الفئة `Ferry` معطاة، وطول سطح العبّارة 10. العملية `Load(int length)` تُدخل السيارة وتُعيد `true` إذا بقي لها مكان، وإلا تُعيد `false` بلا تغيير. اكتب عملية تنقل كل السيارات بحسب ترتيبها. عندما لا تدخل السيارة التالية، تسافر العبّارة ونبدأ عبّارة جديدة. سيارة أطول من 10 لا تدخل أبدًا: نُخرجها من الدور ولا ننقلها. في النهاية اطبع كم سيارة لم تُنقل.",
      signature: "public static Queue<Ferry> CrossAll(Queue<int> q)",
      input: "دور أطوال موجبة `q`، وقد يكون فارغًا.", output: "دور العبّارات بترتيب سفرها، بلا عبّارة فارغة. وتطبع العملية عدد السيارات التي لم تُنقل.", keep: false, keepNote: "في النهاية يكون `q` فارغًا.",
      before: [{ kind: "queue", label: "`q`", items: [4, 5, 3, 12, 6, 2] }],
      after: [{ kind: "queue", label: "العبّارات: الأطوال المحمّلة", items: ["4+5", "3+6", "2"] }],
      hints: ["ماذا يحدث لبرنامجك إذا وقفت سيارة طولها 12 في رأس الدور ولم تُخرجها؟", "عند كل سيارة هناك ثلاث حالات. اكتبها قبل أن تكتب البرنامج.", "متى تُدخل العبّارة إلى دور الجواب لكي لا تدخل عبّارة فارغة؟"],
      steps: ["نُخرج سيارة من الدور.", "إذا كان طولها أكبر من 10 نزيد العدّاد `tooLong` وننتقل إلى التالية.", "نحاول إدخالها إلى العبّارة المفتوحة.", "إذا لم توجد عبّارة أو لم يبقَ مكان، ننشئ عبّارة جديدة، ونُدخل إليها السيارة، ونضيف العبّارة إلى الجواب.", "بعد الحلقة نطبع `tooLong` مرة واحدة، ثم نُعيد الجواب."],
      code: `
        public class Ferry
        {
            private int used;
            private string cars;
            public Ferry() { used = 0; cars = ""; }
            public bool Load(int length)
            {
                if (used + length > 10)
                    return false;
                used += length;
                if (cars != "")
                    cars += "+";
                cars += length;
                return true;
            }
            public override string ToString() { return cars; }
        }

        public static Queue<Ferry> CrossAll(Queue<int> q)
        {
            Queue<Ferry> result = new Queue<Ferry>();
            Ferry open = null;
            int tooLong = 0;
            while (!q.IsEmpty())
            {
                int length = q.Remove();
                if (length > 10)
                    tooLong++;
                else if (open == null || !open.Load(length))
                {
                    open = new Ferry();
                    open.Load(length);
                    result.Insert(open);
                }
            }
            Console.WriteLine(tooLong);
            return result;
        }`,
      prove: { run: queueOf("q", "int", [4, 5, 3, 12, 6, 2]) + line("CrossAll(q)"), out: "1\n[4+5,3+6,2]" },
      efficiency: "`O(n)`، و `n` هو عدد السيارات: كل سيارة تخرج مرة واحدة، و `Load` هي `O(1)`.",
      tests: [
        { given: "كل السيارات أطول من 10: `[11,15]`", run: queueOf("q", "int", [11, 15]) + line("CrossAll(q)"), out: "2\n[]" },
        { given: "عبّارة تمتلئ بالضبط: `[6,4,1]`", run: queueOf("q", "int", [6, 4, 1]) + line("CrossAll(q)"), out: "0\n[6+4,1]" },
        { given: "سيارة طولها 10 بالضبط", run: queueOf("q", "int", [10]) + line("CrossAll(q)"), out: "0\n[10]" },
        { given: "دور فارغ", run: "Queue<int> q = new Queue<int>();" + line("CrossAll(q)"), out: "0\n[]" },
      ],
      mistakes: ["إبقاء السيارة الطويلة في رأس الدور: لا عبّارة تقبلها، فلا تنتهي الحلقة أبدًا.", "إنشاء العبّارة الأولى قبل الحلقة وإدخالها دائمًا إلى الجواب: لدور فارغ تخرج عبّارة فارغة."],
    }),
  },
  3: {
    topic: "تتبّع عمليات تراجعية تُعيد قيمة من الأبناء إلى الأب",
    skills: ["حساب القيم من الأوراق إلى الجذر", "تتبّع متغيّرات كل استدعاء", "التعامل مع ابن ناقص", "إيجاد الأكبر على كل الحلقات"],
    level: "متقدّم",
    read: ["m06-l03-p01", "m06-l07-p01", "m01-l90-p92"],
    before: [
      XH("قبل أن تتتبّع", 3),
      XP("انسخ الشجرة، واترك بجانب كل حلقة مكانًا لثلاث قيم: `ans1` و `ans2` والقيمة المُعادة. املأ الأماكن من الأسفل إلى الأعلى. انتبه للحلقة 10: لها ابن واحد فقط."),
      FIG("شجرة السؤال", [{ kind: "tree", tree: TREE, pointers: [["root", ""]] }]),
    ],
    hints: [
      "أيّ حلقات تُعيد قيمتها فورًا بلا استدعاءات أخرى؟ ابدأ منها.",
      "عند كل حلقة تعود قيمتان من الأسفل. كم منهما تدخل في النتيجة، وكيف تُختار؟",
      "في `Sod` لا تتتبّع `Something` من جديد: النتائج مكتوبة بجانب الحلقات. بقي أن تفهم ماذا تفعل `Math.Max` بهذه النتائج.",
    ],
    steps: [
      "في `Something` الورقة تُعيد قيمتها، والشجرة الفارغة تُعيد 0.",
      "كل حلقة أخرى تتلقّى نتيجتين من ابنيها، تأخذ الأكبر، وتضيف إليه قيمتها.",
      "في المثال: الحلقة `-3` تُعيد 17، ثم الحلقة 7 تُعيد 24، والحلقة 10 تُعيد 22، والجذر يُعيد `24 - 10 = 14`.",
      "بكلمات: `Something` تحسب أكبر مجموع لمسار ينزل من الحلقة، والابن الناقص يُحسب 0.",
      "`Sod` تحسب `Something` لكل حلقة في الشجرة، وتُعيد أكبر نتيجة. المسار الأكبر قد يبدأ من أيّ حلقة، وليس فقط من الجذر.",
      "في المثال النتيجة الأكبر هي 24، من الحلقة 7.",
      "جرّب أيضًا «تشغيل مرئي» في المحرّر لترى الاستدعاءات التراجعية.",
    ],
    efficiency: "`n` هو عدد الحلقات، و `h` هو ارتفاع الشجرة. `Something` تزور كل حلقة مرة واحدة: `O(n)`. تستدعي `Sod` العملية `Something` عند كل حلقة، وكل حلقة تُزار مرة لنفسها ومرة لكل حلقة فوقها، أي حتى `h + 1` مرات: `O(n · h)`. في شجرة تشبه السلسلة هذا `O(n²)`.",
    trace: { code: SOMETHING, run: treeOf("root", TREE) + line("Something(root)"), given: "شجرة الامتحان، والاستدعاء `Something(root)`.", max: 150 },
    after: [{ kind: "tree", label: "الشجرة لا تتغيّر. مظلّل: المسار الذي مجموعه 14", tree: TREE, hi: ["", "L", "LR", "LRR"], pointers: [["root", ""]] }],
    tests: [
      { given: "شجرة فارغة: `Something` ثم `Sod`", run: "BinNode<int> root = null;" + line("Something(root)") + line("Sod(root)"), out: "0\n-101" },
      { given: "كل القيم سالبة: جذر `-4` وابناه `-2` و `-9`", run: treeOf("root", [-4, -2, -9]) + line("Something(root)") + line("Sod(root)"), out: "-6\n-2" },
      { given: "النتيجتان متساويتان: جذر 1 وابناه 5 و 5", run: treeOf("root", [1, 5, 5]) + line("Something(root)"), out: "6" },
      { given: "ابن واحد قيمته سالبة: جذر 4 وابنه الأيمن `-6`", run: treeOf("root", [4, null, -6]) + line("Something(root)"), out: "4" },
      { given: "ورقة واحدة قيمتها `-100`: `Sod`", run: treeOf("root", [-100]) + line("Sod(root)"), out: "-100" },
    ],
    mistakes: [
      "جمع نتيجتي الابنين معًا: العملية تأخذ واحدة منهما فقط، الأكبر.",
      "إهمال الابن الناقص: الاستدعاء على `null` يُعيد 0، وهذا الصفر يدخل في المقارنة.",
      "حساب `Sod` كأنها تبدأ من الجذر فقط: هي تقارن نتيجة كل حلقات الشجرة.",
      "خلط بين القيمة المُعادة وقيمة الحلقة: الأب يستعمل ما أعاده الابن، وليس القيمة المكتوبة في الابن.",
    ],
    alternative: {
      why: "نحسب نتيجة `Sod` بمرور واحد، أي `O(n)`. العملية `Down` تُعيد ما تُعيده `Something`، وفي الطريق تحفظ أكبر نتيجة في الخلية الأولى من المصفوفة `best`. كل الاستدعاءات ترى المصفوفة نفسها.",
      code: `
        public static int Down(BinNode<int> root, int[] best)
        {
            if (root == null)
                return 0;
            int result = root.GetValue();
            if (root.GetLeft() != null || root.GetRight() != null)
                result += Math.Max(Down(root.GetLeft(), best), Down(root.GetRight(), best));
            if (result > best[0])
                best[0] = result;
            return result;
        }

        public static int SodOnePass(BinNode<int> root)
        {
            int[] best = new int[1];
            best[0] = -101;
            Down(root, best);
            return best[0];
        }`,
      run: treeOf("root", TREE) + line("SodOnePass(root)") + "\n" + treeOf("t", [-4, -2, -9]) + line("SodOnePass(t)"), out: "24\n-2",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "تتبّع العملية `Mystery`",
      ask: "أمامك عملية تراجعية تتلقّى شجرة أعداد موجبة وعددًا `m`. **أ.** ماذا يُعيد الاستدعاء `Mystery(root, 0)` على الشجرة التي في الرسم؟ اكتب بجانب كل حلقة قيمة `m` التي وصلت إليها. **ب.** اشرح ماذا تُعيد العملية عندما نستدعيها مع `m = 0`. **ج.** ما درجة نجاعتها؟",
      signature: COUNT,
      input: "جذر شجرة أعداد موجبة، وعدد صحيح `m`.", output: "العدد المُعاد، وشرح عمل العملية، ودرجة النجاعة.", keep: true,
      before: [{ kind: "tree", label: "`root`", tree: HILL }], figure: "الشجرة",
      hints: ["هنا المعلومة تنزل من الأب إلى الابن في المتغيّر `m`. متى تتغيّر قيمته؟", "عند كل حلقة اسأل: ما أكبر قيمة رأيناها في الطريق من الجذر إليها؟", "الشرط هو `>`. ماذا يحدث لحلقة تساوي حلقة فوقها؟"],
      steps: [
        "الجذر 5 أكبر من 0، فيُحسب. ينزل `m = 5` إلى الابنين.",
        "الحلقة 3 ليست أكبر من 5، فينزل `m = 5` كما هو. الحلقة 9 أكبر من 5 وتُحسب. الحلقتان 2 و 4 لا تُحسبان.",
        "الحلقة 8 التي تحت الجذر أكبر من 5 وتُحسب، وينزل `m = 8`. الحلقة 6 لا تُحسب.",
        "الحلقة 8 الثانية تساوي 8، فلا تُحسب. الحلقة 10 أكبر من 8 وتُحسب.",
        "العملية تعدّ الحلقات التي قيمتها أكبر من كل القيم التي فوقها في الطريق من الجذر.",
      ],
      answer: "الاستدعاء يُعيد 4: الحلقات 5 و 9 و 8 و 10.",
      code: COUNT,
      trace: { run: treeOf("root", HILL) + line("Mystery(root, 0)"), given: "الشجرة التي في الرسم، و `m = 0`." },
      efficiency: "`O(n)`: استدعاء واحد لكل حلقة، وفي كل استدعاء مقارنة واحدة.",
      tests: [
        { given: "كل القيم متساوية: جذر 6 وابناه 6 و 6", run: treeOf("root", [6, 6, 6]) + line("Mystery(root, 0)"), out: "1" },
        { given: "القيم تكبر في كل طريق: `1`، وتحته `2` و `3`", run: treeOf("root", [1, 2, 3]) + line("Mystery(root, 0)"), out: "3" },
        { given: "شجرة فارغة", run: "BinNode<int> root = null;" + line("Mystery(root, 0)"), out: "0" },
      ],
      mistakes: ["مقارنة الحلقة بأبيها فقط: الحلقة 4 تحت 3 أكبر من أبيها، لكنها ليست أكبر من الجذر 5.", "تغيير `m` في الفرع الأيسر واستعماله في الأيمن: كل استدعاء له نسخة خاصة به."],
    }),
  },
};
