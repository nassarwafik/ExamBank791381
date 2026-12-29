// DS4 — the layer of «امتحان تجريبي 3» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, FIG, EXERCISE, queueOf, chainOf, treeOf } from "../../../ds-course/dsl.mjs";
import exam from "../t3.mjs";
import { cut } from "./t1.mjs";

const SINGLES = cut(exam, 1, "CountSingles");
const SALES = [7, 2, 7, 5, 9, 2, 7, 4];
const singles = v => queueOf("q", "int", v) + "\nConsole.WriteLine(CountSingles(q));";
const LIST = [3, 8, 5, 3, 6, 8, 6, 5];
const guess = v => chainOf("lst", "int", v) + "\nConsole.WriteLine(Guess(lst));";
const EXAM_TREE = [1, 2, [3, [4, 6, 7], 5]];
const zigzag = (t, ks) => treeOf("t", t) + "\n" + ks.map(k => `Console.WriteLine(IsZigzagK(t, ${k}));`).join("\n");

const HOPS = `
  public static int Peek(Node<int> lst, int k)
  {
      if (lst == null)
          return 0;
      if (k == 0)
          return lst.GetValue();
      return Peek(lst.GetNext(), k - 1);
  }

  public static int Mystery(Node<int> lst)
  {
      if (lst == null)
          return 0;
      return Peek(lst, lst.GetValue()) + Mystery(lst.GetNext());
  }`;
const hops = v => chainOf("lst", "int", v) + "\nConsole.WriteLine(Mystery(lst));\nConsole.WriteLine(JumpSum(lst));";
const votes = v => queueOf("q", "int", v) + "\nConsole.WriteLine(Winner(q));";
const balls = t => treeOf("t", t) + "\nConsole.WriteLine(RightExits(t));";

export default {
  1: {
    topic: "الدور: عدّ ظهور كل قيمة",
    skills: ["المرور على دور", "المقارنة بين القيم", "عدّ حسب شرط"],
    level: "متوسط",
    read: ["m05-l02-p02", "m05-l90-p91", "m02-l06-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("اكتب جدولًا صغيرًا للمثال: في كل سطر رمز مختلف، وبجانبه كم مرة يظهر. ثم اسأل: كيف أحصل على هذا العدد عندما أرى رأس الدَّوْر فقط؟"),
      FIG("الدَّوْر الذي في السؤال: الرمز 7 في الرأس", [{ kind: "queue", label: "`q`", items: SALES }]),
    ],
    hints: [
      "خذ رمزًا واحدًا. متى تعرف أنه منفرد: عندما تراه، أم بعد أن ترى كل ما بعده؟",
      "لا تحتاج إلى عدد الظهورات بالضبط. يكفي أن تعرف: هل يوجد ظهور آخر أم لا؟",
      "جرّب الحل على `[7,2,7]` بيدك، حتى آخر عنصر. انتبه إلى ما يحدث للرمز 7 الأخير عندما يصل إلى الرأس.",
    ],
    steps: [
      "نُخرج الرمز الأول `x`، ونبدأ العدّاد `same` من 0.",
      "نُخرج كل رمز `y` من الباقي. إذا كان `y == x` نزيد `same` ولا نحفظه. وإلا ندخله إلى الدَّوْر المساعد.",
      "نُعيد رموز الدَّوْر المساعد إلى `q`. لم يبقَ فيه أي ظهور للرمز `x`.",
      "إذا بقي `same` صفرًا، فالرمز `x` منفرد، ونزيد عدد المنتجات المنفردة.",
      "نكرّر حتى يفرغ `q`. كل رمز يصل إلى الرأس مرة واحدة فقط.",
    ],
    efficiency: "نسمّي عدد العناصر `n`. أسوأ حالة: كل الرموز مختلفة، فنمرّ على `n − 1` عناصر، ثم `n − 2`، وهكذا. المجموع `n(n − 1)/2`، إذن `O(n²)`. إذا كانت كل الرموز متساوية يفرغ الدَّوْر بعد مرور واحد.",
    trace: { code: SINGLES, run: singles([7, 2, 7]), given: "الدَّوْر `q = [7,2,7]`.", max: 150 },
    after: [{ kind: "queue", label: "`q` بعد `CountSingles`: فارغ", items: [] }],
    tests: [
      { code: SINGLES, given: "دَوْر السؤال", run: singles(SALES), out: "3" },
      { code: SINGLES, given: "كل الرموز متساوية: `[6,6,6]`", run: singles([6, 6, 6]), out: "0" },
      { code: SINGLES, given: "كل الرموز مختلفة: `[1,2,3,4]`", run: singles([1, 2, 3, 4]), out: "4" },
      { code: SINGLES, given: "عنصران متساويان: `[9,9]`", run: singles([9, 9]), out: "0" },
      { code: SINGLES, given: "المنفرد في النهاية: `[5,5,8]`", run: singles([5, 5, 8]), out: "1" },
    ],
    mistakes: [
      "إعادة الظهورات الأخرى إلى الدَّوْر: في `[7,2,7]` يصل 7 الأخير إلى الرأس وحده، فيُعدّ منفردًا بالخطأ.",
      "مقارنة كل رمز بجاره فقط: الظهور الثاني قد يكون بعيدًا.",
      "زيادة `singles` داخل المرور عند أول رمز مختلف: لا نعرف أن الرمز منفرد قبل نهاية المرور.",
      "نسيان إعادة `same` إلى 0 لكل رمز جديد: بعد أول رمز متكرّر لن يُعدّ أي رمز آخر.",
    ],
    alternative: {
      why: "لا نحذف شيئًا. نعدّ العناصر، ثم لكل رمز نعدّ ظهوراته في الدَّوْر كله، وهو منفرد إذا كان العدد 1 بالضبط. الدَّوْر يبقى كما كان، لكن العمل دائمًا `n × n`، حتى عندما تتكرّر الرموز كثيرًا.",
      code: `
        public static int CountSinglesKeep(Queue<int> q)
        {
            Queue<int> all = new Queue<int>();
            int n = 0, singles = 0;
            while (!q.IsEmpty())
            {
                all.Insert(q.Remove());
                n++;
            }
            for (int i = 0; i < n; i++)
            {
                int x = all.Remove();
                all.Insert(x);
                q.Insert(x);
                int times = 0;
                for (int j = 0; j < n; j++)
                {
                    int y = all.Remove();
                    if (y == x)
                        times++;
                    all.Insert(y);
                }
                if (times == 1)
                    singles++;
            }
            return singles;
        }`,
      run: queueOf("q", "int", SALES) + "\nConsole.WriteLine(CountSinglesKeep(q));\nConsole.WriteLine(q);", out: "3\n[7,2,7,5,9,2,7,4]",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "نتيجة التصويت", figure: "المثال",
      ask: "في انتخابات لجنة الطلاب كل صوت هو رقم مرشّح. الأصوات محفوظة في الدَّوْر `q` حسب ترتيب التصويت. اكتب عملية تُعيد رقم المرشّح الذي حصل على أكبر عدد أصوات. إذا تساوى مرشّحون، تُعيد العملية المرشّح الذي ظهر أولًا في الدَّوْر. لا تستعمل مصفوفة أو قائمة.",
      signature: "public static int Winner(Queue<int> q)",
      input: "دَوْر أرقام مرشّحين `q` فيه صوت واحد على الأقل.", output: "رقم المرشّح الفائز.", keep: false,
      before: [{ kind: "queue", label: "المثال: 4 و 8 تساويا، و 4 ظهر أولًا", items: [4, 8, 1, 8, 4] }],
      hints: ["كم مرة يجب أن تعدّ أصوات المرشّح نفسه؟", "عندما تنتهي من مرشّح، قارن عدده مع أفضل عدد. متى تستبدل، ومتى تترك الأول؟"],
      steps: ["نُخرج الصوت الأول `x`، ونبدأ العدّ من 1: هذا الصوت نفسه.", "نمرّ على الباقي: صوت لنفس المرشّح نعدّه ولا نُعيده، وصوت آخر يعود إلى الدَّوْر.", "إذا كان العدد أكبر من أفضل عدد نحدّث الفائز. عند التساوي لا نستبدل، فيبقى من ظهر أولًا."],
      code: `
        public static int Winner(Queue<int> q)
        {
            int winner = 0, best = 0;
            while (!q.IsEmpty())
            {
                int x = q.Remove(), count = 1;
                Queue<int> rest = new Queue<int>();
                while (!q.IsEmpty())
                {
                    int y = q.Remove();
                    if (y == x)
                        count++;
                    else
                        rest.Insert(y);
                }
                while (!rest.IsEmpty())
                    q.Insert(rest.Remove());
                if (count > best)
                {
                    best = count;
                    winner = x;
                }
            }
            return winner;
        }`,
      prove: { run: votes([4, 8, 1, 8, 4]), out: "4" },
      efficiency: "`O(n²)` في أسوأ حالة، حيث `n` عدد الأصوات: كل صوت لمرشّح مختلف.",
      tests: [
        { given: "صوت واحد: `[6]`", run: votes([6]), out: "6" },
        { given: "الفائز ليس الأول: `[3,5,5]`", run: votes([3, 5, 5]), out: "5" },
        { given: "كل مرشّح حصل على صوت واحد: `[9,2,7]`", run: votes([9, 2, 7]), out: "9" },
      ],
      mistakes: ["استعمال `>=` في المقارنة: عند التساوي يفوز المرشّح الذي ظهر متأخرًا.", "بدء `count` من 0: الصوت الذي أخرجناه لا يُحسب."],
    }),
  },
  2: {
    topic: "سلسلة حلقات: تتبّع عمليتين تراجعيتين، واحدة تستدعي الأخرى",
    skills: ["تتبّع تراجعية", "فهم شرط التوقف", "شرح عمل العملية بالكلمات", "حساب النجاعة"],
    level: "متقدّم",
    read: ["m03-l06-p01", "m01-l02-p01", "m02-l06-p01"],
    before: [
      XH("قبل أن تتتبّع", 3),
      XP("ارسم السلسلة. في التتبّع اكتب لكل استدعاء شيئين: على أي حلقة هو، وماذا أعاد. املأ «ماذا أعاد» في طريق العودة."),
      FIG("السلسلة التي في السؤال", [{ kind: "chain", label: "`lst`", items: LIST, pointers: [["lst", 0]] }]),
    ],
    hints: [
      "في `What` يوجد شرطا توقف. ماذا يعني كل واحد منهما؟ وأيهما يوقف التراجعية في `What(lst, 6)`؟",
      "ماذا تفعل الحلقة بالقيمة `r` التي وصلتها؟ افصل بين حالتين: `r` تساوي 0، و `r` لا تساوي 0.",
      "في `Guess` ارسم جدولًا فيه ثلاثة أعمدة: `d` و `r` وما أعادته العملية. عمود `d` تملأه بأي ترتيب، أما `r` فتملأه من آخر السلسلة إلى أولها.",
    ],
    steps: [
      "`What(lst, 6)`: ننزل على الحلقات 3، 8، 5، 3، ونصل إلى 6 التي تُعيد 1. في العودة كل حلقة تزيد 1: 2 ثم 3 ثم 4 ثم 5.",
      "إذا لم تظهر القيمة، نصل إلى `null` التي تُعيد 0. كل حلقة ترى 0 وتُعيد 0، فلا يصبح الجواب عددًا آخر.",
      "الشرح: `What` تُعيد مكان أول ظهور للقيمة `x`، و 0 إذا لم تظهر.",
      "في `Guess` العدد `d` هو البُعد من الحلقة إلى الظهور التالي لقيمتها. للحلقات بالترتيب: 3، 4، 5، 0، 2، 0، 0، 0.",
      "نملأ `r` من النهاية: الحلقات الثلاث الأخيرة تُعيد 0، والحلقة الخامسة تُعيد 2. كل حلقة قبلها عندها `d` صفر أو أكبر من 2، فتُعيد 2.",
      "الشرح: `Guess` تُعيد أصغر بُعد بين حلقتين متساويتين في القيمة، و 0 إذا كانت كل القيم مختلفة.",
      "جرّب بنفسك في المحرّر: البرنامج التالي يطبع `d` لكل حلقة. «تشغيل مرئي» يعرض الاستدعاءات واحدًا واحدًا.",
    ],
    efficiency: "نسمّي عدد الحلقات `n`. أسوأ حالة للعملية `What`: القيمة غير موجودة، فنمرّ على كل الحلقات: `O(n)`. تستدعي `Guess` العملية `What` لكل حلقة. إذا كانت كل القيم مختلفة نحصل على `(n − 1) + (n − 2) + … + 0`، إذن `O(n²)`.",
    trace: { code: cut(exam, 2, "What", "Guess"), run: chainOf("lst", "int", [3, 8, 3]) + "\nConsole.WriteLine(Guess(lst));", given: "السلسلة `lst → 3 → 8 → 3 → null`.", max: 150 },
    after: [{ kind: "chain", label: "`lst` بعد `Guess`: لم تتغيّر", items: LIST, pointers: [["lst", 0]] }],
    tests: [
      { given: "سلسلة السؤال: `What(lst, 6)` ثم `Guess(lst)`", run: chainOf("lst", "int", LIST) + "\nConsole.WriteLine(What(lst, 6));\nConsole.WriteLine(Guess(lst));", out: "5\n2" },
      { given: "سلسلة فارغة (`null`)", run: guess([]), out: "0" },
      { given: "كل القيم مختلفة: `1 → 2 → 3`", run: guess([1, 2, 3]), out: "0" },
      { given: "قيمتان متساويتان متجاورتان: `4 → 7 → 7`", run: guess([4, 7, 7]), out: "1" },
      { given: "القيمة في الحلقة الأولى: `What(lst, 3)`", run: chainOf("lst", "int", LIST) + "\nConsole.WriteLine(What(lst, 3));", out: "1" },
    ],
    mistakes: [
      "إضافة 1 أيضًا عندما `r` يساوي 0: عندها تُعيد `What` عددًا لقيمة غير موجودة.",
      "متابعة `What` بعد أول ظهور: `return 1` ينهي الاستدعاء، والظهور الثاني لا يؤثّر.",
      "ملء `r` من البداية إلى النهاية: `r` هو جواب بقية السلسلة، فنعرفه فقط في طريق العودة.",
      "اعتبار 0 أصغر بُعد: الشرط `d != 0` يستثنيه، لأن 0 يعني أن القيمة لم تظهر بعد هذه الحلقة.",
    ],
    alternative: {
      why: "العملية نفسها بأمر `while` بدل التراجعية. نقف على كل حلقة، ونعدّ الخطوات حتى الظهور التالي لقيمتها، ونحفظ أصغر عدد. النجاعة هي نفسها: `O(n²)` في أسوأ حالة.",
      code: `
        public static int GuessLoops(Node<int> lst)
        {
            int min = 0;
            while (lst != null)
            {
                int d = 1;
                Node<int> pos = lst.GetNext();
                while (pos != null && pos.GetValue() != lst.GetValue())
                {
                    d++;
                    pos = pos.GetNext();
                }
                if (pos != null && (min == 0 || d < min))
                    min = d;
                lst = lst.GetNext();
            }
            return min;
        }`,
      run: chainOf("lst", "int", LIST) + "\nConsole.WriteLine(GuessLoops(lst));", out: "2",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "لعبة القفز على الحجارة", figure: "المثال",
      ask: "كل حلقة هي حجر عليه عدد. من يقف على حجر عليه العدد `k` يقفز `k` أحجار إلى الأمام. أمامك العمليتان `Peek` و `Mystery`. (1) ماذا يطبع السطر `Console.WriteLine(Mystery(lst))` للسلسلة التي في الرسم؟ اعرض التتبّع. (2) اشرح في جملة واحدة ماذا تُعيد `Mystery`. (3) اكتب عملية `JumpSum` بلا تراجعية، تُعيد دائمًا نفس ما تُعيده `Mystery`.",
      signature: HOPS + "\n\n  public static int JumpSum(Node<int> lst)",
      input: "سلسلة `lst` من أعداد أكبر من 0 أو تساوي 0، وقد تكون فارغة.", output: "العدد الذي تُعيده `Mystery(lst)`.", keep: true,
      before: [{ kind: "chain", label: "المثال", items: [2, 3, 1, 5, 4], pointers: [["lst", 0]] }],
      hints: ["ماذا تُعيد `Peek(lst, 0)`؟ وماذا تُعيد `Peek(lst, 1)`؟", "لكل حجر اكتب: إلى أي حجر نصل، وما العدد الذي عليه؟ إذا خرجنا من السلسلة، ماذا نجمع؟"],
      steps: [
        "`Peek(lst, k)` تتقدّم `k` حلقات وتُعيد القيمة هناك. إذا انتهت السلسلة قبل ذلك تُعيد 0.",
        "من 2 نصل إلى 1. من 3 نصل إلى 4. من 1 نصل إلى 5. من 5 ومن 4 نخرج من السلسلة، فنجمع 0. المجموع `1 + 4 + 5 = 10`.",
        "الشرح: `Mystery` تُعيد مجموع الأعداد التي على الأحجار التي نصل إليها، عندما نقفز مرة واحدة من كل حجر.",
        "بلا تراجعية: لكل حلقة `p` نحرّك مؤشّرًا `r` عددًا من الخطوات يساوي قيمة `p`، أو حتى `null`. إذا بقي `r` داخل السلسلة نجمع قيمته.",
      ],
      answer: "يُطبع 10.",
      code: `
        public static int JumpSum(Node<int> lst)
        {
            int sum = 0;
            for (Node<int> p = lst; p != null; p = p.GetNext())
            {
                Node<int> r = p;
                int k = p.GetValue();
                while (r != null && k > 0)
                {
                    r = r.GetNext();
                    k--;
                }
                if (r != null)
                    sum += r.GetValue();
            }
            return sum;
        }`,
      lib: HOPS,
      prove: { lib: HOPS, run: hops([2, 3, 1, 5, 4]), out: "10\n10" },
      efficiency: "`O(n²)` في أسوأ حالة، حيث `n` عدد الحلقات: أعداد كبيرة على الأحجار، فنمرّ من كل حلقة حتى نهاية السلسلة.",
      tests: [
        { given: "سلسلة فارغة", run: hops([]), out: "0\n0" },
        { given: "كل الأعداد 0: لا نتحرّك", run: hops([0, 0, 0]), out: "0\n0" },
        { given: "كل الأعداد 1: `1 → 1 → 1`", run: hops([1, 1, 1]), out: "2\n2" },
        { given: "كل القفزات تخرج من السلسلة: `9 → 9`", run: hops([9, 9]), out: "0\n0" },
      ],
      mistakes: ["بدء العدّ من الحلقة التالية: في `Peek` العدد `k = 0` يعني الحلقة نفسها.", "نسيان فحص `r != null`: القفز خارج السلسلة يوقف البرنامج بخطأ."],
    }),
  },
  3: {
    topic: "شجرة ثنائية: معلومة تنزل مع التراجعية ونتيجة تصعد",
    skills: ["عملية مساعدة مع معامل إضافي", "أكبر قيمة على كل المسارات", "بناء شجرة حسب شروط", "معاملة خاصة للجذر"],
    level: "متقدّم",
    read: ["m06-l03-p01", "m06-l06-p02", "m06-l01-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("مرّر إصبعك على المسار الملوّن، وقل عند كل ضلع: يمين أو يسار. متى تقول «انعطاف»؟ ماذا يجب أن تتذكّر من الضلع السابق؟"),
      FIG("شجرة المثال: المسار الذي أبرزه الامتحان", [{ kind: "tree", label: "أرقام العقد كما في السؤال", tree: EXAM_TREE, hi: ["", "R", "RL", "RLR"] }]),
    ],
    hints: [
      "عندما تقف على عقدة وتريد النزول إلى ابنها، ما المعلومة الناقصة كي تعرف إن كان هذا انعطافًا؟",
      "العملية المطلوبة تتلقّى الشجرة و `K` فقط. اكتب عملية مساعدة تتلقّى أيضًا الاتجاه الذي وصلنا منه. أي قيمة تعطيها للجذر؟",
      "اطلب من كل ابن أكبر عدد انعطافات تحته، وأضف 1 إذا كان النزول إليه انعطافًا. خذ الأكبر من الاثنين.",
    ],
    steps: [
      "في البند أ نحتاج إلى 9 عقد في 4 مستويات. شجرة ممكنة تظهر في الرسم بعد التشغيل، وهناك أشجار صحيحة أخرى.",
      "نفحص مساراتها: يسار يسار يسار (0 انعطافات)، يسار يمين يمين (1)، يمين يسار (1)، يمين يمين (0).",
      "في البند ب نكتب عملية مساعدة `MaxTurns(t, dir)`. المعامل `dir` هو اتجاه الضلع إلى `t`: يسار هو 1، ويمين هو 2، والجذر 0.",
      "ورقة تُعيد 0. لا توجد أضلاع بعدها.",
      "لكل ابن موجود نستدعي العملية ونضيف 1 إذا تغيّر الاتجاه. نحفظ الأكبر في `best`.",
      "`IsZigzagK` تبدأ من الجذر مع الاتجاه 0، وتفحص أن النتيجة لا تزيد عن `K`.",
    ],
    efficiency: "نسمّي عدد العقد `n`. نزور كل عقدة مرة واحدة، وفي كل زيارة عمل ثابت: `O(n)`. عدد الاستدعاءات المفتوحة معًا لا يزيد عن عدد مستويات الشجرة.",
    trace: { code: cut(exam, 3, "MaxTurns", "IsZigzagK"), run: treeOf("root", [1, null, [2, 3, 4]]) + "\nConsole.WriteLine(IsZigzagK(root, 0));", given: "للجذر 1 ابن أيمن فقط قيمته 2، وله ابنان: 3 و 4. القيمة `K = 0`.", max: 150 },
    after: [{ kind: "tree", label: "البند أ: 9 عقد، 4 مستويات", tree: [1, [2, [4, 8, null], [5, null, 9]], [3, 6, 7]] }],
    tests: [
      { given: "شجرة السؤال مع `K = 1` ثم `K = 2`", run: zigzag(EXAM_TREE, [1, 2]), out: "False\nTrue" },
      { given: "شجرة البند أ مع `K = 1`", run: zigzag([1, [2, [4, 8, null], [5, null, 9]], [3, 6, 7]], [1]) + "\nConsole.WriteLine(Count(t) + \" \" + Levels(t));", out: "True\n9 4" },
      { given: "عقدة واحدة مع `K = 0`", run: zigzag(5, [0]), out: "True" },
      { given: "جذر مع ابنين، `K = 0`: لا يوجد انعطاف عند الجذر", run: zigzag([1, 2, 3], [0]), out: "True" },
      { given: "مسار واحد: يسار، يمين، يسار، مع `K = 2` ثم `K = 1`", run: zigzag([1, [2, null, [3, 4, null]], null], [2, 1]), out: "True\nFalse" },
    ],
    mistakes: [
      "إعطاء الجذر اتجاهًا يسارًا أو يمينًا: الضلع الأول يُعدّ انعطافًا بالخطأ. الجذر يحتاج إلى قيمة ثالثة.",
      "جمع انعطافات الابنين بدل أخذ الأكبر: المسار ينزل إلى ابن واحد فقط في كل مرة.",
      "فحص `== K` بدل `<= K`: الشجرة قد يكون فيها أقل من `K` انعطافات.",
      "رسم شجرة في البند أ فيها 5 مستويات أو أكثر: السؤال يطلب 4 مستويات على الأكثر. المستويات تُعدّ مع الجذر.",
    ],
    alternative: {
      why: "ننزل مع عدد الانعطافات الذي بقي لنا. كل انعطاف يُنقص 1. إذا صار العدد سالبًا نُعيد `false` فورًا، ولا نفحص بقية الشجرة. المعامل `left` هو عدد الانعطافات الذي بقي، و `dir` هو الاتجاه كما في الحل الأول. نبدأ من الجذر مع 0 و `K`.",
      code: `
        public static bool IsZigzagByCheck(BinNode<int> root, int K)
        {
            return Check(root, 0, K);
        }

        public static bool Check(BinNode<int> t, int dir, int left)
        {
            if (t == null)
                return true;
            if (left < 0)
                return false;
            int goLeft = left, goRight = left;
            if (dir == 2)
                goLeft--;
            if (dir == 1)
                goRight--;
            return Check(t.GetLeft(), 1, goLeft) && Check(t.GetRight(), 2, goRight);
        }`,
      run: treeOf("t", EXAM_TREE) + "\nConsole.WriteLine(IsZigzagByCheck(t, 1));\nConsole.WriteLine(IsZigzagByCheck(t, 2));\n" + treeOf("s", 5) + "\nConsole.WriteLine(IsZigzagByCheck(s, 0));", out: "False\nTrue\nTrue",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "لوحة الكرات", figure: "المثال",
      ask: "لعبة لوحة الكرات هي شجرة ثنائية. الكرة تبدأ من الجذر وتنزل حتى ورقة. ورقة «رابحة» هي ورقة نصل إليها بعدد خطوات إلى اليمين أكبر من عدد الخطوات إلى اليسار. اكتب عملية تُعيد عدد الأوراق الرابحة. يمكن أن تكتب عملية مساعدة.",
      signature: "public static int RightExits(BinNode<int> t)",
      input: "شجرة ثنائية `t` غير فارغة.", output: "عدد الأوراق الرابحة.", keep: true,
      before: [{ kind: "tree", label: "المثال: ورقتان رابحتان، 6 و 7", tree: [1, [2, 4, [5, null, 6]], [3, null, 7]] }],
      hints: ["ماذا يجب أن تعرف الورقة عن الطريق الذي وصلنا به إليها؟", "يكفي عدد واحد: نزيد 1 مع كل خطوة إلى اليمين، ونُنقص 1 مع كل خطوة إلى اليسار."],
      steps: ["العملية المساعدة تتلقّى العقدة والفرق `diff`: خطوات اليمين ناقص خطوات اليسار.", "إذا كانت العقدة `null` نُعيد 0.", "إذا كانت ورقة نُعيد 1 عندما `diff > 0`، وإلا 0.", "ننزل إلى اليسار مع `diff - 1`، وإلى اليمين مع `diff + 1`، ونجمع. الجذر يبدأ مع 0."],
      code: `
        public static int RightExits(BinNode<int> t)
        {
            return Exits(t, 0);
        }

        public static int Exits(BinNode<int> t, int diff)
        {
            if (t == null)
                return 0;
            if (!t.HasLeft() && !t.HasRight())
            {
                if (diff > 0)
                    return 1;
                return 0;
            }
            return Exits(t.GetLeft(), diff - 1) + Exits(t.GetRight(), diff + 1);
        }`,
      prove: { run: balls([1, [2, 4, [5, null, 6]], [3, null, 7]]), out: "2" },
      efficiency: "`O(n)` حيث `n` عدد العقد: نزور كل عقدة مرة واحدة.",
      tests: [
        { given: "عقدة واحدة: 0 خطوات إلى كل جهة", run: balls(1), out: "0" },
        { given: "جذر مع ابن أيمن فقط", run: balls([1, null, 2]), out: "1" },
        { given: "خطوة يمين وخطوة يسار: الفرق 0", run: balls([1, null, [2, 3, null]]), out: "0" },
      ],
      mistakes: ["العدّ عند `null` بدل الورقة: لكل ورقة ابنان `null`، فقد تُحسب نفس الورقة مرتين.", "كتابة `diff >= 0`: ورقة بعدد خطوات متساوٍ ليست رابحة."],
    }),
  },
};
