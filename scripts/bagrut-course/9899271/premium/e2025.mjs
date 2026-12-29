// DS4 — the layer of «بجروت صيف 2025» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, FIG, EXERCISE, queueOf, chainOf, treeOf } from "../../../ds-course/dsl.mjs";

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
const CONTAINS = `
public static bool Contains(Node<int> lst, int x)
{
    while (lst != null)
    {
        if (lst.GetValue() == x)
            return true;
        lst = lst.GetNext();
    }
    return false;
}`;
const SIZE = `
static int Size(Queue<int> q)
{
    Queue<int> temp = new Queue<int>();
    int count = 0;
    while (!q.IsEmpty())
    {
        temp.Insert(q.Remove());
        count++;
    }
    while (!temp.IsEmpty())
        q.Insert(temp.Remove());
    return count;
}`;
const line = what => `\nConsole.WriteLine(${what});`;
const chains = (a, b) => chainOf("lst1", "int", a) + "\n" + chainOf("lst2", "int", b);
const queues = (a, b) => queueOf("q1", "int", a) + "\n" + queueOf("q2", "int", b);

const L1 = [5, 2, 2, 4], L2 = [3, 4, 7];
const E1 = [2, 5, 4, 4, 7, 2, 6], E2 = [2, 6, 7, 1, 4, 2, 1, 8, 1];
const TREE = [50, [20, [10, 15, null], [15, 10, 5]], [25, null, 15]];
const ODD = [20, [6, 2, 3], [9, [8, 1, null], null]];

const SECRET = `
        public static int Secret(BinNode<int> root, int x)
        {
            if (!Sod(root, x))
                return 0;
            if ((root.GetLeft() != null && root.GetLeft().GetValue() == x) ||
                (root.GetRight() != null && root.GetRight().GetValue() == x))
            {
                return root.GetValue() + Secret(root.GetLeft(), x) +
                                         Secret(root.GetRight(), x);
            }
            return Secret(root.GetLeft(), x) + Secret(root.GetRight(), x);
        }`;
const SOD = `
public static bool Sod(BinNode<int> root, int num)
{
    if (root == null)
        return false;
    if (root.GetValue() == num)
        return true;
    return Sod(root.GetLeft(), num) || Sod(root.GetRight(), num);
}`;

export default {
  1: {
    topic: "بناء سلسلة جديدة من سلسلتين: اتّحاد وتقاطع",
    skills: ["البحث عن قيمة في سلسلة", "بناء سلسلة جديدة", "منع تكرار القيم", "الحفاظ على السلسلتين الأصليتين"],
    level: "متوسط",
    read: ["m03-l07-p03", "m03-l05-p02", "m03-l03-p02"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم القائمتين كسلسلتي حلقات. مرّ عليهما بإصبعك، وابنِ القائمة الجديدة على جانب الصفحة بحلقات جديدة. عند كل عدد اسأل: هل أكتبه أم لا؟ ولماذا؟"),
      FIG("القائمتان في مثال السؤال", [{ kind: "chain", label: "`lst1`", items: L1, pointers: [["lst1", 0]] }, { kind: "chain", label: "`lst2`", items: L2, pointers: [["lst2", 0]] }]),
    ],
    hints: [
      "في البندين تسأل السؤال نفسه مرات كثيرة عن عدد وعن سلسلة. ما هو هذا السؤال؟ اكتبه كعملية مساعدة.",
      "قبل أن تضيف عددًا، في أيّ سلسلة يجب أن تبحث عنه في البند أ؟ وفي أيّ سلسلتين في البند ب؟",
      "احفظ مؤشّرين إلى القائمة الجديدة: إلى أولها لكي تُعيدها، وإلى آخرها لكي تضيف. انتبه لأول حلقة: عندها لا يوجد «آخر» بعد.",
    ],
    steps: [
      "نكتب عملية مساعدة `Contains`: هل العدد `x` موجود في السلسلة؟",
      "**أ.** نمرّ على `lst1` ثم على `lst2`. في الحل وضعنا بداية السلسلتين في مصفوفة، لكي نكتب المرور مرة واحدة.",
      "إذا لم يكن العدد في القائمة الجديدة، ننشئ له حلقة جديدة ونضيفها في النهاية.",
      "المؤشّر `first` يحفظ البداية، والمؤشّر `last` يحفظ الحلقة الأخيرة.",
      "**ب.** نمرّ على `lst1`. نضيف العدد إذا كان في `lst2` ولم يدخل القائمة الجديدة بعد.",
      "إذا لم نُضف شيئًا، يبقى `first` هو `null`. هذه هي القائمة الفارغة.",
    ],
    efficiency: "`n` و `m` هما طولا `lst1` و `lst2`. في `CreateUnion` نمرّ على `n + m` أعداد، ولكل عدد نبحث في القائمة الجديدة. أسوأ حالة: كل الأعداد مختلفة، وعندها `O((n + m)²)`. في `Intersection` نبحث لكل عدد من `lst1` في `lst2` وفي القائمة الجديدة، وهي ليست أطول من `lst2`: المجموع `O(n · m)`، عندما `lst2` ليست فارغة.",
    trace: {
      quiet: ["Contains", "Show"], run: chains([5, 2, 2, 4], [4, 2, 7]) + "\nNode<int> result = Intersection(lst1, lst2);" + line("Show(result)"),
      given: "`lst1 = 5 → 2 → 2 → 4` و `lst2 = 4 → 2 → 7`. نرى إضافة الحلقة الأولى، ثم رفض التكرار، ثم إضافة حلقة في النهاية.", max: 150,
    },
    after: [
      { kind: "chain", label: "ما تُعيده `CreateUnion(lst1, lst2)`: حلقات جديدة", items: [5, 2, 4, 3, 7], pointers: [["lst3", 0]] },
      { kind: "chain", label: "`lst1` كما كانت", items: L1, pointers: [["lst1", 0]] },
      { kind: "chain", label: "`lst2` كما كانت", items: L2, pointers: [["lst2", 0]] },
    ],
    tests: [
      { given: "لا عدد مشترك: `1, 2` و `3`", run: chains([1, 2], [3]) + line("Show(Intersection(lst1, lst2))"), out: "null" },
      { given: "`CreateUnion` و `lst1` فارغة، و `lst2` فيها تكرار", run: "Node<int> lst1 = null;\n" + chainOf("lst2", "int", [3, 3, 8]) + line("Show(CreateUnion(lst1, lst2))"), out: "3 → 8 → null" },
      { given: "القائمتان فارغتان: `CreateUnion`", run: "Node<int> lst1 = null;\nNode<int> lst2 = null;" + line("Show(CreateUnion(lst1, lst2))"), out: "null" },
      { given: "التكرار في القائمتين: `6, 6` و `6, 6`، العمليتان", run: chains([6, 6], [6, 6]) + line("Show(CreateUnion(lst1, lst2))") + line("Show(Intersection(lst1, lst2))"), out: "6 → null\n6 → null" },
      { given: "`lst1` بعد `CreateUnion` في مثال السؤال: لا تتغيّر", run: chains(L1, L2) + "\nCreateUnion(lst1, lst2);" + line("Show(lst1)"), out: "5 → 2 → 2 → 4 → null" },
    ],
    mistakes: [
      "ربط آخر حلقة في `lst1` ببداية `lst2` بأمر `SetNext`: السلسلة الأصلية تتغيّر، ولا تنشأ قائمة جديدة.",
      "البحث عن التكرار في `lst2` فقط: عدد يظهر مرتين داخل `lst1` نفسها يدخل مرتين.",
      "حفظ مؤشّر واحد فقط يتقدّم مع الإضافة: في النهاية يشير إلى الحلقة الأخيرة، فتُعيد العملية حلقة واحدة.",
      "استدعاء `last.SetNext(node)` أيضًا للحلقة الأولى: `last` هو `null`، والبرنامج يتوقّف بخطأ.",
    ],
    alternative: {
      why: "الترتيب في القائمة الجديدة لا يهمّ. لذلك نضيف كل حلقة في البداية، ولا نحتاج إلى مؤشّر `last` ولا إلى حالة خاصة للحلقة الأولى. العملية المساعدة `AddNew` تضيف العدد فقط إذا لم يكن موجودًا.",
      code: `
        public static Node<int> AddNew(Node<int> lst, int x)
        {
            if (Contains(lst, x))
                return lst;
            return new Node<int>(x, lst);
        }

        public static Node<int> CreateUnion(Node<int> lst1, Node<int> lst2)
        {
            Node<int> result = null;
            for (Node<int> p = lst1; p != null; p = p.GetNext())
                result = AddNew(result, p.GetValue());
            for (Node<int> p = lst2; p != null; p = p.GetNext())
                result = AddNew(result, p.GetValue());
            return result;
        }`,
      lib: [CONTAINS, SHOW], run: chains(L1, L2) + line("Show(CreateUnion(lst1, lst2))"), out: "7 → 3 → 4 → 2 → 5 → null",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "نتائج التصويت",
      ask: "في مسابقة صوّت الطلاب، وكل حلقة في السلسلة `votes` هي رقم المشترك الذي حصل على صوت. اكتب عملية تُعيد سلسلة جديدة بأرقام المشتركين الذين حصلوا على `k` أصوات على الأقلّ. كل مشترك يظهر مرة واحدة، بحسب ترتيب ظهوره الأول في `votes`.",
      signature: "public static Node<int> Winners(Node<int> votes, int k)",
      input: "سلسلة أعداد `votes`، وقد تكون فارغة، وعدد `k` أكبر من 0.", output: "سلسلة جديدة بأرقام المشتركين، أو `null` إذا لم يوجد أحد.", keep: true,
      before: [{ kind: "chain", label: "`votes`، والعدد `k = 2`", items: [4, 9, 4, 6, 9, 4] }],
      after: [{ kind: "chain", label: "الجواب: المشترك 4 حصل على ثلاثة أصوات، والمشترك 9 على صوتين", items: [4, 9] }],
      hints: ["ما السؤالان اللذان تسألهما عن كل حلقة قبل أن تضيف رقمها؟", "اكتب عمليتين مساعدتين: واحدة تعدّ كم مرة يظهر عدد، وواحدة تفحص هل هو موجود."],
      steps: ["`Count` تعدّ كم مرة يظهر رقم في السلسلة، و `Contains` تفحص هل الرقم موجود.", "نمرّ على `votes`. نضيف الرقم إذا كان عدد أصواته `k` على الأقلّ ولم يدخل بعد.", "الترتيب مهمّ هنا، لذلك نضيف في النهاية بواسطة `last`."],
      code: `
        public static int Count(Node<int> lst, int x)
        {
            int count = 0;
            while (lst != null)
            {
                if (lst.GetValue() == x)
                    count++;
                lst = lst.GetNext();
            }
            return count;
        }

        public static bool Contains(Node<int> lst, int x)
        {
            return Count(lst, x) > 0;
        }

        public static Node<int> Winners(Node<int> votes, int k)
        {
            Node<int> first = null, last = null;
            Node<int> p = votes;
            while (p != null)
            {
                int x = p.GetValue();
                if (Count(votes, x) >= k && !Contains(first, x))
                {
                    Node<int> node = new Node<int>(x);
                    if (first == null)
                        first = node;
                    else
                        last.SetNext(node);
                    last = node;
                }
                p = p.GetNext();
            }
            return first;
        }`,
      prove: { lib: SHOW, run: chainOf("votes", "int", [4, 9, 4, 6, 9, 4]) + line("Show(Winners(votes, 2))"), out: "4 → 9 → null" },
      efficiency: "`O(n²)`، و `n` هو عدد الأصوات: لكل حلقة نمرّ على `votes` كلها، وعلى سلسلة الجواب إذا لزم.",
      lib: SHOW,
      tests: [
        { given: "`k = 1`: كل مشترك مرة واحدة", run: chainOf("votes", "int", [4, 9, 4, 6]) + line("Show(Winners(votes, 1))"), out: "4 → 9 → 6 → null" },
        { given: "`k` أكبر من كل عدد أصوات", run: chainOf("votes", "int", [4, 9, 4]) + line("Show(Winners(votes, 3))"), out: "null" },
        { given: "سلسلة فارغة", run: "Node<int> votes = null;" + line("Show(Winners(votes, 1))"), out: "null" },
      ],
      mistakes: ["نسيان الفحص `!Contains(first, x)`: المشترك 4 يدخل الجواب ثلاث مرات.", "الإضافة في البداية: الترتيب ينعكس، وهنا الترتيب مطلوب."],
    }),
  },
  2: {
    topic: "مقارنة نهاية دور ببداية دور آخر، مع الحفاظ على الدورين",
    skills: ["المرور على دور مع الحفاظ عليه", "المرور على دورين معًا", "إيجاد القيمة الأكبر التي تحقّق شرطًا"],
    level: "متقدّم",
    read: ["m05-l02-p01", "m05-l90-p91", "m05-l06-p03"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم `q1` في سطر. ارسم `q2` في السطر الذي تحته، وأزحه حتى يقف أول حدوده تحت الحدود الأخيرة في `q1`. غيّر الإزاحة، وقارن كل حدّ بالحدّ الذي تحته."),
      FIG("الدوران في مثال السؤال", [{ kind: "queue", label: "`q1`", items: E1 }, { kind: "queue", label: "`q2`", items: E2 }]),
    ],
    hints: [
      "أنت تُخرج حدود `q1` واحدًا واحدًا. ما المعلومة التي تنقصك لتعرف أنك وصلت إلى الحدود التي تجب مقارنتها؟",
      "متى يجب أن يخرج حدّ من `q2`، ومتى يجب أن ينتظر؟ وبعد المقارنة، ماذا بقي في كل دور؟",
      "لا تخرج من العملية عند أول اختلاف: احفظ النتيجة في متغيّر بولياني، وأكمل حتى يعود الدوران كما كانا. في البند ب فكّر أيّ اتجاه للبحث يعطيك الأكبر أولًا.",
    ],
    steps: [
      "نكتب عملية مساعدة `Size` تُعيد طول الدور وتحافظ عليه.",
      "**أ.** نحسب طول `q1` في `len`. الحدود الأخيرة هي في الأماكن الأكبر من `len - M`.",
      "ننقل حدود `q1` إلى `temp1` ونعدّ الأماكن. عند كل حدّ من الحدود الأخيرة نُخرج الحدّ التالي من `q2` إلى `temp2` ونقارن.",
      "ننقل باقي `q2` إلى `temp2`، فيكون فيه كل `q2` بترتيبه.",
      "نُعيد الدورين المساعدين إلى `q1` و `q2`، وبعد ذلك فقط نُعيد النتيجة.",
      "**ب.** نجرّب `M` من طول الدور الأقصر نزولًا إلى 1. أول `M` ينجح هو الأكبر. إذا لم ينجح شيء نُعيد 0.",
    ],
    efficiency: "`a` و `b` هما طولا `q1` و `q2`. في `IsMConnect` نمرّ على كل دور عددًا ثابتًا من المرات: `O(a + b)`. تستدعيها `MaxConnect` لكل `M` من طول الدور الأقصر حتى 1: `O(min(a, b) · (a + b))`. إذا كان الطولان `n` فهذا `O(n²)`.",
    trace: {
      quiet: ["Size"], run: queues([5, 2, 6], [2, 6, 7]) + line("IsMConnect(q1, q2, 2)"), given: "`q1 = [5,2,6]` و `q2 = [2,6,7]` و `M = 2`.", max: 150,
    },
    after: [{ kind: "queue", label: "`q1` بعد العملية: كما كان", items: E1 }, { kind: "queue", label: "`q2` بعد العملية: كما كان", items: E2 }],
    tests: [
      { given: "`M` يساوي طول الدورين، والدوران متساويان", run: queues([3, 1], [3, 1]) + line("IsMConnect(q1, q2, 2)") + line("MaxConnect(q1, q2)"), out: "True\n2" },
      { given: "القيم نفسها بترتيب مختلف: `[1,2]` و `[2,1]`، `M = 2`", run: queues([1, 2], [2, 1]) + line("IsMConnect(q1, q2, 2)"), out: "False" },
      { given: "الدوران بعد نتيجة `false`: لا يتغيّران", run: queues([4, 8, 9], [8, 5]) + line("IsMConnect(q1, q2, 2)") + line("q1") + line("q2"), out: "False\n[4,8,9]\n[8,5]" },
      { given: "`q1` أقصر من `q2`: `[7]` و `[7,7,2]`", run: queues([7], [7, 7, 2]) + line("MaxConnect(q1, q2)"), out: "1" },
      { given: "دور فارغ: `MaxConnect`", run: "Queue<int> q1 = new Queue<int>();\n" + queueOf("q2", "int", [4, 5]) + line("MaxConnect(q1, q2)"), out: "0" },
    ],
    mistakes: [
      "كتابة `return false` عند أول اختلاف: الحدود التي خرجت تبقى في الدورين المساعدين، والدوران الأصليان ينقصان.",
      "إعادة الحدود إلى `q2` قبل نقل الباقي منه: الحدود التي قارنّاها تدخل بعد الباقي، فيتغيّر الترتيب.",
      "استعمال راصّة مساعدة: الحدود ترجع بترتيب معكوس.",
      "البحث في `MaxConnect` من 1 إلى أعلى والتوقّف عند أول `M` ينجح: هذا هو الأصغر وليس الأكبر.",
    ],
    alternative: {
      why: "نعمل بلا دورين مساعدين. إذا أخرجنا حدًّا وأدخلناه فورًا إلى نهاية الدور نفسه، فبعد عدد مرات يساوي طول الدور يعود الدور كما كان. ندوّر `q1` حتى تصل الحدود الأخيرة إلى الرأس، ثم نقارن.",
      code: `
        static bool IsMConnectRotate(Queue<int> q1, Queue<int> q2, int M)
        {
            int len1 = Size(q1), len2 = Size(q2);
            bool ok = true;
            for (int i = 0; i < len1 - M; i++)
                q1.Insert(q1.Remove());
            for (int i = 0; i < len2; i++)
            {
                int y = q2.Remove();
                q2.Insert(y);
                if (i < M)
                {
                    int x = q1.Remove();
                    q1.Insert(x);
                    if (x != y)
                        ok = false;
                }
            }
            return ok;
        }`,
      lib: SIZE, run: queues(E1, E2) + line("IsMConnectRotate(q1, q2, 2)") + line("IsMConnectRotate(q1, q2, 3)") + line("q1") + line("q2"), out: "True\nFalse\n[2,5,4,4,7,2,6]\n[2,6,7,1,4,2,1,8,1]",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "رسالة أُرسلت مرتين",
      ask: "جهاز يحفظ أرقام رسالة في دور. أحيانًا يرسل الجهاز الرسالة مرتين، فيكون النصف الثاني من الدور مساويًا للنصف الأول بالترتيب نفسه. اكتب عملية تُعيد `true` إذا كان الدور كهذا، وإلا `false`. دور طوله فردي ليس كهذا. يجب أن يبقى الدور كما كان، ولا تستعمل مصفوفة أو سلسلة حلقات.",
      signature: "public static bool SentTwice(Queue<int> q)",
      input: "دور أعداد صحيحة `q` فيه حدّ واحد على الأقلّ.", output: "`true` أو `false`.", keep: true,
      before: [{ kind: "queue", label: "الجواب `true`: الرسالة `4, 1, 7` مرتين", items: [4, 1, 7, 4, 1, 7] }, { kind: "queue", label: "الجواب `false`", items: [4, 1, 1, 4] }], figure: "مثالان",
      hints: ["متى تصل إلى أول النصف الثاني؟ ماذا يجب أن تعرف قبل أن تبدأ؟", "احفظ النصف الأول في دور خاصّ به، ثم قارن كل حدّ من النصف الثاني برأس هذا الدور.", "كيف تُعيد الدور كما كان؟ أدخل كل حدّ يخرج إلى نهاية `q` نفسه."],
      steps: ["نحسب الطول `len`. إذا كان فرديًّا نُعيد `false`.", "نُخرج النصف الأول: كل حدّ يدخل إلى الدور `half` وأيضًا إلى نهاية `q`.", "نُخرج النصف الثاني: كل حدّ يدخل إلى نهاية `q`، ونقارنه بما يخرج من `half`.", "نقلنا كل حدّ مرة واحدة إلى نهاية `q`، لذلك عاد الدور إلى ترتيبه."],
      code: `
        public static int Size(Queue<int> q)
        {
            Queue<int> temp = new Queue<int>();
            int count = 0;
            while (!q.IsEmpty())
            {
                temp.Insert(q.Remove());
                count++;
            }
            while (!temp.IsEmpty())
                q.Insert(temp.Remove());
            return count;
        }

        public static bool SentTwice(Queue<int> q)
        {
            int len = Size(q);
            if (len % 2 != 0)
                return false;
            Queue<int> half = new Queue<int>();
            bool same = true;
            for (int i = 0; i < len; i++)
            {
                int x = q.Remove();
                q.Insert(x);
                if (i < len / 2)
                    half.Insert(x);
                else if (half.Remove() != x)
                    same = false;
            }
            return same;
        }`,
      prove: { run: queueOf("q", "int", [4, 1, 7, 4, 1, 7]) + line("SentTwice(q)") + line("q"), out: "True\n[4,1,7,4,1,7]" },
      efficiency: "`O(n)`، و `n` هو طول الدور: مرور لحساب الطول ومرور للمقارنة.",
      tests: [
        { given: "نصفان متعاكسان: `[4,1,1,4]`", run: queueOf("q", "int", [4, 1, 1, 4]) + line("SentTwice(q)") + line("q"), out: "False\n[4,1,1,4]" },
        { given: "طول فردي: `[5,5,5]`", run: queueOf("q", "int", [5, 5, 5]) + line("SentTwice(q)"), out: "False" },
        { given: "حدّان متساويان: `[8,8]`", run: queueOf("q", "int", [8, 8]) + line("SentTwice(q)"), out: "True" },
      ],
      mistakes: ["حفظ النصف الأول في راصّة: المقارنة تصير بترتيب معكوس، فيُقبل `[4,1,1,4]`.", "الخروج من الحلقة عند أول اختلاف: الدور لا يكمل دورته، فيتغيّر ترتيبه."],
    }),
  },
  3: {
    topic: "تتبّع عمليات تراجعية على شجرة ثنائية، ومعرفة ما تفعله",
    skills: ["تتبّع استدعاءات على الابن الأيسر ثم الأيمن", "تتبّع شرط فيه `||`", "تتبّع عملية تستدعي عملية أخرى", "وصف عمل العملية بكلمات"],
    level: "متقدّم",
    read: ["m06-l03-p01", "m06-l07-p01", "m06-l01-p01"],
    before: [
      XH("قبل أن تتتبّع", 3),
      XP("ابدأ برسم الشجرة من الجدول، ثم قارن رسمك بهذا الرسم. اكتب بجانب كل حلقة القيمة التي يُعيدها استدعاؤها. لا تكتبها قبل أن تنتهي من ابنيها."),
      FIG("شجرة السؤال", [{ kind: "tree", tree: TREE, pointers: [["root", ""]] }]),
    ],
    hints: [
      "في السطر الأخير من `Sod` يوجد `||`. متى لا يُنفَّذ الاستدعاء الذي على يمينه؟",
      "في `Secret` انظر إلى الشرط الطويل: قيمة مَن تُقارَن بالعدد `x`؟ وقيمة مَن تُضاف؟",
      "احسب من الأوراق إلى الجذر. اكتب بجانب كل حلقة نتيجة `Sod` لها مع `x`، واحذف كل فرع نتيجته `false`. بعد ذلك يبقى مسار قصير للتتبّع.",
    ],
    steps: [
      "`Sod` تبحث عن `num`: أولًا في الحلقة نفسها، ثم في الشجرة الجزئية اليسرى، ثم في اليمنى. إذا وجدته في اليسرى لا تدخل إلى اليمنى.",
      "`Secret` تبدأ بفحص `Sod`. إذا لم يكن `x` في الشجرة الجزئية تُعيد 0 ولا تكمل.",
      "إذا كانت قيمة أحد الابنين `x`، نضيف قيمة الحلقة نفسها إلى نتيجتي الابنين. وإلا نجمع نتيجتي الابنين فقط.",
      "في `Secret(root, 10)`: الحلقة 20 هي أب للعدد 10، والحلقة 15 التي تحتها أيضًا. المجموع `20 + 15 = 35`.",
      "بكلمات: `Secret` تجمع قيم كل الحلقات التي لها ابن قيمته `x`. حلقة لها ابنان بهذه القيمة تُحسب مرة واحدة.",
      "جرّب أيضًا «تشغيل مرئي» في المحرّر لترى الاستدعاءات التراجعية.",
    ],
    efficiency: "`n` هو عدد الحلقات، و `h` هو ارتفاع الشجرة. نجاعة `Sod` في أسوأ حالة `O(n)`: تمرّ على كل الحلقات. تستدعي `Secret` العملية `Sod` في كل حلقة تصل إليها، وكل حلقة تُفحص على الأكثر مرة لنفسها ومرة لكل حلقة فوقها، أي حتى `h + 1` مرات: `O(n · h)`. في شجرة تشبه السلسلة هذا `O(n²)`.",
    trace: { code: SECRET, lib: SOD, run: treeOf("root", TREE) + line("Secret(root, 10)"), given: "شجرة الامتحان، والاستدعاء `Secret(root, 10)`. لا ندخل إلى `Sod`، كما يطلب السؤال.", max: 150 },
    after: [{ kind: "tree", label: "لا تتغيّر. مظلّل: ما جمعته `Secret(root, 10)`", tree: TREE, hi: ["L", "LR"], pointers: [["root", ""]] }],
    tests: [
      { given: "شجرة فارغة: `Secret(null, 7)`", run: "BinNode<int> root = null;" + line("Secret(root, 7)"), out: "0" },
      { given: "`x` غير موجود في شجرة السؤال: `Secret(root, 99)`", run: treeOf("root", TREE) + line("Secret(root, 99)"), out: "0" },
      { given: "شجرة من ورقة واحدة قيمتها 7: `Sod(root, 7)` ثم `Secret(root, 7)`", run: treeOf("root", [7]) + line("Sod(root, 7)") + line("Secret(root, 7)"), out: "True\n0" },
      { given: "الأب وابنه قيمتهما 4، وتحت الابن 4 أيضًا: `Secret(root, 4)`", run: treeOf("root", [4, [4, 4, null], null]) + line("Secret(root, 4)"), out: "8" },
      { given: "جذر 6 وابناه 2 و 2: `Secret(root, 2)`", run: treeOf("root", [6, 2, 2]) + line("Secret(root, 2)"), out: "6" },
    ],
    mistakes: [
      "جمع قيم الحلقات التي قيمتها `x` نفسها: العملية تجمع قيمة الأب، وليس قيمة الابن.",
      "التوقّف بعد إيجاد أول أب: الاستدعاءان على الابنين يكملان البحث، وقد يوجد آباء آخرون في الأسفل.",
      "إضافة قيمة الأب مرتين إذا كان للابنين القيمة `x`: الشرط مع `||` يتحقّق مرة واحدة.",
      "في `Sod` المرور على الشجرة اليمنى دائمًا: إذا أعاد الجزء الأيسر `true`، لا يُنفَّذ الاستدعاء الأيمن.",
    ],
    alternative: {
      why: "الفحص `Sod` في كل حلقة ليس ضروريًّا للنتيجة. إذا لم يكن `x` في الشجرة الجزئية، لا أحد يضيف شيئًا والمجموع 0 أصلًا. بلا هذا الفحص نمرّ على كل حلقة مرة واحدة فقط: `O(n)`.",
      code: `
        public static int SumParents(BinNode<int> root, int x)
        {
            if (root == null)
                return 0;
            int sum = SumParents(root.GetLeft(), x) + SumParents(root.GetRight(), x);
            bool isParent = (root.GetLeft() != null && root.GetLeft().GetValue() == x) ||
                            (root.GetRight() != null && root.GetRight().GetValue() == x);
            if (isParent)
                sum += root.GetValue();
            return sum;
        }`,
      run: treeOf("root", TREE) + line("SumParents(root, 10)") + line("SumParents(root, 15)") + line("SumParents(root, 50)"), out: "35\n55\n0",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "تتبّع العملية `Strange`",
      ask: "أمامك عملية تراجعية على شجرة ثنائية، وهي تطبع قيمًا وتُعيد عددًا. **أ.** ماذا يطبع الاستدعاء `Strange(root)` على الشجرة التي في الرسم، وماذا يُعيد؟ **ب.** ماذا تُعيد العملية لكل شجرة؟ **ج.** اشرح أيّ قيم تطبعها.",
      signature: `
        public static int Strange(BinNode<int> t)
        {
            if (t == null)
                return 0;
            int left = Strange(t.GetLeft());
            int right = Strange(t.GetRight());
            if (t.GetValue() > left + right)
                Console.Write(t.GetValue() + " ");
            return t.GetValue() + left + right;
        }`,
      input: "جذر شجرة أعداد موجبة، وقد تكون فارغة.", output: "ما يُطبع، والعدد المُعاد، وشرح عمل العملية.", keep: true,
      before: [{ kind: "tree", label: "`root`", tree: ODD }], figure: "الشجرة",
      hints: ["متى تُطبع قيمة حلقة: قبل ابنيها أم بعدهما؟", "العدد `left` يجمع شيئًا من كل الشجرة اليسرى. اكتب بجانب كل حلقة العدد الذي تُعيده.", "ورقة تقارن قيمتها بالعدد 0. ماذا يحدث لكل ورقة قيمتها موجبة؟"],
      steps: [
        "الورقتان 2 و 3 تُطبعان، لأن كلًّا منهما أكبر من 0. الحلقة 6 أكبر من `2 + 3`، فتُطبع وتُعيد 11.",
        "الورقة 1 تُطبع. الحلقة 8 أكبر من 1، فتُطبع وتُعيد 9.",
        "الحلقة 9 ليست أكبر من 9، فلا تُطبع. هي تُعيد 18.",
        "الجذر 20 ليس أكبر من `11 + 18`، فلا يُطبع. المجموع المُعاد `20 + 11 + 18 = 49`.",
        "العملية تُعيد مجموع كل قيم الشجرة. وهي تطبع كل حلقة قيمتها أكبر من مجموع كل القيم التي تحتها.",
      ],
      answer: "يُطبع `2 3 6 1 8`، ويُعاد 49.",
      code: `
        public static int Strange(BinNode<int> t)
        {
            if (t == null)
                return 0;
            int left = Strange(t.GetLeft());
            int right = Strange(t.GetRight());
            if (t.GetValue() > left + right)
                Console.Write(t.GetValue() + " ");
            return t.GetValue() + left + right;
        }`,
      trace: { run: treeOf("root", ODD) + "\nint result = Strange(root);\nConsole.WriteLine();" + line("result"), given: "الشجرة التي في الرسم." },
      efficiency: "`O(n)`: استدعاء واحد لكل حلقة، وفي كل استدعاء عمل ثابت.",
      tests: [
        { given: "ورقة واحدة: 7", run: treeOf("root", [7]) + "\nint r = Strange(root);\nConsole.WriteLine();" + line("r"), out: "7 \n7", result: "تُطبع 7 وتُعاد 7" },
        { given: "الجذر 5 وابناه 2 و 3: الجذر يساوي المجموع", run: treeOf("root", [5, 2, 3]) + "\nint r = Strange(root);\nConsole.WriteLine();" + line("r"), out: "2 3 \n10", result: "تُطبع `2 3` وتُعاد 10" },
        { given: "شجرة فارغة", run: "BinNode<int> root = null;" + line("Strange(root)"), out: "0" },
      ],
      mistakes: ["طباعة الجذر أولًا: أمر الطباعة يأتي بعد الاستدعاءين، لذلك يُطبع الابنان قبل الأب.", "مقارنة الحلقة بقيمتي ابنيها فقط: `left` و `right` هما مجموعا الشجرتين الجزئيتين كاملتين."],
    }),
  },
};
