// DS4 — the layer of «امتحان تجريبي 7» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, FIG, EXERCISE, queueOf, chainOf, treeOf } from "../../../ds-course/dsl.mjs";

const UPDATE = `
  public class Update
  {
      private int product;
      private int price;
      public Update(int product, int price) { this.product = product; this.price = price; }
      public int GetProduct() { return product; }
      public int GetPrice() { return price; }
      public void SetPrice(int price) { this.price = price; }
      public override string ToString() { return "(" + product + "," + price + ")"; }
  }`;
const updates = (name, v) => `Queue<Update> ${name} = new Queue<Update>();\n` + v.map(([p, c]) => `${name}.Insert(new Update(${p}, ${c}));\n`).join("");
const latest = v => updates("q", v) + "Console.WriteLine(Program.LatestPrices(q));";
const rise = (q, y) => updates("q", q) + updates("y", y) + "Console.WriteLine(Program.PriceRise(q, y));\nConsole.WriteLine(y);";
const pairs = v => v.map(([p, c]) => "(" + p + "," + c + ")");
const DAY = [[102, 15], [101, 28], [102, 11], [103, 50], [101, 33]];
const YESTERDAY = [[101, 30], [102, 12], [103, 45], [104, 8]];

/** The two chains of a text written in runs: runs("a", "bcbb", [2,1,1,1]) → aChars, aCounts. */
const runs = (name, letters, counts) => chainOf(name + "Chars", "char", [...letters]) + "\n" + chainOf(name + "Counts", "int", counts) + "\n";
const charAt = (l, c, pos) => runs("t", l, c) + `Console.WriteLine(CharAt(tChars, tCounts, ${pos}));`;
const palin = (l, c) => runs("t", l, c) + "Console.WriteLine(IsPalindrome(tChars, tCounts));";
const same = (l1, c1, l2, c2) => runs("a", l1, c1) + runs("b", l2, c2) + "Console.WriteLine(SameRow(aChars, aCounts, bChars, bCounts));";

const TREE1 = [5, [3, 4, [-1, 5, null]], [4, null, [3, 0, 6]]];
const TREE2 = [2, [-2, 1, -1], 3];
const count = (t, sum) => treeOf("tree", t) + `\nConsole.WriteLine(CountPaths(tree, ${sum}));`;

const alive = (t, p) => treeOf("t", t) + `\nConsole.WriteLine(SafeGames(t, ${p}));`;
export default {
  1: {
    topic: "دَوْر كائنات: آخر تحديث لكل منتَج، ومقارنة مع دَوْر ثانٍ",
    skills: ["البحث في دَوْر مع الحفاظ عليه", "بناء دَوْر بلا تكرار", "استعمال دَوْر مساعد", "نجاعة بمتغيّرين"],
    level: "متقدّم",
    read: ["m05-l05-p01", "m05-l02-p02", "m02-l06-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم دَوْر التحديثات للمثال في البند أ. صِل بخطّ كل التحديثات التي لها نفس رمز المنتَج، واسأل: أي واحد منها يقرّر السعر؟"),
      FIG("مثال البند أ: رمز المنتَج، ثم السعر", [
        { kind: "queue", label: "`qUpd`: التحديث الأبكر في الرأس", items: ["(215,40)", "(308,12)", "(215,36)", "(122,9)", "(215,44)"] },
        { kind: "queue", label: "الدَّوْر الجديد في البداية", items: [] },
      ]),
    ],
    hints: [
      "أخرجت تحديثًا من الرأس. ماذا يجب أن تعرف عن الدَّوْر الجديد قبل أن تُدخل إليه هذا التحديث؟",
      "البحث في دَوْر يُخرج منه القيم. أين تضعها كي لا تضيع؟ وماذا تغيّر إذا وجدت نفس المنتَج؟",
      "في البند ب اكتب عملية مساعدة تُعيد سعر منتَج واحد أمس، ولا تغيّر `yesterday`. ثم قارن السعر الساري فقط مع هذا السعر.",
    ],
    steps: [
      "نُخرج التحديثات من `qUpd` واحدًا واحدًا، من الأبكر إلى الأخير.",
      "لكل تحديث نمرّ على الدَّوْر الجديد `res`، وننقل قيمه إلى دَوْر مساعد.",
      "إذا وجدنا نفس المنتَج نغيّر سعره إلى السعر الجديد. إذا لم نجده نُدخل التحديث في النهاية. هكذا يبقى لكل منتَج السعر الأخير.",
      "في البند ب نحسب أوّلًا `LatestPrices(qUpd)`، فيظهر كل منتَج مرّة واحدة.",
      "العملية المساعدة `PriceOf` تمرّ على كل `yesterday`، وتنقله إلى دَوْر مساعد ثم تُعيده بنفس الترتيب. لذلك يبقى كما كان.",
      "إذا كان السعر الساري أعلى من سعر أمس، نُدخل رمز المنتَج إلى دَوْر النتيجة.",
    ],
    efficiency: "`n` هو عدد التحديثات، و `m` هو عدد المنتَجات في `yesterday`. في `LatestPrices` نمرّ لكل تحديث على الدَّوْر الجديد، وفيه `n` منتَجات على الأكثر: `O(n²)`. في `PriceRise` عدد المنتَجات المختلفة لا يزيد عن `m`، لأن كل منتَج يظهر في `yesterday`. لذلك مع كل تحديث نمرّ على `m` قيم على الأكثر، ولكل منتَج نبحث بين `m` قيم: `O(n · m)`.",
    trace: {
      code: `
        public static Queue<Update> LatestPrices(Queue<Update> qUpd)
        {
            Queue<Update> res = new Queue<Update>();
            while (!qUpd.IsEmpty())
            {
                Update u = qUpd.Remove();
                Queue<Update> temp = new Queue<Update>();
                bool found = false;
                while (!res.IsEmpty())
                {
                    Update r = res.Remove();
                    if (r.GetProduct() == u.GetProduct())
                    {
                        r.SetPrice(u.GetPrice());
                        found = true;
                    }
                    temp.Insert(r);
                }
                if (!found)
                    temp.Insert(u);
                res = temp;
            }
            return res;
        }

        static int PriceOf(Queue<Update> yesterday, int product)
        {
            Queue<Update> temp = new Queue<Update>();
            int price = 0;
            while (!yesterday.IsEmpty())
            {
                Update y = yesterday.Remove();
                if (y.GetProduct() == product)
                    price = y.GetPrice();
                temp.Insert(y);
            }
            while (!temp.IsEmpty())
                yesterday.Insert(temp.Remove());
            return price;
        }

        public static Queue<int> PriceRise(Queue<Update> qUpd, Queue<Update> yesterday)
        {
            Queue<Update> latest = LatestPrices(qUpd);
            Queue<int> res = new Queue<int>();
            while (!latest.IsEmpty())
            {
                Update u = latest.Remove();
                if (u.GetPrice() > PriceOf(yesterday, u.GetProduct()))
                    res.Insert(u.GetProduct());
            }
            return res;
        }`,
      lib: UPDATE, quiet: ["GetProduct", "GetPrice", "SetPrice"],
      run: updates("qUpd", [[1, 4], [2, 7], [1, 9]]) + updates("yesterday", [[1, 5], [2, 7]]) + "Console.WriteLine(PriceRise(qUpd, yesterday));",
      given: "`qUpd` فيه `(1,4), (2,7), (1,9)`، و `yesterday` فيه `(1,5), (2,7)`. نستدعي `PriceRise`.", max: 150,
    },
    after: [
      { kind: "queue", label: "البند أ: الدَّوْر المُعاد", items: ["(215,44)", "(308,12)", "(122,9)"] },
      { kind: "queue", label: "البند ب: الدَّوْر المُعاد", items: [101, 103] },
      { kind: "queue", label: "`yesterday` كما كان", items: pairs(YESTERDAY) },
    ],
    tests: [
      { given: "مثال البند ب", run: rise(DAY, YESTERDAY), out: "[101,103]\n[(101,30),(102,12),(103,45),(104,8)]" },
      { given: "`LatestPrices` على دَوْر فارغ", run: latest([]), out: "[]" },
      { given: "`LatestPrices`، كل التحديثات لمنتَج واحد", run: latest([[7, 3], [7, 9], [7, 5]]), out: "[(7,5)]" },
      { given: "السعر الساري يساوي سعر أمس: ليس ارتفاعًا", run: rise([[1, 9], [1, 5]], [[1, 5]]), out: "[]\n[(1,5)]" },
      { given: "السعر نزل ثم ارتفع فوق سعر أمس", run: rise([[1, 2], [1, 8]], [[2, 4], [1, 5]]), out: "[1]\n[(2,4),(1,5)]" },
      { given: "لا تحديثات اليوم", run: rise([], [[1, 5]]), out: "[]\n[(1,5)]" },
    ],
    mistakes: [
      "ترك السعر الأوّل عندما نجد المنتَج في الدَّوْر الجديد: نحصل على أبكر سعر، وليس على السعر الساري.",
      "الخروج من البحث لحظة إيجاد المنتَج: القيم التي بقيت في الدَّوْر لا تُنقل، فتضيع أو يتغيّر ترتيبها.",
      "البحث في `yesterday` بلا إعادة قيمه: المنتَج التالي يبحث في دَوْر فارغ.",
      "إدخال رمز المنتَج عندما يتساوى السعران: المطلوب سعر أعلى.",
      "كتابة نجاعة البند ب بحرف `n` وحده: في السؤال دَوْران بطولين مختلفين، ويجب أن يظهر `m` أيضًا.",
    ],
    alternative: {
      why: "في البند أ يمكن أن نسأل سؤالًا آخر: هل يوجد في باقي `qUpd` تحديث لنفس المنتَج؟ إذا لم يوجد، فهذا هو التحديث الأخير ونُدخله. لا نغيّر أي سعر. النجاعة `O(n²)`، و `n` هو عدد التحديثات.",
      code: `
        public static Queue<Update> LatestPrices(Queue<Update> qUpd)
        {
            Queue<Update> res = new Queue<Update>();
            while (!qUpd.IsEmpty())
            {
                Update u = qUpd.Remove();
                Queue<Update> rest = new Queue<Update>();
                bool later = false;
                while (!qUpd.IsEmpty())
                {
                    Update x = qUpd.Remove();
                    if (x.GetProduct() == u.GetProduct())
                        later = true;
                    rest.Insert(x);
                }
                if (!later)
                    res.Insert(u);
                qUpd = rest;
            }
            return res;
        }`,
      lib: UPDATE, run: updates("q", [[215, 40], [308, 12], [215, 36], [122, 9], [215, 44]]) + "Console.WriteLine(LatestPrices(q));", out: "[(308,12),(122,9),(215,44)]",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "من لم يصل إلى الرحلة؟",
      ask: "في مدخل الحافلة جهاز يقرأ بطاقات الطلاب. الدَّوْر `scans` فيه أرقام البطاقات التي قُرئت، وقد تظهر بطاقة أكثر من مرّة. الدَّوْر `list` فيه أرقام كل المسجّلين للرحلة، كل رقم مرّة واحدة. كل بطاقة قُرئت موجودة في `list`. اكتب عملية تُعيد دَوْرًا فيه أرقام المسجّلين الذين لم تُقرأ بطاقتهم. استعمل الدَّوْر فقط. ثم اكتب نجاعة العملية وعلّلها.",
      signature: "public static Queue<int> Missing(Queue<int> scans, Queue<int> list)",
      input: "دَوْران من أعداد صحيحة. قد يكون `scans` فارغًا.", output: "دَوْر جديد فيه أرقام الغائبين، بترتيب ظهورهم في `list`.", keep: true, keepNote: "هذا الشرط يخصّ الدَّوْرين.",
      figure: "المثال",
      before: [{ kind: "queue", label: "`scans`", items: [14, 11, 14, 17] }, { kind: "queue", label: "`list`", items: [11, 12, 14, 15, 17] }],
      after: [{ kind: "queue", label: "الدَّوْر المُعاد", items: [12, 15] }],
      hints: ["على أي دَوْر تمرّ من الخارج، وفي أي دَوْر تبحث؟ لأي رقم تريد جوابًا؟", "اكتب عملية مساعدة تفحص هل رقم موجود في دَوْر، وتترك الدَّوْر كما كان. لا تخرج منها قبل أن ينتهي المرور."],
      steps: [
        "`Exists(q, x)` تمرّ على كل الدَّوْر، وتحفظ في متغيّر هل وجدت `x`، ثم تُعيد القيم إلى مكانها.",
        "نمرّ على `list` وننقل قيمه إلى دَوْر مساعد. لكل رقم نسأل `Exists` هل هو في `scans`.",
        "إذا لم يوجد نُدخله إلى النتيجة. في النهاية نُعيد قيم `list`.",
      ],
      code: `
        static bool Exists(Queue<int> q, int x)
        {
            Queue<int> temp = new Queue<int>();
            bool found = false;
            while (!q.IsEmpty())
            {
                int v = q.Remove();
                if (v == x)
                    found = true;
                temp.Insert(v);
            }
            while (!temp.IsEmpty())
                q.Insert(temp.Remove());
            return found;
        }

        public static Queue<int> Missing(Queue<int> scans, Queue<int> list)
        {
            Queue<int> res = new Queue<int>();
            Queue<int> temp = new Queue<int>();
            while (!list.IsEmpty())
            {
                int id = list.Remove();
                if (!Exists(scans, id))
                    res.Insert(id);
                temp.Insert(id);
            }
            while (!temp.IsEmpty())
                list.Insert(temp.Remove());
            return res;
        }`,
      prove: { run: queueOf("scans", "int", [14, 11, 14, 17]) + "\n" + queueOf("list", "int", [11, 12, 14, 15, 17]) + "\nConsole.WriteLine(Missing(scans, list));\nConsole.WriteLine(scans);\nConsole.WriteLine(list);", out: "[12,15]\n[14,11,14,17]\n[11,12,14,15,17]" },
      efficiency: "`n` هو عدد القراءات في `scans`، و `m` هو عدد المسجّلين في `list`. لكل مسجّل نمرّ على كل `scans`: `O(n · m)`، إذا كان `scans` غير فارغ.",
      tests: [
        { given: "`scans` فارغ: الكل غائب", run: "Queue<int> scans = new Queue<int>();\n" + queueOf("list", "int", [5, 6]) + "\nConsole.WriteLine(Missing(scans, list));", out: "[5,6]" },
        { given: "لا يوجد غائب: `scans` فيه `6,5,6`، و `list` فيه `5,6`", run: queueOf("scans", "int", [6, 5, 6]) + "\n" + queueOf("list", "int", [5, 6]) + "\nConsole.WriteLine(Missing(scans, list));", out: "[]" },
        { given: "مسجّل واحد وغائب: `scans` فارغ، و `list` فيه `9`", run: "Queue<int> scans = new Queue<int>();\n" + queueOf("list", "int", [9]) + "\nConsole.WriteLine(Missing(scans, list));\nConsole.WriteLine(list);", out: "[9]\n[9]" },
      ],
      mistakes: [
        "كتابة `return true` داخل الحلقة في `Exists`: جزء من القيم يبقى في الدَّوْر المساعد ويضيع.",
        "المرور على `scans` من الخارج: نحصل على من وصل، وليس على من غاب.",
      ],
    }),
  },

  2: {
    topic: "سلسلتا حلقات متوازيتان: نصّ مكتوب كأحرف وتكرارات",
    skills: ["المرور على سلسلتين معًا", "إيجاد مكان بلا بناء النصّ", "مقارنة من الطرفين", "استعمال عملية داخل عملية"],
    level: "متقدّم",
    read: ["m03-l02-p01", "m03-l05-p01", "m03-l03-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم السلسلتين الواحدة تحت الأخرى. تحت كل حرف اكتب من أي مكان إلى أي مكان يظهر في النصّ. الأماكن تبدأ من 1."),
      FIG("المثال الأوّل: كل حرف وتحته عدد تكراراته", [
        { kind: "chain", label: "`chars`", items: ["k", "m", "k", "t"], pointers: [["chars", 0]] },
        { kind: "chain", label: "`counts`", items: [3, 1, 2, 2], pointers: [["counts", 0]] },
      ]),
    ],
    hints: [
      "أنت تبحث عن المكان `pos`. في التتابع الأوّل 3 أحرف. متى تعرف أن المكان ليس فيه؟",
      "إذا تركت تتابعًا كاملًا خلفك، فالمكان الذي تبحث عنه يقترب. كيف تغيّر `pos`؟ وأي مؤشّرين يتقدّمان معًا؟",
      "في البند ب تحتاج إلى طول النصّ أوّلًا. ثم اكتب على ورقة أزواج الأماكن التي تقارن بينها في نصّ طوله 5، وابحث عن العلاقة بين المكانين.",
    ],
    steps: [
      "نضع مؤشّرين مساعدين، واحدًا في كل سلسلة، ونتقدّم بهما معًا. هكذا لا تتغيّر السلسلتان.",
      "إذا كان `pos` أصغر من عدد التكرارات الحالي أو يساويه، فالحرف المطلوب هو الحرف الحالي.",
      "وإلا نطرح عدد التكرارات من `pos`، ونتقدّم إلى التتابع التالي.",
      "إذا انتهت السلسلتان، فالمكان أكبر من طول النصّ، ونُعيد `'#'`.",
      "في البند ب نحسب الطول `len`: مجموع الأعداد في `counts`.",
      "نقارن المكان `i` بالمكان `len + 1 - i`، من 1 حتى نصف الطول. عند أوّل اختلاف نُعيد `false`.",
    ],
    efficiency: "نسمّي عدد الحلقات في كل سلسلة `c`، وطول النصّ `L`. في `CharAt` مرور واحد على السلسلتين: `O(c)`. في `IsPalindrome` نستدعيها نحو `L` مرّات: `O(L · c)`. انتبه: `L` قد يكون أكبر بكثير من `c`.",
    trace: { run: palin("bcbb", [2, 1, 1, 1]), given: "`chars` هي `b, c, b, b`، و `counts` هي `2, 1, 1, 1`. النصّ هو `bbcbb`.", max: 150 },
    after: [
      { kind: "chain", label: "`chars` بعد العمليتين: كما كانت", items: ["k", "m", "k", "t"], pointers: [["chars", 0]] },
      { kind: "chain", label: "`counts` بعد العمليتين: كما كانت", items: [3, 1, 2, 2], pointers: [["counts", 0]] },
    ],
    tests: [
      { given: "`CharAt` في آخر مكان من التتابع الأوّل: `kmkt`، `3,1,2,2`، `pos = 3`", run: charAt("kmkt", [3, 1, 2, 2], 3), out: "k" },
      { given: "`CharAt` بعد نهاية النصّ بمكان واحد: `pos = 9`", run: charAt("kmkt", [3, 1, 2, 2], 9), out: "#" },
      { given: "نصّ من حرف واحد: `a`، `1`", run: palin("a", [1]), out: "True" },
      { given: "تتابع واحد طويل: `z`، `6`", run: palin("z", [6]), out: "True" },
      { given: "طول زوجيّ: `aba`، `1,2,1`", run: palin("aba", [1, 2, 1]), out: "True" },
      { given: "الأحرف متماثلة والتكرارات لا: `aba`، `1,1,2`", run: palin("aba", [1, 1, 2]), out: "False" },
    ],
    mistakes: [
      "كتابة `<` بدل `<=`: آخر حرف في كل تتابع يُعاد خطأً كأنه الحرف التالي.",
      "تقديم مؤشّر واحد فقط: الحرف وعدد التكرارات لا يعودان من نفس التتابع.",
      "مقارنة الحلقات بدل أحرف النصّ: `b, c, b, b` ليست متماثلة، لكن النصّ `bbcbb` باليندروم.",
      "استعمال `len - i` بدل `len + 1 - i`: الأماكن تبدأ من 1، فنقارن الحرف الأوّل بالحرف قبل الأخير.",
      "بناء النصّ كاملًا في متغيّر: السؤال يمنع ذلك.",
    ],
    alternative: {
      why: "حل أسرع للبند ب: ندمج التتابعات المتجاورة التي لها نفس الحرف، ونُدخل كل تتابع إلى دَوْر وإلى راصّة. الدَّوْر يعطي التتابعات من البداية، والراصّة من النهاية. النجاعة `O(c)`، و `c` هو عدد الحلقات، مهما كانت التكرارات كبيرة.",
      code: `
        public static bool IsPalindrome(Node<char> chars, Node<int> counts)
        {
            Queue<char> qc = new Queue<char>();
            Queue<int> qn = new Queue<int>();
            Stack<char> sc = new Stack<char>();
            Stack<int> sn = new Stack<int>();
            Node<char> c = chars;
            Node<int> n = counts;
            while (c != null)
            {
                char ch = c.GetValue();
                int sum = 0;
                while (c != null && c.GetValue() == ch)    // تتابعات متجاورة لنفس الحرف
                {
                    sum += n.GetValue();
                    c = c.GetNext();
                    n = n.GetNext();
                }
                qc.Insert(ch);
                qn.Insert(sum);
                sc.Push(ch);
                sn.Push(sum);
            }
            while (!qc.IsEmpty())
            {
                if (qc.Remove() != sc.Pop() || qn.Remove() != sn.Pop())
                    return false;
            }
            return true;
        }`,
      run: runs("a", "bcbb", [2, 1, 1, 1]) + "Console.WriteLine(IsPalindrome(aChars, aCounts));\n" + runs("b", "kmkt", [3, 1, 2, 2]) + "Console.WriteLine(IsPalindrome(bChars, bCounts));\n" + runs("d", "aba", [1000, 1, 999]) + "Console.WriteLine(IsPalindrome(dChars, dCounts));",
      out: "True\nFalse\nFalse",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "نفس الصفّ في الصورة؟",
      ask: "صفّ في صورة بالأبيض والأسود محفوظ في سلسلتين: `colors` فيها لون كل مقطع، `W` أو `B`، و `counts` فيها عدد النقاط في المقطع. يمكن أن يكون مقطعان متجاوران بنفس اللون. اكتب عملية تفحص هل يصف زوجان من السلاسل نفس الصفّ. لا تبنِ الصفّ نفسه، ولا تغيّر السلاسل.",
      signature: "public static bool SameRow(Node<char> colors1, Node<int> counts1, Node<char> colors2, Node<int> counts2)",
      input: "زوجان من السلاسل، ليست فارغة. في كل زوج عدد الحلقات متساوٍ، وكل الأعداد أكبر من 0.", output: "`true` إذا كان الصفّان متساويين نقطة نقطة، وإلا `false`.", keep: true,
      figure: "المثال: الزوجان يصفان نفس الصفّ، WWWBB",
      before: [
        { kind: "chain", label: "الزوج الأوّل: الألوان", items: ["W", "B"] }, { kind: "chain", label: "الزوج الأوّل: الأعداد", items: [3, 2] },
        { kind: "chain", label: "الزوج الثاني: الألوان", items: ["W", "W", "B"] }, { kind: "chain", label: "الزوج الثاني: الأعداد", items: [1, 2, 2] },
      ],
      hints: ["المقطع الأوّل في الزوج الأوّل هو 3 نقاط، وفي الزوج الثاني نقطة واحدة. كم نقطة يمكن أن تقارن دفعة واحدة؟", "احفظ لكل صفّ كم نقطة بقيت في المقطع الحالي. تقدّم فقط في الصفّ الذي انتهى مقطعه."],
      steps: [
        "`r1` و `r2` هما عدد النقاط الباقية في المقطع الحالي في كل صفّ.",
        "إذا اختلف اللونان نُعيد `false`. وإلا نتقدّم في الصفّين معًا بعدد النقاط الأصغر بين `r1` و `r2`.",
        "الصفّ الذي وصل باقيه إلى 0 ينتقل إلى المقطع التالي، في السلسلتين معًا.",
        "الصفّان متساويان فقط إذا انتهيا معًا.",
      ],
      code: `
        public static bool SameRow(Node<char> colors1, Node<int> counts1, Node<char> colors2, Node<int> counts2)
        {
            Node<char> c1 = colors1, c2 = colors2;
            Node<int> n1 = counts1, n2 = counts2;
            int r1 = n1.GetValue(), r2 = n2.GetValue();
            while (c1 != null && c2 != null)
            {
                if (c1.GetValue() != c2.GetValue())
                    return false;
                int step = Math.Min(r1, r2);
                r1 -= step;
                r2 -= step;
                if (r1 == 0)
                {
                    c1 = c1.GetNext();
                    n1 = n1.GetNext();
                    if (n1 != null)
                        r1 = n1.GetValue();
                }
                if (r2 == 0)
                {
                    c2 = c2.GetNext();
                    n2 = n2.GetNext();
                    if (n2 != null)
                        r2 = n2.GetValue();
                }
            }
            return c1 == null && c2 == null;
        }`,
      prove: { run: same("WB", [3, 2], "WWB", [1, 2, 2]), out: "True" },
      efficiency: "`a` هو عدد المقاطع في الصفّ الأوّل، و `b` في الصفّ الثاني. في كل دورة ينتهي مقطع واحد على الأقل: `O(a + b)`، مهما كان عدد النقاط.",
      tests: [
        { given: "نفس الألوان، والصفّ الثاني أطول: `W` بعدد 3، و `W` بعدد 4", run: same("W", [3], "W", [4]), out: "False" },
        { given: "لون مختلف في النقطة الأخيرة: `WB` مع `2,1`، و `W` مع `3`", run: same("WB", [2, 1], "W", [3]), out: "False" },
        { given: "مقطع كبير مقسّم: `B` مع `1000`، و `BBB` مع `400,500,100`", run: same("B", [1000], "BBB", [400, 500, 100]), out: "True" },
        { given: "الصفّ الثاني ينتهي قبل الأوّل: `WB` مع `2,2`، و `W` مع `2`", run: same("WB", [2, 2], "W", [2]), out: "False" },
      ],
      mistakes: [
        "مقارنة الحلقات واحدة مقابل واحدة: مقطع من 3 نقاط يمكن أن يُكتب كمقطعين، 1 و 2.",
        "إعادة `true` عندما ينتهي أحد الصفّين: الآخر قد يكون أطول.",
      ],
    }),
  },

  3: {
    topic: "شجرة ثنائيّة: عدّ المسارات من الجذر إلى ورقة بمجموع معطى",
    skills: ["عملية تراجعية تحمل الباقي", "شرط التوقّف في الورقة", "جمع نتائج الابنين", "التعامل مع قيم سالبة وصفر"],
    level: "متوسط",
    read: ["m06-l03-p01", "m06-l07-p03", "m01-l01-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("في الجدول تظهر نفس القيمة في أكثر من عقدة، لذلك الرسم أوضح. مرّ بإصبعك من الجذر حتى تصل إلى ورقة، واجمع القيم في الطريق."),
      FIG("الشجرتان في السؤال", [
        { kind: "tree", label: "الشجرة الأولى، جذرها 5", tree: TREE1, pointers: [["tree", ""]] },
        { kind: "tree", label: "الشجرة الثانية، جذرها 2", tree: TREE2, pointers: [["tree", ""]] },
      ]),
    ],
    hints: [
      "أين يجوز أن ينتهي المسار؟ في أي عقدة فقط تستطيع أن تقرّر هل المسار يُحسب؟",
      "قف على الجذر وانسَ باقي الشجرة. إذا كان المطلوب مجموعًا معيّنًا، وقيمة الجذر معروفة، ماذا بقي على باقي المسار أن يجمع؟",
      "كل ابن يُعيد عددًا من المسارات. ماذا تفعل بالعددين؟ وماذا تفعل عندما يكون للعقدة ابن وحيد؟",
    ],
    steps: [
      "إذا كانت العقدة ورقة، انتهى المسار: نُعيد 1 إذا كانت قيمتها تساوي `sum`، وإلا 0.",
      "إذا لم تكن ورقة نطرح قيمتها من `sum`، ونحفظ الباقي في `rest`.",
      "نستدعي العملية مع `rest` لكل ابن موجود فقط.",
      "نجمع عدد المسارات من الابنين ونُعيده.",
      "لا نتوقّف قبل الورقة: عدد سالب يمكن أن يُصغّر المجموع بعد أن كبر. وإذا وصل المجموع إلى `sum` في عقدة ليست ورقة، يجب أن نُكمل حتى الورقة.",
    ],
    efficiency: "نسمّي عدد العُقد `n`. نصل إلى كل عقدة مرّة واحدة، وفي كل عقدة عمل ثابت: `O(n)`.",
    trace: { run: count(TREE2, 1), given: "الشجرة الثانية في السؤال، مع `sum = 1`.", max: 150 },
    after: [{ kind: "tree", label: "الشجرة لم تتغيّر. المسار الذي مجموعه 1 ملوّن", tree: TREE2, hi: ["", "L", "LL"] }],
    tests: [
      { given: "الشجرة الأولى، `sum = 12`", run: count(TREE1, 12), out: "3" },
      { given: "عقدة واحدة قيمتها 7، `sum = 5`", run: count(7, 5), out: "0" },
      { given: "الجذر 5 وابن أيمن فقط قيمته 2، `sum = 5`: الجذر ليس ورقة", run: count([5, null, 2], 5), out: "0" },
      { given: "الجذر 4 وتحته 0 وتحته 0، `sum = 4`: نُكمل مع الأصفار", run: count([4, [0, 0, null], null], 4), out: "1" },
      { given: "مجموع سالب: الجذر `-3` وابناه `-2` و 1، `sum = -5`", run: count([-3, -2, 1], -5), out: "1" },
    ],
    mistakes: [
      "إعادة 1 عندما نصل إلى `null` والباقي 0: كل ورقة تُحسب مرّتين، وعقدة لها ابن وحيد تُحسب خطأً كنهاية مسار.",
      "التوقّف لحظة وصول المجموع إلى `sum`: المسار قد ينتهي في عقدة ليست ورقة.",
      "التوقّف عندما يصبح الباقي سالبًا: في الشجرة قد توجد أعداد سالبة تُصلح المجموع.",
      "استدعاء `IsLeaf` مع ابن غير موجود: العملية لا تقبل `null`، والبرنامج يتوقّف بخطأ.",
    ],
    alternative: {
      why: "بدل أن ننقل الباقي، ننقل المجموع حتى الآن. عملية مساعدة تتلقّى المجموع `before` الذي جمعناه قبل العقدة، وتقارنه مع `sum` في الورقة. النجاعة نفسها: `O(n)`.",
      code: `
        static int Count(BinNode<int> t, int before, int sum)
        {
            if (t == null)
                return 0;                       // لا يوجد ابن: لا يوجد مسار من هنا
            int now = before + t.GetValue();
            if (!t.HasLeft() && !t.HasRight())
            {
                if (now == sum)
                    return 1;
                return 0;
            }
            return Count(t.GetLeft(), now, sum) + Count(t.GetRight(), now, sum);
        }

        public static int CountPaths(BinNode<int> tree, int sum)
        {
            return Count(tree, 0, sum);
        }`,
      run: treeOf("a", TREE1) + "\nConsole.WriteLine(CountPaths(a, 12));\nConsole.WriteLine(CountPaths(a, 9));\n" + treeOf("b", TREE2) + "\nConsole.WriteLine(CountPaths(b, 1));", out: "3\n0\n1",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "لعبة بلا خسارة",
      ask: "لعبة مغامرات مرسومة كشجرة ثنائيّة. اللاعب يبدأ في الجذر ومعه `points` نقاط، وفي كل عقدة يختار ابنًا، وتنتهي اللعبة في ورقة. قيمة العقدة تُضاف إلى نقاطه، وقيمة سالبة تُنقصها. إذا أصبح عدد النقاط سالبًا في أي عقدة، يخسر اللاعب فورًا. اكتب عملية تُعيد عدد المسارات التي يصل فيها اللاعب إلى ورقة بلا خسارة.",
      signature: "public static int SafeGames(BinNode<int> t, int points)",
      input: "شجرة ثنائيّة `t` من أعداد صحيحة، ليست فارغة، وعدد `points` ليس سالبًا.", output: "عدد المسارات من الجذر إلى ورقة التي لا يصبح فيها عدد النقاط سالبًا.", keep: true,
      figure: "المثال: مع `points = 2` يوجد مسار واحد بلا خسارة",
      before: [{ kind: "tree", label: "المسار: 3 ثم `-4` ثم 0", tree: [3, [-4, 0, -2], [-6, 9, null]], hi: ["", "L", "LL"] }],
      hints: ["كم نقطة مع اللاعب بعد العقدة الحاليّة؟ أي عدد تنقل إلى الابن؟", "اللاعب خسر في عقدة ليست ورقة. هل يمكن أن يُحسب مسار يمرّ منها؟ ماذا تُعيد العملية هناك؟"],
      steps: [
        "نُضيف قيمة العقدة إلى `points`. إذا أصبح العدد سالبًا نُعيد 0: كل المسارات من هنا خاسرة.",
        "إذا وصلنا إلى ورقة بلا خسارة نُعيد 1.",
        "وإلا نجمع عدد المسارات من كل ابن موجود، مع عدد النقاط الجديد.",
        "في المثال: 5 نقاط بعد الجذر. بعد `-4` تبقى نقطة واحدة: مع الورقة 0 لا يخسر اللاعب، ومع الورقة `-2` يخسر. بعد `-6` يخسر فورًا، فلا يصل إلى 9.",
      ],
      code: `
        public static int SafeGames(BinNode<int> t, int points)
        {
            points += t.GetValue();
            if (points < 0)
                return 0;
            if (!t.HasLeft() && !t.HasRight())
                return 1;
            int count = 0;
            if (t.HasLeft())
                count += SafeGames(t.GetLeft(), points);
            if (t.HasRight())
                count += SafeGames(t.GetRight(), points);
            return count;
        }`,
      prove: { run: alive([3, [-4, 0, -2], [-6, 9, null]], 2), out: "1" },
      efficiency: "`n` هو عدد العُقد. نصل إلى كل عقدة مرّة واحدة على الأكثر، وفيها عمل ثابت: `O(n)`.",
      tests: [
        { given: "عقدة واحدة: `-6`، مع `points = 6`: العدد 0 ليس خسارة", run: alive(-6, 6), out: "1" },
        { given: "عقدة واحدة: `-6`، مع `points = 5`", run: alive(-6, 5), out: "0" },
        { given: "الجذر `-5` وتحته 9، مع `points = 4`: الربح بعد الخسارة لا يساعد", run: alive([-5, 9, null], 4), out: "0" },
        { given: "الجذر 1 وابناه 0 و 2، مع `points = 0`", run: alive([1, 0, 2], 0), out: "2" },
      ],
      mistakes: [
        "فحص عدد النقاط في الورقة فقط: مسار أصبح سالبًا ثم كبر يُحسب خطأً.",
        "إعادة 1 عند `null`: عقدة لها ابن وحيد تُحسب كأن اللعبة انتهت فيها.",
      ],
    }),
  },
};
