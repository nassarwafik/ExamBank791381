// DS4 — the layer of «امتحان تجريبي 4» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, FIG, EXERCISE, queueOf, treeOf } from "../../../ds-course/dsl.mjs";
import exam from "../t4.mjs";
import { cut } from "./t1.mjs";

const ROUNDS = cut(exam, 1, "IsDecisive", "AtLeast");
const EXAM_Q = [3, 3, 6, 5, 17, 2, 36];
const decisive = (v, m) => queueOf("q", "int", v) + `\nConsole.WriteLine(IsDecisive(q, ${m}));\nConsole.WriteLine(q);`;
const atLeast = (v, k) => queueOf("q", "int", v) + `\nConsole.WriteLine(AtLeast(q, ${k}));`;

const RUNNER = cut(exam, 2, "Runner");
const BEST = cut(exam, 2, "BestRunners");
const CLUB = RUNNER + "\n\n" + BEST + "\n\n" + cut(exam, 2, "ShowNames");
const club = (list, limit) => `Runner[] arr = new Runner[] { ${list.map(([n, t]) => `new Runner("${n}", new int[] { ${t.join(", ")} })`).join(", ")} };\nConsole.WriteLine(ShowNames(BestRunners(arr, ${limit})));`;
const FOUR = [["Dana", [52, 49, 47, 55, 48]], ["Omer", [50, 46, 51]], ["Yael", [45, 58, 49, 47, 60, 53]], ["Noam", [61, 57]]];

const SIGNS = cut(exam, 3, "Zig", "Zag");
const T1 = [8, [3, 1, null], [6, 4, 2]];
const T2 = [5, [2, null, [7, 3, 1]], [9, 8, [4, null, 0]]];
const T3 = [4, [1, 6, null], [8, [5, 9, 7], [0, null, 3]]];
const zig = t => treeOf("t", t) + "\nConsole.WriteLine(Zig(t));";


const BUS = `
  public class Bus
  {
      private string line;
      private int[] riders = new int[24];
      private int trips;
      public Bus(string line, int[] r)
      {
          this.line = line;
          for (int i = 0; i < r.Length; i++)
              riders[i] = r[i];
          trips = r.Length;
      }
      public string GetLine() { return line; }
      public int[] GetRiders() { return riders; }
      public int GetTrips() { return trips; }
  }`;
const SHOW = `
  static string Show(Node<string> lst)
  {
      string s = "";
      while (lst != null)
      {
          s += lst.GetValue() + " → ";
          lst = lst.GetNext();
      }
      return s + "null";
  }`;
const buses = (list, limit) => `Bus[] arr = new Bus[] { ${list.map(([n, r]) => `new Bus("${n}", new int[] { ${r.join(", ")} })`).join(", ")} };\nConsole.WriteLine(Show(SteadyLines(arr, ${limit})));`;

const HIDDEN = `
  public static int Size(BinNode<int> t)
  {
      if (t == null)
          return 0;
      return 1 + Size(t.GetLeft()) + Size(t.GetRight());
  }

  public static int Hidden(BinNode<int> t)
  {
      if (t == null)
          return 0;
      int d = Math.Abs(Size(t.GetLeft()) - Size(t.GetRight()));
      int m = Math.Max(Hidden(t.GetLeft()), Hidden(t.GetRight()));
      return Math.Max(d, m);
  }`;
const tilted = (t, ks) => treeOf("t", t) + "\nConsole.WriteLine(Hidden(t));\n" + ks.map(k => `Console.WriteLine(IsTilted(t, ${k}));`).join("\n");

export default {
  1: {
    topic: "الدور: مجموع كل ما قبل المكان",
    skills: ["عدّ الأماكن أثناء المرور", "جمع القيم أثناء المرور", "الحفاظ على الدور"],
    level: "متوسط",
    read: ["m05-l02-p02", "m05-l90-p91", "m02-l05-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم الدَّوْر. تحت كل حدّ اكتب مجموع كل الحدود التي قبله، بلا قيمته هو. تحت الحدّ الأول اكتب 0."),
      FIG("الدَّوْر الذي في السؤال: القيمة 3 في الرأس", [{ kind: "queue", label: "`q`", items: EXAM_Q }]),
    ],
    hints: [
      "عندما تُخرج حدًّا من الدَّوْر، ماذا يجب أن يكون في المتغيّر `sum`؟ هل يحتوي على قيمة هذا الحدّ؟",
      "في البند أ لا تتوقف في الوسط. ماذا يحدث لترتيب الدَّوْر إذا بقيت فيه حدود لم تخرج؟",
      "في البند ب لا حاجة إلى البند أ. المرور الواحد يعرف في كل لحظة المكان والمجموع، فيكفي أن تعدّ.",
    ],
    steps: [
      "نُخرج الحدّ `x` ونزيد المكان `pos`.",
      "في المكان `m` نقارن `x` مع `sum`. في هذه اللحظة يحتوي `sum` على كل الحدود التي قبله فقط.",
      "بعد المقارنة نضيف `x` إلى `sum`، وندخله إلى الدَّوْر المساعد. نتابع حتى يفرغ `q`.",
      "نُعيد كل الحدود إلى `q`. الترتيب لم يتغيّر، لأن كل الحدود خرجت ثم عادت.",
      "الحدّ الأول حالة خاصة، لذلك نشترط `m > 1`.",
      "في البند ب نمرّ مرة واحدة ونعدّ. عندما نصل إلى `k` نُعيد `true` فورًا، لأنه يجوز أن يتغيّر الدَّوْر.",
    ],
    efficiency: "نسمّي عدد الحدود `n`. تمرّ `IsDecisive` على الدَّوْر مرتين، ذهابًا وعودة: `O(n)`. تمرّ `AtLeast` مرة واحدة على الأكثر: `O(n)`. لو استدعينا `IsDecisive` لكل مكان لحصلنا على `O(n²)`.",
    trace: { code: cut(exam, 1, "IsDecisive"), run: decisive([3, 3, 6], 3), given: "الدَّوْر `q = [3,3,6]` و `m = 3`.", max: 150 },
    after: [{ kind: "queue", label: "`q` بعد `IsDecisive`: كما كان", items: EXAM_Q }],
    tests: [
      { code: ROUNDS, given: "دَوْر السؤال، `m = 5`", run: decisive(EXAM_Q, 5), out: "True\n[3,3,6,5,17,2,36]" },
      { code: ROUNDS, given: "المكان الأول: `m = 1`", run: decisive(EXAM_Q, 1), out: "False\n[3,3,6,5,17,2,36]" },
      { code: ROUNDS, given: "دَوْر بحدّ واحد: `[4]`، `m = 1`", run: decisive([4], 1), out: "False\n[4]" },
      { code: ROUNDS, given: "`AtLeast` مع دَوْر فارغ، `k = 1`", run: atLeast([], 1), out: "False" },
      { code: ROUNDS, given: "`AtLeast` مع `[1,1,2,4]`، `k = 3` ثم `k = 4`", run: atLeast([1, 1, 2, 4], 3) + "\n" + atLeast([1, 1, 2, 4], 4).replaceAll("q.", "r.").replace("> q ", "> r ").replace("(q,", "(r,"), out: "True\nFalse" },
    ],
    mistakes: [
      "إضافة `x` إلى `sum` قبل المقارنة: عندها نقارن الحدّ بمجموع يحتوي عليه، وهذا المجموع أكبر منه دائمًا، ما عدا في المكان الأول.",
      "كتابة `return` في وسط المرور في البند أ: الحدود التي خرجت لا تعود إلى الدَّوْر.",
      "الحدّ الأول: ليس قبله حدود، فعندما `m = 1` الجواب دائمًا `false`. هنا القيم موجبة، فالنتيجة صحيحة حتى بدون الشرط `m > 1`، لكنّ كتابته تُظهر أنّك فحصت هذه الحالة.",
      "مقارنة الحدّ بالحدّ الذي قبله فقط، بدل مجموع كل الحدود التي قبله.",
    ],
    alternative: {
      why: "نحلّ البند ب بواسطة البند أ. أولًا نحسب طول الدَّوْر، ثم نستدعي `IsDecisive` لكل مكان. الحل صحيح، لكنه يمرّ على كل الدَّوْر من جديد لكل مكان: `O(n²)` بدل `O(n)`.",
      code: `
        public static bool AtLeastByA(Queue<int> q, int k)
        {
            Queue<int> temp = new Queue<int>();
            int n = 0, count = 0;
            while (!q.IsEmpty())
            {
                temp.Insert(q.Remove());
                n++;
            }
            for (int m = 1; m <= n; m++)
            {
                if (IsDecisive(temp, m))
                    count++;
            }
            return count >= k;
        }`,
      lib: cut(exam, 1, "IsDecisive"),
      run: queueOf("q", "int", EXAM_Q) + "\nConsole.WriteLine(AtLeastByA(q, 4));\n" + queueOf("r", "int", EXAM_Q) + "\nConsole.WriteLine(AtLeastByA(r, 5));", out: "True\nFalse",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "الحساب صار سالبًا", figure: "المثال",
      ask: "في الدَّوْر `q` كل حركات حساب في البنك، بالترتيب. عدد موجب هو إيداع، وعدد سالب هو سحب. يبدأ الحساب من 0. اكتب عملية تُعيد مكان أول حركة صار الرصيد بعدها سالبًا. إذا لم يصبح الرصيد سالبًا أبدًا تُعيد العملية 0. يجب أن يبقى الدَّوْر كما كان.",
      signature: "public static int FirstOverdraft(Queue<int> q)",
      input: "دَوْر حركات `q`، وقد يكون فارغًا.", output: "مكان الحركة (الأماكن تبدأ من 1)، أو 0.", keep: true,
      before: [{ kind: "queue", label: "المثال: الجواب 4، فالرصيد صار `-10`", items: [100, -40, 20, -90, 50] }],
      hints: ["هل يكفي أن تنظر إلى حركة واحدة، أم تحتاج إلى مجموع كل ما سبق؟", "عندما تجد المكان احفظه في متغيّر، ولا تتوقف. لماذا؟"],
      steps: ["نُخرج كل حركة، ونزيد المكان، ونضيف الحركة إلى الرصيد `sum`.", "إذا كان الرصيد سالبًا ولم نجد مكانًا قبل ذلك (`found == 0`)، نحفظ المكان.", "ندخل كل حركة إلى دَوْر مساعد، ونتابع حتى النهاية كي نحافظ على الترتيب.", "نُعيد الحركات إلى `q` ونُعيد `found`."],
      code: `
        public static int FirstOverdraft(Queue<int> q)
        {
            Queue<int> temp = new Queue<int>();
            int pos = 0, sum = 0, found = 0;
            while (!q.IsEmpty())
            {
                int x = q.Remove();
                pos++;
                sum += x;
                if (sum < 0 && found == 0)
                    found = pos;
                temp.Insert(x);
            }
            while (!temp.IsEmpty())
                q.Insert(temp.Remove());
            return found;
        }`,
      prove: { run: queueOf("q", "int", [100, -40, 20, -90, 50]) + "\nConsole.WriteLine(FirstOverdraft(q));\nConsole.WriteLine(q);", out: "4\n[100,-40,20,-90,50]" },
      efficiency: "`O(n)` حيث `n` عدد الحركات: كل حركة تخرج وتدخل مرتين.",
      tests: [
        { given: "دَوْر فارغ", run: queueOf("q", "int", []) + "\nConsole.WriteLine(FirstOverdraft(q));", out: "0" },
        { given: "الرصيد يصل إلى 0 فقط: `[30,-30]`", run: queueOf("q", "int", [30, -30]) + "\nConsole.WriteLine(FirstOverdraft(q));", out: "0" },
        { given: "سالب مرتين: `[-5,10,-20]`", run: queueOf("q", "int", [-5, 10, -20]) + "\nConsole.WriteLine(FirstOverdraft(q));", out: "1" },
      ],
      mistakes: ["نسيان الشرط `found == 0`: نحصل على آخر مكان بدل أول مكان.", "إعادة المكان في وسط المرور: يفقد الدَّوْر حركاته الأولى."],
    }),
  },
  2: {
    topic: "مصفوفة كائنات وبناء سلسلة حلقات من الأسماء",
    skills: ["عملية داخل فئة", "الجزء المستعمل من مصفوفة", "إيجاد القيمة الكبرى", "بناء سلسلة بترتيب معيّن"],
    level: "متوسط",
    read: ["m03-l03-p02", "m03-l05-p02", "m03-l02-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم المصفوفة `arr`، واكتب تحت كل عدّاء عدد ركضاته السريعة عندما `limit = 50`. ثم ارسم السلسلة المطلوبة، وانتبه إلى ترتيب الأسماء."),
      FIG("مثال الامتحان: السلسلة المطلوبة عندما `limit = 50`", [{ kind: "chain", label: "الترتيب كما في المصفوفة", items: ["Dana", "Yael"] }]),
    ],
    hints: [
      "كم خليّة في المصفوفة `times` فيها أزمنة حقيقية؟ أي صفة تخبرك بذلك؟",
      "متى تعرف أن عدّاءً هو الأفضل: لحظة وصولك إليه، أم بعد أن رأيت الجميع؟",
      "الإضافة في بداية السلسلة سهلة، لكنها تعكس الترتيب. من أي طرف تمرّ على المصفوفة كي يخرج الترتيب الصحيح؟",
    ],
    steps: [
      "في `CountBelow` نمرّ على الخلايا من 0 حتى `amount - 1` فقط، ونعدّ كل زمن أصغر من `limit`.",
      "في `BestRunners` نمرّ على المصفوفة ونجد `max`، أكبر عدد ركضات سريعة.",
      "إذا كان `max` صفرًا نُعيد `null`: لا توجد أي ركضة سريعة.",
      "نمرّ مرة ثانية من آخر المصفوفة إلى أولها. كل عدّاء عدده يساوي `max` نضيف اسمه في بداية السلسلة.",
      "الاسم الأول في المصفوفة يُضاف أخيرًا، فيصبح أول السلسلة. هكذا نحافظ على ترتيب المصفوفة.",
    ],
    efficiency: "نسمّي عدد العدّائين `n`. في `CountBelow` حتى 30 خطوة، وهذا عدد ثابت: `O(1)`. تستدعيها `BestRunners` مرتين لكل عدّاء: `O(n)`.",
    trace: { code: BEST, lib: RUNNER, quiet: ["CountBelow", "GetName"], run: `Runner[] arr = new Runner[] { new Runner("A", new int[] { 49 }), new Runner("B", new int[] { 60 }), new Runner("C", new int[] { 48 }) };\nNode<string> lst = BestRunners(arr, 50);\nConsole.WriteLine(lst.GetValue() + " " + lst.GetNext().GetValue());`, given: "ثلاثة عدّائين، لكل واحد ركضة واحدة: `A` زمنه 49، `B` زمنه 60، `C` زمنه 48. القيمة `limit = 50`.", max: 150 },
    after: [{ kind: "chain", label: "السلسلة المُعادة لمثال الامتحان، `limit = 50`", items: ["Dana", "Yael"] }],
    tests: [
      { code: CLUB, given: "نادي السؤال، `limit = 50`", run: club(FOUR, 50), out: "Dana → Yael → null" },
      { code: CLUB, given: "نادي السؤال، `limit = 45`", run: club(FOUR, 45), out: "null" },
      { code: CLUB, given: "كل العدّائين متساوون", run: club([["A", [40]], ["B", [41]], ["C", [42]]], 50), out: "A → B → C → null" },
      { code: CLUB, given: "الأفضل وحده في النهاية", run: club([["A", [40, 60]], ["B", [41, 42]]], 50), out: "B → null" },
      { code: CLUB, given: "مصفوفة فارغة", run: "Runner[] arr = new Runner[0];\nConsole.WriteLine(ShowNames(BestRunners(arr, 50)));", out: "null" },
    ],
    mistakes: [
      "المرور حتى `times.Length` بدل `amount`: الخلايا التي لم تُستعمل قيمتها 0، فتُعدّ ركضات سريعة.",
      "إضافة الأسماء في بداية السلسلة مع مرور من أول المصفوفة: نحصل على `Yael → Dana`، والترتيب معكوس.",
      "عدم فحص `max == 0`: كل العدّائين يدخلون السلسلة، والمطلوب `null`.",
      "حفظ اسم واحد فقط مع الأكبر: عندما يتساوى عدّاءان نخسر أحدهما.",
    ],
    alternative: {
      why: "نمرّ على المصفوفة من أولها ونضيف كل اسم في نهاية السلسلة. نحفظ مؤشّرًا `last` على الحلقة الأخيرة كي لا نبحث عنها كل مرة. الحلقة الأولى حالة خاصة. الدرجة تبقى `O(n)`.",
      code: `
        public static Node<string> BestRunnersAppend(Runner[] arr, int limit)
        {
            int max = 0;
            for (int i = 0; i < arr.Length; i++)
                max = Math.Max(max, arr[i].CountBelow(limit));
            if (max == 0)
                return null;
            Node<string> first = null, last = null;
            for (int i = 0; i < arr.Length; i++)
            {
                if (arr[i].CountBelow(limit) == max)
                {
                    Node<string> cell = new Node<string>(arr[i].GetName());
                    if (first == null)
                        first = cell;
                    else
                        last.SetNext(cell);
                    last = cell;
                }
            }
            return first;
        }`,
      lib: [RUNNER, cut(exam, 2, "ShowNames")], run: club(FOUR, 50).replace("BestRunners(", "BestRunnersAppend("), out: "Dana → Yael → null",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "خطوط الحافلات المنتظمة",
      ask: "في الفئة `Bus` ثلاث صفات: اسم الخط `line`، والمصفوفة `riders` بكِبَر 24 فيها عدد الركّاب في كل رحلة، وعدد الرحلات `trips`. الأعداد محفوظة من بداية المصفوفة. خط «منتظم» هو خط فيه الفرق بين كل رحلتين متتاليتين لا يزيد عن `limit`. اكتب عملية تُعيد سلسلة فيها أسماء الخطوط المنتظمة، بترتيب المصفوفة. إذا لم يوجد خط كهذا تُعيد `null`. مثال: في الخط `7A` ثلاث رحلات: 20، 25، 23. أكبر فرق هو 5. في الخط `12` ثلاث رحلات: 40، 10، 12. أكبر فرق هو 30. مع `limit = 5` يدخل السلسلة الخط `7A` فقط.",
      signature: BUS + "\n\n  public static Node<string> SteadyLines(Bus[] arr, int limit)",
      input: "مصفوفة خطوط `arr`، وعدد `limit` أكبر من 0 أو يساويه.", output: "سلسلة أسماء، أو `null`.", keep: true,
      after: [{ kind: "chain", label: "السلسلة المُعادة", items: ["7A"] }],
      figure: "المثال: النتيجة مع `limit = 5`",
      hints: ["كم فرقًا يوجد بين `trips` رحلات؟ أين يجب أن يتوقف المرور؟", "اكتب عملية مساعدة تفحص خطًّا واحدًا. بعدها يبقى فقط بناء السلسلة."],
      steps: ["العملية المساعدة `IsSteady` تقارن كل رحلة بالتي بعدها، من 0 حتى `trips - 2`. فرق أكبر من `limit` يكفي كي نُعيد `false`. `Math.Abs` تُعيد القيمة المطلقة، أي العدد بلا إشارة ناقص.", "نمرّ على المصفوفة من آخرها إلى أولها.", "كل خط منتظم نضيف اسمه في بداية السلسلة، فيبقى الترتيب كما في المصفوفة."],
      code: `
        public static bool IsSteady(Bus b, int limit)
        {
            int[] r = b.GetRiders();
            for (int i = 0; i < b.GetTrips() - 1; i++)
            {
                if (Math.Abs(r[i] - r[i + 1]) > limit)
                    return false;
            }
            return true;
        }

        public static Node<string> SteadyLines(Bus[] arr, int limit)
        {
            Node<string> result = null;
            for (int i = arr.Length - 1; i >= 0; i--)
            {
                if (IsSteady(arr[i], limit))
                    result = new Node<string>(arr[i].GetLine(), result);
            }
            return result;
        }`,
      lib: [BUS, SHOW],
      prove: { lib: [BUS, SHOW], run: buses([["7A", [20, 25, 23]], ["12", [40, 10, 12]]], 5), out: "7A → null" },
      efficiency: "`O(n)` حيث `n` عدد الخطوط: في كل خط حتى 23 مقارنة، وهذا عدد ثابت.",
      tests: [
        { given: "لا يوجد خط منتظم", run: buses([["3", [1, 50]]], 5), out: "null" },
        { given: "خط فيه رحلة واحدة: لا يوجد فرق", run: buses([["8", [30]]], 0), out: "8 → null" },
        { given: "كل الخطوط منتظمة: يبقى ترتيب المصفوفة", run: buses([["1", [5, 6]], ["2", [9, 9]], ["3", [4, 2]]], 2), out: "1 → 2 → 3 → null" },
      ],
      mistakes: ["كتابة `i < trips` بدل `i < trips - 1`: نقارن الرحلة الأخيرة بخلية لم تُستعمل، قيمتها 0.", "نسيان `Math.Abs`: انخفاض كبير في عدد الركّاب لا يُكتشف."],
    }),
  },
  3: {
    topic: "شجرة ثنائية: تتبّع عملية فيها جمع وطرح، وعملية تفحص كل العقد",
    skills: ["تتبّع تراجعية على شجرة", "بناء شجرة تعطي نتيجة مطلوبة", "قيمة منطقية مع `||`", "شرح عمل العملية بالكلمات"],
    level: "متقدّم",
    read: ["m06-l03-p01", "m06-l04-p01", "m01-l02-p01"],
    before: [
      XH("قبل أن تتتبّع", 3),
      XP("ارسم كل شجرة من جديد على ورقة، ودوائرها كبيرة. ابدأ من الأوراق، واكتب داخل كل دائرة ما تُعيده `Zig` لها. لا تكتب قيمة لعقدة قبل أن تكتب قيمة ابنيها."),
      FIG("الشجرات الثلاث في السؤال", [
        { kind: "tree", label: "البند أ (1)", tree: T1 },
        { kind: "tree", label: "البند أ (2)", tree: T2 },
        { kind: "tree", label: "البند ب (1)", tree: T3 },
      ]),
    ],
    hints: [
      "انظر إلى `Zig`: في أي سطر تُستعمل قيمة العقدة؟ ماذا يعني هذا للتتبّع؟",
      "في البندين (3) و (4): أي عقد تساهم في النتيجة؟ كم عقدة كهذه يمكن أن تكون في شجرة من 6 عقد؟ اختر لكل واحدة الطريق الذي يعطيها الإشارة التي تريدها.",
      "في `Zag` انتبه إلى الترتيب: أولًا العقدة نفسها، ثم كل الشجرة اليسرى، ثم اليمنى. متى يتوقف الفحص؟",
    ],
    steps: [
      "ورقة تُعيد 1. كل عقدة أخرى: نتيجة الابن الأيسر ناقص نتيجة الابن الأيمن. ابن غير موجود لا يضيف شيئًا.",
      "الشجرة الأولى: 3 تُعيد 1، و 6 تُعيد 0، والجذر يُعيد `1 − 0 = 1`.",
      "الشجرة الثانية: 7 تُعيد 0، و 2 تُعيد 0، و 4 تُعيد `-1`، و 9 تُعيد 2، والجذر يُعيد `0 − 2 = -2`.",
      "في 6 عقد يوجد 3 أوراق على الأكثر، وكل ورقة تضيف 1 أو تطرح 1. لذلك الأكبر 3 والأصغر `-3`، والشجرتان في الرسم تحقّقان ذلك.",
      "الشرح: كل خطوة إلى اليمين تقلب الإشارة. تُعيد `Zig` عدد الأوراق التي في طريقها عدد زوجي من الخطوات يمينًا، ناقص عدد باقي الأوراق.",
      "`Zag` تبحث عن عقدة تُعيد لها `Zig` عددًا سالبًا. في الشجرة الثالثة العقدة 0 تُعيد `-1`، فالنتيجة `true`.",
      "في البند ب (2) نرسم شجرة بلا عقدة كهذه. مثلًا سلسلة من 4 عقد نحو اليسار: كل عقدة تُعيد 1، فالنتيجة `false`.",
      "جرّب «تشغيل مرئي» في المحرّر كي ترى الاستدعاءات واحدًا واحدًا.",
    ],
    efficiency: "نسمّي عدد العقد `n`. تزور `Zig` كل عقدة مرة واحدة: `O(n)`. أما `Zag` فقد تستدعي `Zig` لكل عقدة. أسوأ حالة هي سلسلة نحو اليسار: `n + (n − 1) + … + 1`، إذن `O(n²)`.",
    trace: { code: cut(exam, 3, "Zig"), run: zig(T2), given: "الشجرة الثانية من البند أ (2)، والجذر 5.", max: 150 },
    after: [
      { kind: "tree", label: "البند أ (3): `Zig` تُعيد 3", tree: [1, 2, [3, [4, null, 6], 5]] },
      { kind: "tree", label: "البند أ (4): `Zig` تُعيد `-3`", tree: [1, [2, [4, null, 6], 5], 3] },
      { kind: "tree", label: "البند ب (2): `Zag` تُعيد `false`", tree: [1, [2, [3, 4, null], null], null] },
    ],
    tests: [
      { code: SIGNS, given: "شجرات السؤال: `Zig` ثم `Zig` ثم `Zag`", run: treeOf("a", T1) + "\n" + treeOf("b", T2) + "\n" + treeOf("c", T3) + "\nConsole.WriteLine(Zig(a));\nConsole.WriteLine(Zig(b));\nConsole.WriteLine(Zag(c));", out: "1\n-2\nTrue" },
      { code: SIGNS, given: "عقدة واحدة: `Zig` ثم `Zag`", run: treeOf("t", 9) + "\nConsole.WriteLine(Zig(t));\nConsole.WriteLine(Zag(t));", out: "1\nFalse" },
      { code: SIGNS, given: "جذر مع ابن أيمن فقط: `Zig` ثم `Zag`", run: treeOf("t", [9, null, 4]) + "\nConsole.WriteLine(Zig(t));\nConsole.WriteLine(Zag(t));", out: "-1\nTrue" },
      { code: SIGNS, given: "خطوتان إلى اليمين: `Zig` ثم `Zag`", run: treeOf("t", [9, null, [4, null, 2]]) + "\nConsole.WriteLine(Zig(t));\nConsole.WriteLine(Zag(t));", out: "1\nTrue" },
      { code: SIGNS, given: "`Zag` لشجرة فارغة (`null`)", run: "BinNode<int> t = null;\nConsole.WriteLine(Zag(t));", out: "False" },
    ],
    mistakes: [
      "جمع قيم العقد: `Zig` لا تستدعي `GetValue` أبدًا. القيم في الرسم لا تؤثّر.",
      "طرح عدد سالب بالخطأ: `1 − (-1)` هو 2، وليس 0.",
      "إعطاء ابن غير موجود النتيجة 1: هو لا يُستدعى، فلا يضيف ولا يطرح.",
      "إيقاف `Zag` عند الجذر لأن نتيجته ليست سالبة: يجب أن نفحص كل الشجرة.",
      "إيقاف `Zag` عند أول `false`: مع `||` يتوقف الفحص فقط عند أول `true`.",
    ],
    alternative: {
      why: "نفس نتيجة `Zig` بطريقة أخرى: الإشارة تنزل مع الاستدعاء. الجذر يبدأ مع 1، وكل خطوة إلى اليمين تقلب الإشارة، والورقة تُعيد إشارتها. هكذا نرى بوضوح لماذا يهمّ فقط عدد الخطوات إلى اليمين.",
      code: `
        public static int ZigDown(BinNode<int> tree, int sign)
        {
            if (tree == null)
                return 0;
            if (!tree.HasLeft() && !tree.HasRight())
                return sign;
            return ZigDown(tree.GetLeft(), sign) + ZigDown(tree.GetRight(), -sign);
        }`,
      run: treeOf("a", T1) + "\nConsole.WriteLine(ZigDown(a, 1));\n" + treeOf("b", T2) + "\nConsole.WriteLine(ZigDown(b, 1));", out: "1\n-2",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "الميزان المائل", figure: "المثال",
      ask: "أمامك العمليتان `Size` و `Hidden`. (1) ماذا يطبع السطر `Console.WriteLine(Hidden(t))` للشجرة التي في الرسم؟ اعرض التتبّع، ولا حاجة إلى تتبّع `Size`. (2) اشرح في جملة واحدة ماذا تُعيد `Hidden`. (3) اكتب عملية `IsTilted` تُعيد `true` إذا وُجدت في الشجرة عقدة واحدة على الأقل، فيها الفرق بين عدد العقد في اليسار وعدد العقد في اليمين أكبر من `k`. يجب أن تتوقف العملية عندما تجد عقدة كهذه.",
      signature: HIDDEN + "\n\n  public static bool IsTilted(BinNode<int> t, int k)",
      input: "شجرة ثنائية `t`، وقد تكون فارغة، وعدد `k` أكبر من 0 أو يساويه.", output: "`true` إذا وُجدت عقدة كهذه، وإلا `false`.", keep: true,
      before: [{ kind: "tree", label: "المثال", tree: [5, [3, [8, 1, [4, 6, null]], null], [7, 2, 9]] }],
      hints: ["لكل عقدة اكتب عددين: كم عقدة تحتها في اليسار، وكم عقدة تحتها في اليمين؟", "العقدة التي فيها أكبر فرق ليست دائمًا الجذر.", "في `IsTilted` افحص العقدة أولًا، ثم استعمل `||` بين الشجرتين الفرعيتين."],
      steps: [
        "`Size` تُعيد عدد العقد في الشجرة. `Math.Abs` تُعيد القيمة المطلقة، أي العدد بلا إشارة ناقص.",
        "الجذر 5: في اليسار 5 عقد وفي اليمين 3، والفرق 2. العقدة 3: في اليسار 4 عقد وفي اليمين 0، والفرق 4. العقدة 8: 1 و 2، والفرق 1. العقدة 4: الفرق 1. الباقي 0. يُطبع 4.",
        "الشرح: `Hidden` تُعيد أكبر فرق، بين كل عقد الشجرة، بين عدد العقد في اليسار وعدد العقد في اليمين.",
        "في `IsTilted`: شجرة فارغة تُعيد `false`. إذا كان الفرق في العقدة أكبر من `k` نُعيد `true`. وإلا نفحص اليسار ثم اليمين.",
      ],
      answer: "يُطبع 4، بسبب العقدة 3.",
      code: `
        public static bool IsTilted(BinNode<int> t, int k)
        {
            if (t == null)
                return false;
            if (Math.Abs(Size(t.GetLeft()) - Size(t.GetRight())) > k)
                return true;
            return IsTilted(t.GetLeft(), k) || IsTilted(t.GetRight(), k);
        }`,
      lib: HIDDEN,
      prove: { lib: HIDDEN, run: tilted([5, [3, [8, 1, [4, 6, null]], null], [7, 2, 9]], [3, 4]), out: "4\nTrue\nFalse" },
      efficiency: "`O(n²)` في أسوأ حالة، حيث `n` عدد العقد: الشجرة على شكل سلسلة و `k` كبير، فلا تتوقف العملية مبكرًا. من كل عقدة تمرّ `Size` على كل ما تحتها.",
      tests: [
        { given: "شجرة فارغة، `k = 0`", run: tilted(null, [0]), out: "0\nFalse" },
        { given: "ورقة واحدة، `k = 0`", run: tilted(5, [0]), out: "0\nFalse" },
        { given: "الفرق في الجذر 0، لكنه 1 تحته: `k = 0`", run: tilted([1, [2, 4, null], [3, null, 5]], [0]), out: "1\nTrue" },
      ],
      mistakes: ["فحص الجذر فقط: في المثال الفرق في الجذر 2، والجواب 4.", "الخلط بين عدد العقد وعدد المستويات: `Size` تعدّ العقد."],
    }),
  },
};
