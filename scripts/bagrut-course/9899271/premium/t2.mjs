// DS4 — the layer of «امتحان تجريبي 2» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, FIG, EXERCISE, chainOf, treeOf } from "../../../ds-course/dsl.mjs";
import exam from "../t2.mjs";
import { cut } from "./t1.mjs";

const READING = cut(exam, 1, "Reading");
const GAPS = cut(exam, 1, "Reading", "TempGaps", "Unstable");
const readings = list => "Queue<Reading> q = new Queue<Reading>();\n" + list.map(([s, t]) => `q.Insert(new Reading(${s}, ${t}));`).join("\n");
const DAY = [[7, 14], [12, 21], [30, -2], [7, 14], [12, 25], [30, 9], [12, 18]];
const gaps = list => readings(list) + "\nConsole.WriteLine(TempGaps(q));";
const unstable = list => readings(list) + "\nConsole.WriteLine(Unstable(q));";
const FRAMES = [6, 2, 9, 4, 2, 11, 6, 3, 9, 8];

const RIDE = `
  public class Ride
  {
      private int bike;
      private int km;
      public Ride(int bike, int km) { this.bike = bike; this.km = km; }
      public int GetBike() { return bike; }
      public int GetKm() { return km; }
  }`;
const rides = (list, limit) => "Queue<Ride> q = new Queue<Ride>();\n" + list.map(([b, k]) => `q.Insert(new Ride(${b}, ${k}));`).join("\n") + `\nConsole.WriteLine(NeedService(q, ${limit}));`;

export default {
  1: {
    topic: "دور من الكائنات: تجميع كل قياسات المحطة",
    skills: ["المرور على دور من الكائنات", "أعلى قيمة وأدنى قيمة", "حذف ما عالجناه من الدور", "المقارنة بالمعدّل بلا كسور"],
    level: "متقدّم",
    read: ["m05-l05-p01", "m05-l02-p01", "m02-l06-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("لوّن في الرسم كل قياسات المحطة الأولى في الدَّوْر بلون واحد، ثم قياسات المحطة التالية بلون آخر. اكتب لكل لون: ماذا أحفظ أثناء المرور؟"),
      FIG("الدَّوْر الذي في السؤال: كل عنصر هو (المحطة، الحرارة)", [{ kind: "queue", label: "`qRead`", items: DAY.map(([s, t]) => s + ", " + t) }]),
    ],
    hints: [
      "خذ محطة واحدة فقط. ما القيم التي يجب أن تعرفها كي تحسب فجوة الحرارة؟",
      "عندما تنتهي من محطة، يجب ألّا تلتقي بها مرة ثانية. ماذا تفعل بقياساتها؟ وماذا تفعل بقياسات المحطات الأخرى؟",
      "في البند ب احسب أولًا المجموع والعدد من دَوْر الفجوات، واحفظ الفجوات. لا يمكن أن تحكم على محطة قبل أن تعرف المعدّل.",
    ],
    steps: [
      "نُخرج القياس الأول، ونحفظ رقم محطته في `st`. درجة الحرارة فيه هي بداية `min` وبداية `max`.",
      "نمرّ على باقي الدَّوْر. قياس لنفس المحطة يحدّث `min` و `max`، ولا نُعيده.",
      "قياس لمحطة أخرى ندخله إلى الدَّوْر المساعد `rest`. بعد المرور نُعيده إلى `qRead`.",
      "ندخل إلى النتيجة كائنًا جديدًا: رقم المحطة والفجوة `max - min`. نكرّر حتى يفرغ `qRead`.",
      "في البند ب نستدعي `TempGaps` مرة واحدة، ونمرّ على دَوْر الفجوات: نجمعها في `sum` ونعدّ المحطات في `count`.",
      "نمرّ مرة ثانية ونختار كل محطة تحقّق `gap * count > sum`. هذا نفس الشرط «الفجوة أكبر من المعدّل»، لكن بلا قسمة وبلا كسور.",
    ],
    efficiency: "نسمّي عدد القياسات `n` وعدد المحطات `k`. لكل محطة نمرّ على القياسات الباقية: `O(n·k)`. أسوأ حالة: كل قياس لمحطة مختلفة، وعندها `O(n²)`. في `Unstable` نستدعي `TempGaps` مرة واحدة، ثم نمرّ مرتين على `k` فجوات: `O(n²) + O(n) = O(n²)`.",
    trace: { code: cut(exam, 1, "TempGaps"), lib: READING, run: gaps([[7, 14], [12, 21], [7, 10]]), given: "الدَّوْر فيه ثلاثة قياسات: `(7,14)` ثم `(12,21)` ثم `(7,10)`.", max: 150 },
    after: [{ kind: "queue", label: "الدَّوْر الذي تُعيده `TempGaps`", items: ["7, 0", "12, 7", "30, 11"] }, { kind: "queue", label: "`qRead` بعد العملية: فارغ", items: [] }],
    tests: [
      { code: GAPS, given: "دَوْر السؤال: `TempGaps`", run: gaps(DAY), out: "[(7, 0),(12, 7),(30, 11)]" },
      { code: GAPS, given: "دَوْر السؤال: `Unstable`", run: unstable(DAY), out: "[12,30]" },
      { code: GAPS, given: "قياس واحد فقط: `(3,20)`", run: gaps([[3, 20]]) + "\n" + unstable([[3, 20]]).replaceAll("q.", "r.").replace("> q ", "> r ").replace("(q)", "(r)"), out: "[(3, 0)]\n[]" },
      { code: GAPS, given: "كل الدرجات سالبة: `(1,-5)`، `(1,-9)`", run: gaps([[1, -5], [1, -9]]), out: "[(1, 4)]" },
      { code: GAPS, given: "معدّل مع كسر: الفجوات 2 و 1", run: unstable([[1, 10], [1, 12], [2, 5], [2, 6]]), out: "[1]" },
    ],
    mistakes: [
      "البدء مع `max = 0` أو `min = 0`: محطة كل درجاتها سالبة تحصل على أعلى درجة 0 لم تُقَس أبدًا. نبدأ من القياس الأول.",
      "إعادة قياسات المحطة التي عالجناها إلى الدَّوْر: تظهر المحطة في النتيجة أكثر من مرة.",
      "حساب المعدّل بحسب عدد القياسات: كل محطة تُعدّ مرة واحدة، فنقسم على عدد المحطات.",
      "استعمال دَوْر الفجوات مرة ثانية بعد أن أفرغناه في حساب المجموع: يجب أن نحفظ الكائنات في دَوْر آخر.",
    ],
    alternative: {
      why: "ننقل القياسات مرة واحدة إلى دَوْر `all` ونعدّها، ثم نعمل عليه وحده. في كل دورة نُخرج عددًا معروفًا من القياسات: قياس لمحطة أخرى يعود فورًا إلى النهاية، وقياس لنفس المحطة لا يعود. النجاعة هي نفسها: `O(n·k)`.",
      lib: READING,
      code: `
        public static Queue<Reading> TempGapsRotate(Queue<Reading> q)
        {
            Queue<Reading> all = new Queue<Reading>();
            int n = 0;
            while (!q.IsEmpty())
            {
                all.Insert(q.Remove());
                n++;
            }
            Queue<Reading> result = new Queue<Reading>();
            while (n > 0)
            {
                Reading first = all.Remove();
                int st = first.GetStation();
                int min = first.GetTemp(), max = first.GetTemp();
                int left = 0;
                for (int i = 1; i < n; i++)
                {
                    Reading r = all.Remove();
                    if (r.GetStation() == st)
                    {
                        if (r.GetTemp() < min) min = r.GetTemp();
                        if (r.GetTemp() > max) max = r.GetTemp();
                    }
                    else
                    {
                        all.Insert(r);
                        left++;
                    }
                }
                n = left;
                result.Insert(new Reading(st, max - min));
            }
            return result;
        }`,
      run: gaps(DAY).replace("TempGaps(q)", "TempGapsRotate(q)"), out: "[(7, 0),(12, 7),(30, 11)]",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "درّاجات تحتاج إلى صيانة",
      ask: "في الدَّوْر `q` كائنات من الفئة `Ride`. كل كائن هو رحلة: رقم الدرّاجة `bike` والمسافة `km`. نفس الدرّاجة قد تظهر في رحلات كثيرة، في أماكن مختلفة. اكتب عملية تُعيد دَوْرًا جديدًا فيه أرقام الدرّاجات التي مجموع مسافاتها أكبر من `limit`، كل رقم مرة واحدة. يجب أن يعود الدَّوْر `q` كما كان. لا تستعمل مصفوفة أو قائمة.",
      signature: RIDE + "\n\n  public static Queue<int> NeedService(Queue<Ride> q, int limit)",
      input: "دَوْر رحلات `q`، وقد يكون فارغًا، وعدد `limit`.", output: "دَوْر جديد فيه أرقام الدرّاجات، بترتيب أول ظهور.", keep: true,
      before: [{ kind: "queue", label: "المثال: (الدرّاجة، المسافة)، `limit = 10`", items: ["4, 6", "9, 3", "4, 7", "2, 12"] }],
      after: [{ kind: "queue", label: "النتيجة", items: [4, 2] }],
      hints: ["هل يمكن أن تحكم على درّاجة بعد رحلة واحدة؟", "عالج درّاجة واحدة في كل مرة: اجمع كل رحلاتها وأخرجها من الدَّوْر، ثم انتقل إلى الدرّاجة التالية.", "العمل يُفرغ الدَّوْر. ماذا تحضّر قبل أن تبدأ كي تُعيد `q` في النهاية؟"],
      steps: ["ننسخ الرحلات إلى دَوْرين: `work` للعمل، و `save` نُعيد منه `q` في النهاية.", "نُخرج من `work` الرحلة الأولى، ونحفظ رقم الدرّاجة، ونبدأ المجموع من مسافتها.", "نمرّ على باقي `work`: رحلة لنفس الدرّاجة نضيف مسافتها ولا نحفظها، ورحلة أخرى تدخل الدَّوْر `rest`.", "إذا كان المجموع أكبر من `limit` ندخل رقم الدرّاجة إلى النتيجة. ثم يصبح `rest` هو `work`، ونكرّر حتى يفرغ.", "نُعيد الرحلات من `save` إلى `q`، فيعود الدَّوْر كما كان."],
      code: `
        public static Queue<int> NeedService(Queue<Ride> q, int limit)
        {
            Queue<Ride> work = new Queue<Ride>(), save = new Queue<Ride>();
            while (!q.IsEmpty())
            {
                Ride r = q.Remove();
                work.Insert(r);
                save.Insert(r);
            }
            Queue<int> result = new Queue<int>();
            while (!work.IsEmpty())
            {
                Ride first = work.Remove();
                int bike = first.GetBike(), sum = first.GetKm();
                Queue<Ride> rest = new Queue<Ride>();
                while (!work.IsEmpty())
                {
                    Ride r = work.Remove();
                    if (r.GetBike() == bike)
                        sum += r.GetKm();
                    else
                        rest.Insert(r);
                }
                if (sum > limit)
                    result.Insert(bike);
                work = rest;
            }
            while (!save.IsEmpty())
                q.Insert(save.Remove());
            return result;
        }`,
      lib: RIDE,
      prove: { lib: RIDE, run: rides([[4, 6], [9, 3], [4, 7], [2, 12]], 10) + "\nwhile (!q.IsEmpty())\n{\n    Ride r = q.Remove();\n    Console.Write(r.GetBike() + \" \" + r.GetKm() + \"; \");\n}", out: "[4,2]\n4 6; 9 3; 4 7; 2 12;" },
      efficiency: "`O(n²)` في أسوأ حالة، حيث `n` عدد الرحلات: كل رحلة لدرّاجة مختلفة.",
      tests: [
        { given: "دَوْر فارغ", run: rides([], 10), out: "[]" },
        { given: "المجموع يساوي `limit` بالضبط: `(5,4)`، `(5,6)`", run: rides([[5, 4], [5, 6]], 10), out: "[]" },
        { given: "كل الرحلات لدرّاجة واحدة", run: rides([[8, 5], [8, 5], [8, 5]], 10), out: "[8]" },
      ],
      mistakes: ["فحص `sum > limit` داخل المرور: قد يدخل رقم الدرّاجة إلى النتيجة عدة مرات.", "كتابة `work = q` بدل النسخ: الاسمان يشيران إلى نفس الدَّوْر، فعندما يفرغ `work` يفرغ `q` أيضًا."],
    }),
  },
  2: {
    topic: "سلسلة حلقات: مجموع القيم بين حلقتين متساويتين",
    skills: ["مؤشّر مساعد", "المجموع أثناء المرور", "البحث عن الأكبر مع حالة تساوٍ", "استعمال عملية داخل عملية"],
    level: "متوسط",
    read: ["m03-l02-p01", "m03-l03-p01", "m02-l06-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ضع إصبعك على بداية السلسلة، وابحث عن العدد 2. متى تبدأ الجمع؟ متى تتوقف؟ ماذا يحدث إذا وصلت إلى `null` ولم تجد 2 مرة ثانية؟"),
      FIG("مثال الامتحان: طرفا الإطار للعدد 2", [{ kind: "chain", label: "`lst`: وزن هذا الإطار `9 + 4 = 13`", items: FRAMES, pointers: [["lst", 0]], hi: [1, 4] }]),
    ],
    hints: [
      "في البند أ يوجد مروران واحد بعد الآخر. ماذا يفعل الأول، وماذا يفعل الثاني؟",
      "تقدّم حتى الظهور الأول، ثم خطوة واحدة بعده. من هنا اجمع كل قيمة، وقبل أن تجمعها اسأل: هل هي الطرف الثاني؟",
      "في البند ب احفظ شيئين: أكبر وزن حتى الآن، والعدد صاحب هذا الوزن. فكّر جيدًا بأي وزن تبدأ، لأن إطارًا وزنه 0 هو إطار حقيقي.",
    ],
    steps: [
      "نستعمل مؤشّرًا مساعدًا `p`، فتبقى السلسلة كما كانت. نتقدّم حتى أول حلقة قيمتها `num`.",
      "نتقدّم حلقة واحدة، ونبدأ الجمع من 0.",
      "إذا وصلنا إلى حلقة قيمتها `num` فهي الطرف الثاني: نُعيد المجموع قبل أن نضيف قيمتها.",
      "إذا وصلنا إلى `null` فلا يوجد إطار، ونُعيد `-1`.",
      "في البند ب نبدأ مع `bestWeight = -1`. هكذا يربح إطار وزنه 0 على «لا يوجد إطار».",
      "لكل حلقة نحسب وزن الإطار لقيمتها، ونستبدل الأفضل فقط إذا كان الوزن أكبر. عند التساوي يبقى العدد الذي ظهر أولًا.",
    ],
    efficiency: "نسمّي عدد الحلقات `n`. تمرّ `FrameWeight` على السلسلة مرة واحدة على الأكثر: `O(n)`. تستدعيها `Heaviest` لكل حلقة، أي `n` مرات: `O(n²)`.",
    trace: { code: cut(exam, 2, "FrameWeight", "Heaviest"), run: chainOf("lst", "int", [2, 5, 2]) + "\nConsole.WriteLine(Heaviest(lst));", given: "السلسلة `lst → 2 → 5 → 2 → null`.", max: 150 },
    after: [{ kind: "chain", label: "`lst` بعد العمليتين: لم تتغيّر", items: FRAMES, pointers: [["lst", 0]] }],
    tests: [
      { given: "سلسلة السؤال: `FrameWeight(lst, 6)` ثم `Heaviest(lst)`", run: chainOf("lst", "int", FRAMES) + "\nConsole.WriteLine(FrameWeight(lst, 6));\nConsole.WriteLine(Heaviest(lst));", out: "28\n6" },
      { given: "العدد في آخر حلقة فقط: `FrameWeight(lst, 8)`", run: chainOf("lst", "int", FRAMES) + "\nConsole.WriteLine(FrameWeight(lst, 8));", out: "-1" },
      { given: "إطار واحد وزنه 0: `4 → 9 → 9`", run: chainOf("lst", "int", [4, 9, 9]) + "\nConsole.WriteLine(Heaviest(lst));", out: "9" },
      { given: "لا يوجد أي إطار: `1 → 2 → 3`", run: chainOf("lst", "int", [1, 2, 3]) + "\nConsole.WriteLine(Heaviest(lst));", out: "-1" },
      { given: "حلقة واحدة: `7`", run: chainOf("lst", "int", [7]) + "\nConsole.WriteLine(FrameWeight(lst, 7));\nConsole.WriteLine(Heaviest(lst));", out: "-1\n-1" },
    ],
    mistakes: [
      "البدء مع `bestWeight = 0`: إذا كان الإطار الوحيد وزنه 0، تُعيد العملية `-1` بدل العدد.",
      "الجمع قبل الفحص: تدخل قيمة الطرف الثاني في المجموع، والوزن هو ما بين الطرفين فقط.",
      "استعمال `>=` بدل `>` في البند ب: عند التساوي نحصل على العدد الذي ظهر متأخرًا.",
      "نسيان الخطوة بعد الظهور الأول: نقف على الطرف الأول، فنظنّ فورًا أنه الطرف الثاني ونُعيد 0.",
    ],
    alternative: {
      why: "في البند ب نبدأ الجمع من الحلقة `p` نفسها، بلا بحث جديد من أول السلسلة. إذا كانت `p` هي الظهور الثاني، نصل إلى `null` ولا نجد إطارًا. الدرجة تبقى `O(n²)`، لكن عدد الخطوات أقل.",
      code: `
        public static int HeaviestFromHere(Node<int> lst)
        {
            int best = -1, bestWeight = -1;
            for (Node<int> p = lst; p != null; p = p.GetNext())
            {
                int sum = 0;
                Node<int> r = p.GetNext();
                while (r != null && r.GetValue() != p.GetValue())
                {
                    sum += r.GetValue();
                    r = r.GetNext();
                }
                if (r != null && sum > bestWeight)
                {
                    bestWeight = sum;
                    best = p.GetValue();
                }
            }
            return best;
        }`,
      run: chainOf("a", "int", FRAMES) + "\nConsole.WriteLine(HeaviestFromHere(a));\n" + chainOf("b", "int", [4, 9, 9]) + "\nConsole.WriteLine(HeaviestFromHere(b));\n" + chainOf("c", "int", [1, 2, 3]) + "\nConsole.WriteLine(HeaviestFromHere(c));", out: "6\n9\n-1",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "أفضل وردية في المصنع", figure: "المثال",
      ask: "سلسلة تسجّل إنتاج مصنع. عدد موجب هو كمية أُنتجت، والعدد 0 يعني أن العمال تبدّلوا. «وردية كاملة» هي كل الكميات بين صفرين متتاليين (لا يوجد صفر آخر بينهما). اكتب عملية تُعيد أكبر مجموع لوردية كاملة. إذا كان في السلسلة أقل من صفرين تُعيد `-1`. ما قبل الصفر الأول وما بعد الصفر الأخير لا يُحسب.",
      signature: "public static int BestShift(Node<int> lst)",
      input: "سلسلة `lst` من أعداد موجبة وأصفار، وقد تكون فارغة.", output: "أكبر مجموع بين صفرين متتاليين، أو `-1`.", keep: true,
      before: [{ kind: "chain", label: "المثال: المجموعان هما 7 و 6، والنتيجة 7", items: [9, 0, 3, 4, 0, 6, 0, 8], pointers: [["lst", 0]], hi: [1, 4, 6] }],
      hints: ["متى تعرف أن الوردية انتهت؟", "الصفر الذي ينهي وردية يبدأ أيضًا الوردية التالية. ما القيمة التي يرجع إليها المجموع؟"],
      steps: ["نحفظ `sum = -1` حتى نصل إلى الصفر الأول: لم تبدأ أي وردية كاملة.", "عند كل صفر: إذا كانت وردية مفتوحة نقارن مجموعها مع `best`. ثم نفتح وردية جديدة مع `sum = 0`.", "عند عدد موجب نضيفه فقط إذا كانت وردية مفتوحة.", "ما بعد الصفر الأخير لا يُقارن، لأننا نقارن عند الصفر فقط."],
      code: `
        public static int BestShift(Node<int> lst)
        {
            int best = -1, sum = -1;
            Node<int> p = lst;
            while (p != null)
            {
                if (p.GetValue() == 0)
                {
                    if (sum > best)
                        best = sum;
                    sum = 0;
                }
                else if (sum >= 0)
                    sum += p.GetValue();
                p = p.GetNext();
            }
            return best;
        }`,
      prove: { run: chainOf("lst", "int", [9, 0, 3, 4, 0, 6, 0, 8]) + "\nConsole.WriteLine(BestShift(lst));", out: "7" },
      efficiency: "`O(n)` حيث `n` عدد الحلقات: مرور واحد.",
      tests: [
        { given: "سلسلة فارغة", run: chainOf("lst", "int", []) + "\nConsole.WriteLine(BestShift(lst));", out: "-1" },
        { given: "صفر واحد: `5 → 0 → 9`", run: chainOf("lst", "int", [5, 0, 9]) + "\nConsole.WriteLine(BestShift(lst));", out: "-1" },
        { given: "صفران متلاصقان: `5 → 0 → 0 → 9`", run: chainOf("lst", "int", [5, 0, 0, 9]) + "\nConsole.WriteLine(BestShift(lst));", out: "0" },
      ],
      mistakes: ["حساب ما بعد الصفر الأخير: هذه الوردية لم تنتهِ.", "البدء مع `sum = 0`: الكميات قبل الصفر الأول تُحسب ورديةً كاملة بالخطأ."],
    }),
  },
  3: {
    topic: "شجرة ثنائية: إضافة ابنين إلى ورقة، ثم بناء تراجعي",
    skills: ["إيجاد قوّة لـ 2 بمضاعفة عدد", "إضافة ابنين إلى ورقة", "تتبّع بناء شجرة", "شرح عمل العملية بالكلمات"],
    level: "متوسط",
    read: ["m06-l02-p02", "m06-l03-p01", "m02-l03-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("اكتب بالترتيب قوى 2: كل عدد هو ضعف العدد الذي قبله. ضع 100 في مكانها بين هذه الأعداد، وانظر أي عدد يقع قبلها مباشرة. ثم ارسم الابنين."),
      FIG("مثال الامتحان: الورقة 100 قبل `SplitPower` وبعدها", [{ kind: "tree", label: "قبل", tree: 100 }, { kind: "tree", label: "بعد", tree: [100, 64, 36] }]),
    ],
    hints: [
      "من أي عدد تبدأ، وبماذا تضرب كل مرة، كي تمرّ على كل قوى 2؟",
      "المطلوب آخر قوّة لا تزال أصغر من قيمة الورقة. افحص القوّة التالية قبل أن تنتقل إليها.",
      "في البند ب افحص بعد كل تقسيم: أي ابن يمكن أن ينقسم مرة أخرى؟ الابن الآخر يبقى ورقة.",
    ],
    steps: [
      "إذا كانت القيمة `v` قوّة لـ 2 نُعيد `false`.",
      "نبدأ من `p = 1` ونضاعفه ما دام ضعفه أصغر من `v`. عند التوقف يكون `p` أكبر قوّة لـ 2 أصغر من `v`.",
      "الابن الأيسر هو `p`، والابن الأيمن هو `v - p`. نُعيد `true`.",
      "نكتب الشرط `p < v - p` بدل `p * 2 < v`. المعنى نفسه، لكن الضرب في 2 قد يتجاوز مدى `int` عندما تكون `v` كبيرة جدًّا.",
      "تتبّع `Build` للعدد 92: يصبح 64 و 28. ثم 28 يصبح 16 و 12. ثم 12 يصبح 8 و 4. كل الأوراق قوى لـ 2، فنتوقف.",
      "الشرح: `Build` تفكّك العدد إلى قوى 2 مختلفة مجموعها هو العدد. الأوراق هي هذه القوى.",
    ],
    efficiency: "نسمّي قيمة الورقة `v`. المضاعفة تصل إلى `v` بعد نحو `log v` خطوات، إذن `SplitPower` هي `O(log v)`. في `Build` ورقة لكل خانة 1 في كتابة العدد بالثنائي، أي نحو `log v` أوراق في أسوأ حالة. كل تقسيم يكلّف `O(log v)`، إذن `O(log² v)`.",
    trace: { code: cut(exam, 3, "SplitPower", "Build"), lib: cut(exam, 3, "IsPowerOfTwo"), quiet: ["IsPowerOfTwo"], run: treeOf("tr", 7) + "\nBuild(tr);", given: "ورقة `tr` قيمتها 7. العملية `IsPowerOfTwo` تعمل بلا خطوات.", max: 150 },
    after: [{ kind: "tree", label: "الشجرة بعد `Build` للعدد 92", tree: [92, 64, [28, 16, [12, 8, 4]]] }],
    tests: [
      { given: "السؤال: `Build` لورقة قيمتها 92", run: treeOf("tr", 92) + "\nBuild(tr);\nConsole.WriteLine(ShowTree(tr));", out: "92(64, 28(16, 12(8, 4)))" },
      { given: "أصغر عدد ينقسم: 3", run: treeOf("tr", 3) + "\nConsole.WriteLine(SplitPower(tr));\nConsole.WriteLine(ShowTree(tr));", out: "True\n3(2, 1)" },
      { given: "واحد بعد قوّة لـ 2: 65", run: treeOf("tr", 65) + "\nConsole.WriteLine(SplitPower(tr));\nConsole.WriteLine(ShowTree(tr));", out: "True\n65(64, 1)" },
      { given: "قوّة لـ 2 في `Build`: 16", run: treeOf("tr", 16) + "\nBuild(tr);\nConsole.WriteLine(ShowTree(tr));", out: "16" },
      { given: "عدد كبير جدًّا: 1500000000", run: treeOf("tr", 1500000000) + "\nConsole.WriteLine(SplitPower(tr));\nConsole.WriteLine(ShowTree(tr));", out: "True\n1500000000(1073741824, 426258176)" },
    ],
    mistakes: [
      "المضاعفة ما دام `p < v`: نتجاوز القوّة المطلوبة. للعدد 100 نحصل على 128 بدل 64، والابن الأيمن يصبح سالبًا.",
      "تبديل الابنين: القوّة إلى اليسار والباقي إلى اليمين.",
      "عدم فحص قوّة لـ 2 في البداية: الورقة 8 تنقسم إلى 4 و 4، مع أن المطلوب ألّا تتغيّر.",
      "التوقف بعد التقسيم الأول في رسم `Build`: يجب أن نستمر ما دام في الشجرة ورقة ليست قوّة لـ 2.",
    ],
    alternative: {
      why: "ننزل من `v - 1` واحدًا واحدًا حتى نجد قوّة لـ 2، بمساعدة `IsPowerOfTwo` المعطاة. الحل صحيح وقصير، لكنه بطيء: قد نفحص نحو نصف الأعداد حتى `v`، بدل `log v` خطوات.",
      code: `
        public static bool SplitPowerDown(BinNode<int> tr)
        {
            int v = tr.GetValue();
            if (IsPowerOfTwo(v))
                return false;
            int p = v - 1;
            while (!IsPowerOfTwo(p))
                p--;
            tr.SetLeft(new BinNode<int>(p));
            tr.SetRight(new BinNode<int>(v - p));
            return true;
        }`,
      lib: cut(exam, 3, "IsPowerOfTwo"),
      run: treeOf("a", 100) + "\nConsole.WriteLine(SplitPowerDown(a));\nConsole.WriteLine(a.GetLeft().GetValue() + \" \" + a.GetRight().GetValue());\n" + treeOf("b", 8) + "\nConsole.WriteLine(SplitPowerDown(b));", out: "True\n64 36\nFalse",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "شجرة العوامل",
      ask: "«عدد أوّلي» هو عدد أكبر من 1 يقبل القسمة على 1 وعلى نفسه فقط. في الورقة `tr` عدد أكبر من 1. إذا كان العدد أوّليًّا لا نغيّر شيئًا. وإلا نضيف ابنين: الأيسر هو أصغر قاسم للعدد أكبر من 1، والأيمن هو ناتج قسمة العدد على هذا القاسم. ثم نكرّر العمل على الابن الأيمن. اكتب عملية تبني الشجرة وتُعيد عدد الأوراق.",
      signature: "public static int BuildFactors(BinNode<int> tr)",
      input: "ورقة `tr` قيمتها أكبر من 1.", output: "عدد الأوراق، أي عدد العوامل الأوّلية مع التكرار.", keep: false, keepNote: "تضيف العملية عقدًا تحت `tr`.",
      before: [{ kind: "tree", label: "قبل", tree: 60 }],
      after: [{ kind: "tree", label: "بعد: 4 أوراق", tree: [60, 2, [30, 2, [15, 3, 5]]] }],
      hints: ["كيف تجد أصغر قاسم أكبر من 1؟ من أي عدد تبدأ؟", "إذا كان أصغر قاسم هو العدد نفسه، فماذا نعرف عن العدد؟", "أصغر قاسم هو دائمًا عدد أوّلي. إذن أي ابن يحتاج إلى استدعاء جديد؟"],
      steps: ["نبدأ من `f = 2` ونزيده حتى يقسم `v` بلا باقٍ.", "إذا كان `f == v` فالعدد أوّلي، والورقة تبقى كما هي. نُعيد 1.", "وإلا نضيف ابنًا أيسر `f` وابنًا أيمن `v / f`.", "الابن الأيسر ورقة، فنعدّه 1. نستدعي العملية للابن الأيمن ونجمع."],
      code: `
        public static int BuildFactors(BinNode<int> tr)
        {
            int v = tr.GetValue();
            int f = 2;
            while (v % f != 0)
                f++;
            if (f == v)
                return 1;
            tr.SetLeft(new BinNode<int>(f));
            tr.SetRight(new BinNode<int>(v / f));
            return 1 + BuildFactors(tr.GetRight());
        }`,
      prove: { run: treeOf("tr", 60) + "\nConsole.WriteLine(BuildFactors(tr));\nConsole.WriteLine(tr.GetLeft().GetValue() + \" \" + tr.GetRight().GetValue());", out: "4\n2 30" },
      efficiency: "أسوأ حالة: `v` عدد أوّلي، وعندها نفحص كل الأعداد من 2 حتى `v`، إذن `O(v)`.",
      tests: [
        { given: "عدد أوّلي: 13", run: treeOf("tr", 13) + "\nConsole.WriteLine(BuildFactors(tr));\nConsole.WriteLine(tr.HasLeft());", out: "1\nFalse" },
        { given: "أصغر عدد: 2", run: treeOf("tr", 2) + "\nConsole.WriteLine(BuildFactors(tr));", out: "1" },
        { given: "نفس العامل يتكرّر: 32", run: treeOf("tr", 32) + "\nConsole.WriteLine(BuildFactors(tr));", out: "5" },
      ],
      mistakes: ["البدء من `f = 1`: العدد 1 يقسم كل عدد، فيبقى الابن الأيمن مثل الأب، والعملية لا تتوقف."],
    }),
  },
};
