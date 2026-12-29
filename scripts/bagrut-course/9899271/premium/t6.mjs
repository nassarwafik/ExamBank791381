// DS4 — the layer of «امتحان تجريبي 6» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, FIG, EXERCISE, chainOf, treeOf } from "../../../ds-course/dsl.mjs";

const EXAM_JOBS = [[2041, 2], [3310, 5], [1187, 5], [4402, 12], [2390, 20], [5120, 40]];
const show = jobs => jobs.map(([c, p]) => c + "(" + p + ")");
const jobs = v => "PrintQueue pq = new PrintQueue();\n" + v.map(([c, p]) => `pq.AddJob(new PrintJob(${c}, ${p}));\n`).join("");
const PRINT_JOB = `
  public class PrintJob
  {
      private int code;
      private int pages;
      public PrintJob(int code, int pages) { this.code = code; this.pages = pages; }
      public int GetCode() { return code; }
      public int GetPages() { return pages; }
      public void SetPages(int pages) { this.pages = pages; }
      public override string ToString() { return code + "(" + pages + ")"; }
  }`;

const PARCEL = `
  public class Parcel
  {
      private string code;
      private int weight;
      public Parcel(string code, int weight) { this.code = code; this.weight = weight; }
      public string GetCode() { return code; }
      public int GetWeight() { return weight; }
      public override string ToString() { return code + "(" + weight + ")"; }
  }`;
const MAKE = `
  static Truck Make(int[] weights)
  {
      Node<Parcel> first = null;
      for (int i = weights.Length - 1; i >= 0; i--)
          first = new Node<Parcel>(new Parcel("P" + (i + 1), weights[i]), first);
      return new Truck(first);
  }`;
const EXAM_W = [12, 7, 12, 5, 12, 7, 12];
const truck = v => `Truck t = Make(new int[] { ${v.join(", ")} });\n`;
const from = (v, w, k) => truck(v) + `Console.WriteLine(t.RemoveFrom(${w}, ${k}));\nConsole.WriteLine(t);`;
const repeats = v => truck(v) + "Console.WriteLine(t.RemoveRepeats());\nConsole.WriteLine(t);";

const PRINT = `
  static void Print(Node<char> p)
  {
      while (p != null)
      {
          Console.Write(p.GetValue());
          p = p.GetNext();
      }
      Console.WriteLine();
  }`;

const EXAM_T = [1, 2, [3, [4, [5, null, 7], 6], null]];
const SUGGESTED = [1, [2, [4, 8, null], 5], [3, [6, null, 9], [7, 10, null]]];
const sparse = (t, k) => treeOf("root", t) + `\nConsole.WriteLine(IsSparseK(root, ${k}));`;


const BOOKING = `
  public class Booking
  {
      private int start;
      private int end;
      public Booking(int start, int end) { this.start = start; this.end = end; }
      public int GetStart() { return start; }
      public int GetEnd() { return end; }
      public override string ToString() { return start + "-" + end; }
  }`;
const book = (v, s, e) => "Queue<Booking> q = new Queue<Booking>();\n" + v.map(([a, b]) => `q.Insert(new Booking(${a}, ${b}));\n`).join("") + `Console.WriteLine(AddBooking(q, new Booking(${s}, ${e})));\nConsole.WriteLine(q);`;
export default {
  1: {
    topic: "دَوْر مرتّب: إدخال عمل في مكانه ودمج عملين",
    skills: ["إدخال في دَوْر مرتّب", "الحفاظ على ترتيب الأعمال المتساوية", "إخراج أعمال محدّدة من دَوْر", "استعمال عملية داخل عملية"],
    level: "متوسط",
    read: ["m05-l05-p01", "m05-l02-p01", "m05-l01-p02"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم الدَّوْر، واكتب في كل خانة رمز العمل وعدد صفحاته. بجانبه ارسم دَوْرًا مساعدًا فارغًا: من الدَّوْر نستطيع أن نُخرج من الرأس فقط."),
      FIG("دَوْر المثال، والعمل الجديد خارج الدَّوْر", [
        { kind: "queue", label: "`q`: رمز العمل وعدد صفحاته", items: show(EXAM_JOBS) },
        { kind: "queue", label: "دَوْر مساعد `temp`", items: [] },
      ]),
    ],
    hints: [
      "لا نستطيع أن نُدخل عملًا في وسط الدَّوْر. إلى أين ننقل الأعمال التي قبل المكان المناسب؟",
      "قف على كل عمل تُخرجه واسأل: هل يُطبع قبل `job` أم بعده؟ ماذا تقرّر عندما يتساوى عدد الصفحات؟ وماذا إذا انتهى الدَّوْر ولم تُدخل `job`؟",
      "في البند ب احفظ العملين في متغيّرين عندما تلتقي بهما. لا تعرف أيّهما يأتي أوّلًا. بعد المرور كله تعرف عدد الصفحات الجديد.",
    ],
    steps: [
      "ننقل الأعمال من `q` إلى دَوْر مساعد بالترتيب، ونحفظ في `done` هل أدخلنا `job`.",
      "عندما نصل إلى أوّل عمل عدد صفحاته أكبر من عدد صفحات `job`، نُدخل `job` قبله.",
      "الأعمال التي تساويه بعدد الصفحات أُرسلت قبله، لذلك تبقى قبله.",
      "إذا انتهى الدَّوْر ولم نُدخل `job`، نُدخله في النهاية. ثم يصبح الدَّوْر المساعد هو `q`.",
      "في البند ب ننقل كل الأعمال ما عدا العملين، ونحفظهما في `job1` و `job2`.",
      "نُضيف إلى `job1` صفحات `job2`، ونستدعي `AddJob(job1)`. هذه العملية تضعه بعد كل الأعمال المساوية، كما يطلب السؤال.",
    ],
    efficiency: "نسمّي عدد الأعمال في الدَّوْر `n`. في `AddJob` كل عمل يخرج مرّة ويدخل مرّة: `O(n)`. في `Combine` مرور واحد، ثم استدعاء واحد للعملية `AddJob`: `O(n) + O(n) = O(n)`.",
    trace: {
      code: `
        public class PrintQueue
        {
            private Queue<PrintJob> q;
            public PrintQueue(Queue<PrintJob> q) { this.q = q; }

            public void AddJob(PrintJob job)
            {
                Queue<PrintJob> temp = new Queue<PrintJob>();
                bool done = false;
                while (!q.IsEmpty())
                {
                    PrintJob x = q.Remove();
                    if (!done && x.GetPages() > job.GetPages())
                    {
                        temp.Insert(job);
                        done = true;
                    }
                    temp.Insert(x);
                }
                if (!done)
                    temp.Insert(job);
                q = temp;
            }

            public void Combine(int code1, int code2)
            {
                Queue<PrintJob> temp = new Queue<PrintJob>();
                PrintJob job1 = null, job2 = null;
                while (!q.IsEmpty())
                {
                    PrintJob x = q.Remove();
                    if (x.GetCode() == code1)
                        job1 = x;
                    else if (x.GetCode() == code2)
                        job2 = x;
                    else
                        temp.Insert(x);
                }
                q = temp;
                job1.SetPages(job1.GetPages() + job2.GetPages());
                AddJob(job1);
            }

            public override string ToString() { return q.ToString(); }
        }`,
      lib: PRINT_JOB, quiet: ["GetCode", "GetPages", "SetPages"],
      run: "Queue<PrintJob> d = new Queue<PrintJob>();\nd.Insert(new PrintJob(11, 2));\nd.Insert(new PrintJob(12, 5));\nd.Insert(new PrintJob(13, 7));\nd.Insert(new PrintJob(14, 9));\nPrintQueue pq = new PrintQueue(d);\npq.Combine(12, 11);\nConsole.WriteLine(pq);",
      given: "الدَّوْر `11(2), 12(5), 13(7), 14(9)`، والاستدعاء `Combine(12, 11)`. يصبح في العمل 12 عدد صفحات يساوي 7، مثل العمل 13. أضفنا عملية بنائية كي نبدأ من دَوْر جاهز.", max: 150,
    },
    after: [
      { kind: "queue", label: "بعد إدخال العمل 6075 وفيه 5 صفحات", items: ["2041(2)", "3310(5)", "1187(5)", "6075(5)", "4402(12)", "2390(20)", "5120(40)"] },
      { kind: "queue", label: "بعد `Combine(3310, 2041)`", items: ["1187(5)", "6075(5)", "3310(7)", "4402(12)", "2390(20)", "5120(40)"] },
    ],
    tests: [
      { given: "إدخال إلى دَوْر فارغ", run: jobs([[1, 5]]) + "Console.WriteLine(pq);", out: "[1(5)]" },
      { given: "إدخال إلى الرأس: عمل فيه صفحة واحدة", run: jobs([[1, 4], [2, 6], [3, 1]]) + "Console.WriteLine(pq);", out: "[3(1),1(4),2(6)]" },
      { given: "إدخال إلى النهاية، مع عمل مساوٍ في النهاية", run: jobs([[1, 4], [2, 6], [3, 6]]) + "Console.WriteLine(pq);", out: "[1(4),2(6),3(6)]" },
      { given: "`Combine(3, 1)`: العمل `code2` يأتي في الدَّوْر قبل `code1`", run: jobs([[1, 2], [2, 4], [3, 5], [4, 6]]) + "pq.Combine(3, 1);\nConsole.WriteLine(pq);", out: "[2(4),4(6),3(7)]" },
      { given: "`Combine(1, 2)`: في الدَّوْر عملان فقط", run: jobs([[1, 2], [2, 4]]) + "pq.Combine(1, 2);\nConsole.WriteLine(pq);", out: "[1(6)]" },
    ],
    mistakes: [
      "كتابة `>=` بدل `>`: العمل الجديد يدخل قبل أعمال مساوية أُرسلت قبله.",
      "نسيان الإدخال بعد الحلقة: عمل فيه صفحات أكثر من كل الأعمال يضيع ولا يدخل إلى الدَّوْر.",
      "حذف `done` من الشرط: يدخل `job` مرّة قبل كل عمل أكبر منه.",
      "ترك العمل `code1` في مكانه بعد إضافة الصفحات: الدَّوْر لا يبقى مرتّبًا.",
      "البحث عن `code2` بعد `code1` فقط: إذا كان `code2` أقرب إلى الرأس لا نجده.",
    ],
    alternative: {
      why: "بلا المتغيّر `done`: ننظر إلى الرأس قبل أن نُخرجه. الحلقة الأولى تنقل الأعمال التي تُطبع قبل `job`، ثم نُدخل `job`، والحلقة الثانية تنقل الباقي. حالة النهاية تُحلّ وحدها.",
      code: `
        public class PrintQueue
        {
            private Queue<PrintJob> q = new Queue<PrintJob>();

            public void AddJob(PrintJob job)
            {
                Queue<PrintJob> temp = new Queue<PrintJob>();
                while (!q.IsEmpty() && q.Head().GetPages() <= job.GetPages())
                    temp.Insert(q.Remove());
                temp.Insert(job);
                while (!q.IsEmpty())
                    temp.Insert(q.Remove());
                q = temp;
            }

            public override string ToString() { return q.ToString(); }
        }`,
      lib: PRINT_JOB, run: jobs([...EXAM_JOBS, [6075, 5], [7000, 50], [7001, 1]]) + "Console.WriteLine(pq);",
      out: "[7001(1),2041(2),3310(5),1187(5),6075(5),4402(12),2390(20),5120(40),7000(50)]",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "حجز ملعب",
      ask: "حجوزات ملعب ليوم واحد محفوظة في دَوْر، مرتّبة حسب ساعة البداية: الأبكر في الرأس. للفئة `Booking` صفتان: `start` ساعة البداية، و `end` ساعة النهاية، ولهما عمليات `Get`. الحجوزات في الدَّوْر لا تتداخل. اكتب عملية تتلقّى حجزًا جديدًا. إذا كان يتداخل مع حجز موجود، لا يتغيّر الدَّوْر وتُعيد العملية `false`. وإلا تُدخل العملية الحجز في مكانه وتُعيد `true`. حجز ينتهي في الساعة 10 وحجز يبدأ في الساعة 10 لا يتداخلان. استعمل الدَّوْر فقط، بلا مصفوفة.",
      signature: "public static bool AddBooking(Queue<Booking> q, Booking b)",
      input: "دَوْر مرتّب `q`، وقد يكون فارغًا، وحجز جديد `b`. في كل حجز البداية أصغر من النهاية.", output: "`true` إذا دخل الحجز إلى الدَّوْر، وإلا `false`.", keep: false, keepNote: "يتغيّر الدَّوْر فقط عندما يدخل الحجز.",
      figure: "المثال: حجز جديد من 10 إلى 12",
      before: [{ kind: "queue", label: "`q` قبل العملية", items: ["8-10", "12-13", "15-17"] }],
      after: [{ kind: "queue", label: "`q` بعد العملية", items: ["8-10", "10-12", "12-13", "15-17"] }],
      hints: ["متى تعرف بالتأكيد أن الحجز لا يتداخل مع أي حجز؟ هل تستطيع أن تُدخله قبل ذلك؟", "في مرور أوّل انقل الحجوزات إلى دَوْر مساعد وافحص التداخل. في المرور الثاني أعِدها إلى `q`، وأدخل الحجز الجديد في مكانه إذا كان ذلك مسموحًا."],
      steps: [
        "حجزان يتداخلان إذا بدأ كل واحد منهما قبل أن ينتهي الآخر.",
        "مرور أوّل: ننقل كل الحجوزات إلى دَوْر مساعد، ونحفظ في `free` هل المكان فارغ.",
        "مرور ثانٍ: نُعيد الحجوزات إلى `q`. إذا كان `free` صحيحًا، نُدخل الحجز الجديد قبل أوّل حجز يبدأ بعده.",
        "إذا لم نجد حجزًا يبدأ بعده، نُدخله في النهاية.",
      ],
      code: `
        public static bool AddBooking(Queue<Booking> q, Booking b)
        {
            Queue<Booking> temp = new Queue<Booking>();
            bool free = true;
            while (!q.IsEmpty())
            {
                Booking x = q.Remove();
                if (x.GetStart() < b.GetEnd() && b.GetStart() < x.GetEnd())
                    free = false;
                temp.Insert(x);
            }
            bool done = false;
            while (!temp.IsEmpty())
            {
                Booking x = temp.Remove();
                if (free && !done && x.GetStart() > b.GetStart())
                {
                    q.Insert(b);
                    done = true;
                }
                q.Insert(x);
            }
            if (free && !done)
                q.Insert(b);
            return free;
        }`,
      lib: BOOKING,
      prove: { lib: BOOKING, run: book([[8, 10], [12, 13], [15, 17]], 10, 12), out: "True\n[8-10,10-12,12-13,15-17]" },
      efficiency: "`n` هو عدد الحجوزات في الدَّوْر. مروران، وفي كل مرور عمل ثابت لكل حجز: `O(n)`.",
      tests: [
        { given: "دَوْر فارغ", run: book([], 9, 11), out: "True\n[9-11]" },
        { given: "التداخل مع الحجز الأخير فقط: `16-18`", run: book([[8, 10], [12, 13], [15, 17]], 16, 18), out: "False\n[8-10,12-13,15-17]" },
        { given: "الحجز الجديد هو الأخير: `17-19`", run: book([[8, 10], [15, 17]], 17, 19), out: "True\n[8-10,15-17,17-19]" },
        { given: "الحجز الجديد يغطّي حجزًا كاملًا: `11-14`", run: book([[12, 13]], 11, 14), out: "False\n[12-13]" },
      ],
      mistakes: [
        "إدخال الحجز في المرور الأوّل: قد نكتشف بعد ذلك تداخلًا مع حجز تالٍ، والحجز صار في الدَّوْر.",
        "الخروج من المرور الأوّل لحظة إيجاد تداخل: باقي الحجوزات بقي في `q`، وما في الدَّوْر المساعد يعود بعدها، فيتغيّر الترتيب.",
        "كتابة `<=` في فحص التداخل: نرفض حجزًا يبدأ لحظة انتهاء حجز آخر.",
      ],
    }),
  },

  2: {
    topic: "سلسلة حلقات: حذف كل الحلقات من المرّة رقم `k` فصاعدًا",
    skills: ["العدّ أثناء المرور", "حذف حلقة بمؤشّرين", "حذف الحلقة الأولى", "استعمال القيمة المُعادة من عملية أخرى"],
    level: "متوسط",
    read: ["m03-l04-p01", "m03-l05-p01", "m03-l02-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم السلسلة بالأوزان فقط. مرّ عليها من البداية، واكتب فوق كل طرد وزنه 12 رقمه بين الطرود التي وزنها 12."),
      FIG("سلسلة المثال: أوزان الطرود", [{ kind: "chain", label: "`lst` قبل العملية", items: EXAM_W, pointers: [["lst", 0]] }]),
    ],
    hints: [
      "عندما تصل إلى طرد وزنه `w`، ما العدد الذي يقرّر هل يبقى أم يُحذف؟",
      "كي تحذف حلقة تحتاج إلى الحلقة التي قبلها. ماذا يشير إليه المؤشّر السابق عندما تقف على الحلقة الأولى؟ وأين يقف بعد الحذف؟",
      "في البند ب اختر قيمة `k` بحيث يبقى طرد واحد من كل وزن. انتبه: ماذا تُعيد `RemoveFrom`، وماذا يطلب البند ب؟",
    ],
    steps: [
      "نمرّ على السلسلة بمؤشّرين: `cur` هو الحلقة الحاليّة، و `prev` هو الحلقة الباقية التي قبلها.",
      "لكل طرد وزنه `w` نزيد العدّاد. ما دام العدّاد أصغر من `k` نترك الطرد في السلسلة.",
      "إذا وصل العدّاد إلى `k` أو أكثر نحذف الحلقة: نغيّر `lst` إذا كانت الأولى، وإلا نربط `prev` بالحلقة التالية.",
      "بعد الحذف يتقدّم `cur` فقط. `prev` يبقى في مكانه.",
      "في البند ب نمرّ على السلسلة، ولكل طرد وزنه `w` نستدعي `RemoveFrom(w, 2)`. الطرد الذي نقف عليه هو الأوّل بهذا الوزن، فلا يُحذف.",
      "العملية تُعيد عدد الطرود المحذوفة، ولكل منها وزن `w`. لذلك نجمع `w` مضروبًا بهذا العدد.",
    ],
    efficiency: "نسمّي عدد الطرود `n`. في `RemoveFrom` مرور واحد: `O(n)`. في `RemoveRepeats` نستدعيها مرّة لكل وزن مختلف. إذا كانت كل الأوزان مختلفة نستدعيها `n` مرّات، لذلك أسوأ حالة `O(n²)`.",
    trace: {
      code: `
        public class Truck
        {
            private Node<Parcel> lst;
            public Truck(Node<Parcel> lst) { this.lst = lst; }

            public int RemoveFrom(int w, int k)
            {
                int count = 0, removed = 0;
                Node<Parcel> prev = null, cur = lst;
                while (cur != null)
                {
                    if (cur.GetValue().GetWeight() == w)
                    {
                        count++;
                        if (count >= k)
                        {
                            removed++;
                            if (prev == null)
                                lst = cur.GetNext();
                            else
                                prev.SetNext(cur.GetNext());
                            cur = cur.GetNext();
                            continue;
                        }
                    }
                    prev = cur;
                    cur = cur.GetNext();
                }
                return removed;
            }

            public int RemoveRepeats()
            {
                int sum = 0;
                Node<Parcel> p = lst;
                while (p != null)
                {
                    int w = p.GetValue().GetWeight();
                    sum += w * RemoveFrom(w, 2);
                    p = p.GetNext();
                }
                return sum;
            }
        }`,
      lib: [PARCEL, MAKE], quiet: ["GetWeight"], run: truck([4, 4, 7, 4]) + "Console.WriteLine(t.RemoveRepeats());",
      given: "أربعة طرود أوزانها `4, 4, 7, 4`. نستدعي `RemoveRepeats()`.", max: 150,
    },
    after: [
      { kind: "chain", label: "بعد `RemoveFrom(12, 2)`", items: [12, 7, 5, 7], pointers: [["lst", 0]] },
      { kind: "chain", label: "بعد `RemoveFrom(12, 1)`: الحلقة الأولى حُذفت", items: [7, 5, 7], pointers: [["lst", 0]] },
      { kind: "chain", label: "بعد `RemoveRepeats()`", items: [12, 7, 5], pointers: [["lst", 0]] },
    ],
    tests: [
      { given: "أوزان `4,4,7`، مع `w = 4` و `k = 1`: حذف أوّل حلقتين", lib: MAKE, run: from([4, 4, 7], 4, 1), out: "2\nP3(7) → null" },
      { given: "أوزان `3,4,4,4`، مع `w = 4` و `k = 2`: حلقتان متجاورتان في النهاية", lib: MAKE, run: from([3, 4, 4, 4], 4, 2), out: "2\nP1(3) → P2(4) → null" },
      { given: "الوزن غير موجود: أوزان `3,5`، مع `w = 9` و `k = 1`", lib: MAKE, run: from([3, 5], 9, 1), out: "0\nP1(3) → P2(5) → null" },
      { given: "`RemoveRepeats` على طرد واحد: وزنه 6", lib: MAKE, run: repeats([6]), out: "0\nP1(6) → null" },
      { given: "`RemoveRepeats`، كل الأوزان متساوية: `5,5,5`", lib: MAKE, run: repeats([5, 5, 5]), out: "10\nP1(5) → null" },
    ],
    mistakes: [
      "تحريك `prev` بعد الحذف: يشير إلى حلقة محذوفة. إذا كانت الحلقة التالية أيضًا للحذف، تبقى في السلسلة.",
      "إعادة العدّاد إلى 0 بعد كل حذف: الطرد التالي بنفس الوزن يبقى في السلسلة.",
      "حذف الطرد عندما `count > k`: يبقى `k` طرود بدل `k - 1`.",
      "في البند ب، جمع عدد الطرود المحذوفة بدل أوزانها: في مثال السؤال نحصل على 4 بدل 43.",
    ],
    alternative: {
      why: "ما يتغيّر هنا هو `RemoveFrom` فقط: ضعها مكان العملية التي في الحل، واترك باقي الفئة كما هو هناك. الفكرة بلا `continue`: نقرّر أوّلًا هل نحذف، ثم نكتب `if` و `else`، ونتقدّم في سطر واحد، هو السطر الأخير داخل `while`. هكذا نرى بوضوح أن `prev` يتحرّك فقط عندما لا نحذف.",
      code: `
        public class Truck
        {
            private Node<Parcel> lst;
            public Truck(Node<Parcel> lst) { this.lst = lst; }

            public int RemoveFrom(int w, int k)
            {
                int count = 0, removed = 0;
                Node<Parcel> prev = null, cur = lst;
                while (cur != null)
                {
                    bool same = cur.GetValue().GetWeight() == w;
                    if (same)
                        count++;
                    if (same && count >= k)
                    {
                        removed++;
                        if (prev == null)
                            lst = cur.GetNext();
                        else
                            prev.SetNext(cur.GetNext());
                    }
                    else
                        prev = cur;
                    cur = cur.GetNext();
                }
                return removed;
            }

            public override string ToString()
            {
                string s = "";
                for (Node<Parcel> p = lst; p != null; p = p.GetNext())
                    s += p.GetValue() + " → ";
                return s + "null";
            }
        }`,
      lib: [PARCEL, MAKE], run: from(EXAM_W, 12, 2) + "\nt = Make(new int[] { 4, 4, 7 });\nConsole.WriteLine(t.RemoveFrom(4, 1));\nConsole.WriteLine(t);",
      out: "3\nP1(12) → P2(7) → P4(5) → P6(7) → null\n2\nP3(7) → null",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "لوحة المفاتيح العالقة",
      ask: "لوحة مفاتيح قديمة تكتب أحيانًا نفس الحرف مرّات كثيرة متتالية. النصّ محفوظ في سلسلة حلقات من أحرف. اكتب عملية تصلح النصّ: من كل مجموعة أحرف متساوية ومتجاورة يبقى `k` أحرف على الأكثر، والباقي يُحذف. نفس الحرف يمكن أن يظهر مرّة أخرى في مكان بعيد، وعندها نبدأ العدّ من جديد. تُعيد العملية عدد الأحرف التي حُذفت.",
      signature: "public static int FixText(Node<char> lst, int k)",
      input: "سلسلة حلقات `lst` من أحرف، ليست فارغة، وعدد `k` أكبر من 0.", output: "عدد الأحرف المحذوفة. السلسلة `lst` تتغيّر.", keep: false,
      before: [{ kind: "chain", label: "قبل: `k = 2`", items: ["c", "o", "o", "o", "l", "l", "l", "l", "o"], pointers: [["lst", 0]] }],
      after: [{ kind: "chain", label: "بعد: حُذفت 3 أحرف", items: ["c", "o", "o", "l", "l", "o"], pointers: [["lst", 0]] }],
      hints: ["متى يعود العدّاد إلى 1؟ مع أي حلقة تقارن الحلقة الحاليّة؟", "الحلقة الأولى لا تُحذف أبدًا، لأن `k` أكبر من 0. لذلك يمكن أن تبدأ من الحلقة الثانية، و `prev` هو الأولى."],
      steps: [
        "نبدأ مع `prev` في الحلقة الأولى، و `cur` في الثانية، والعدّاد 1.",
        "إذا كان الحرف يساوي حرف `prev` نزيد العدّاد، وإلا نعيده إلى 1.",
        "إذا أصبح العدّاد أكبر من `k` نحذف الحلقة، و `prev` لا يتحرّك. وإلا يتقدّم `prev`.",
        "المقارنة مع `prev` صحيحة بعد الحذف أيضًا: `prev` هو آخر حرف بقي من نفس المجموعة.",
      ],
      code: `
        public static int FixText(Node<char> lst, int k)
        {
            int count = 1, removed = 0;
            Node<char> prev = lst, cur = lst.GetNext();
            while (cur != null)
            {
                if (cur.GetValue() == prev.GetValue())
                    count++;
                else
                    count = 1;
                if (count > k)
                {
                    prev.SetNext(cur.GetNext());
                    removed++;
                }
                else
                    prev = cur;
                cur = cur.GetNext();
            }
            return removed;
        }`,
      lib: PRINT,
      prove: {
        lib: PRINT,
        run: chainOf("a", "char", [..."cooollllo"]) + "\nConsole.WriteLine(FixText(a, 2));\nPrint(a);", out: "3\ncoollo",
      },
      efficiency: "`n` هو عدد الحلقات. مرور واحد، وفي كل حلقة عمل ثابت: `O(n)`.",
      tests: [
        { given: "حرف واحد: `a`، `k = 1`", run: chainOf("a", "char", ["a"]) + "\nConsole.WriteLine(FixText(a, 1));\nPrint(a);", out: "0\na" },
        { given: "كل الأحرف متساوية: `zzzz`، `k = 1`", run: chainOf("a", "char", [..."zzzz"]) + "\nConsole.WriteLine(FixText(a, 1));\nPrint(a);", out: "3\nz" },
        { given: "الحرف يعود في مكان آخر: `aabaa`، `k = 2`", run: chainOf("a", "char", [..."aabaa"]) + "\nConsole.WriteLine(FixText(a, 2));\nPrint(a);", out: "0\naabaa" },
      ],
      mistakes: [
        "عدّ كل ظهور للحرف في السلسلة كلها: نحذف أحرفًا بعيدة ليست متجاورة.",
        "تحريك `prev` بعد الحذف: يشير إلى حلقة محذوفة. إذا كان الحرف التالي أيضًا للحذف، يبقى في السلسلة.",
      ],
    }),
  },

  3: {
    topic: "شجرة ثنائيّة: فحص كل المسارات من الجذر إلى الأوراق",
    skills: ["التمييز بين ورقة وابن وحيد وابنين", "عملية تراجعية تحمل رصيدًا", "بناء شجرة حسب شروط", "فحص يجب أن يتحقّق في كل المسارات"],
    level: "متوسط",
    read: ["m06-l01-p01", "m06-l03-p01", "m06-l07-p03"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("مرّ بإصبعك على كل مسار من الجذر إلى ورقة. في كل مسار أحِط العُقد التي لها ابن وحيد."),
      FIG("شجرة المثال: الأرقام هي أسماء العُقد", [{ kind: "tree", label: "الجذر هو العقدة 1", tree: EXAM_T, pointers: [["root", ""]] }]),
    ],
    hints: [
      "كم ابنًا يمكن أن يكون للعقدة؟ اكتب الحالات، وقرّر في كل حالة هل العقدة تُحسب في المسار.",
      "الشرط يخصّ كل مسار وحده، وليس الشجرة كلها. ماذا ننقل إلى الابن كي يعرف كم عقدة كهذه ما زالت مسموحة؟",
      "ابدأ بالورقة: ماذا تُعيد؟ عندما يوجد ابنان، هل يكفي أن ينجح أحدهما؟ وفي حالة الابن الوحيد لا تستدعِ العملية مع الابن غير الموجود.",
    ],
    steps: [
      "البند أ: نملأ ثلاثة مستويات، فنحصل على 7 عُقد. في المستوى الأخير نضع 3 عُقد، كل واحدة تحت أب آخر. هكذا يوجد 3 آباء لكل منهم ابن وحيد، وكل واحد في مسار آخر.",
      "البند ب: `k` هو عدد العُقد ذات الابن الوحيد التي ما زالت مسموحة في باقي المسار.",
      "الورقة تُعيد `true`: انتهى المسار بلا مشكلة.",
      "عقدة لها ابنان لا تُنقص من `k`. نفحص الابنين مع نفس `k`، ويجب أن ينجح كلاهما.",
      "عقدة لها ابن وحيد: إذا كان `k = 0` نُعيد `false`، وإلا نفحص الابن الموجود مع `k - 1`.",
      "برنامج الحل يفحص شجرة المثال والشجرة المقترحة، ويعدّ أيضًا العُقد والمستويات.",
    ],
    checklist: [
      "في شجرتك للبند أ 10 عُقد بالضبط.",
      "في الشجرة 4 مستويات على الأكثر: الجذر، وثلاثة مستويات تحته.",
      "توجد عقدتان على الأقل، لكل واحدة منهما ابن وحيد.",
      "لا يوجد مسار من الجذر إلى ورقة فيه عقدتان كهاتين. افحص كل ورقة وحدها.",
      "في البند ب توجد حالات منفصلة: ورقة، ابنان، ابن وحيد.",
    ],
    efficiency: "نسمّي عدد العُقد `n`. نصل إلى كل عقدة مرّة واحدة على الأكثر، وفيها عمل ثابت: `O(n)`. إذا وجدنا مسارًا غير صحيح نتوقّف قبل أن نمرّ على كل العُقد.",
    trace: { run: sparse(EXAM_T, 1), given: "شجرة المثال، مع `k = 1`.", max: 150 },
    after: [{ kind: "tree", label: "شجرة مقترحة للبند أ: ثلاث عُقد لها ابن وحيد، 4 و 6 و 7", tree: SUGGESTED, hi: ["LL", "RL", "RR"] }],
    tests: [
      { given: "عقدة واحدة، `k = 0`", run: sparse(5, 0), out: "True" },
      { given: "الجذر وابن أيمن فقط، `k = 0`", run: sparse([1, null, 2], 0), out: "False" },
      { given: "سلسلة من 4 عُقد، `k = 2`: فيها 3 عُقد لها ابن وحيد", run: sparse([1, [2, null, [3, 4, null]], null], 2), out: "False" },
      { given: "نفس السلسلة، `k = 3`", run: sparse([1, [2, null, [3, 4, null]], null], 3), out: "True" },
      { given: "الشجرة المقترحة للبند أ، `k = 1`", run: sparse(SUGGESTED, 1), out: "True" },
    ],
    mistakes: [
      "عدّ العُقد ذات الابن الوحيد في كل الشجرة: في الشجرة المقترحة يوجد 3 كهذه، لكن في كل مسار واحدة فقط.",
      "كتابة `||` بدل `&&` عند وجود ابنين: يكفي عندها مسار واحد صحيح، والمطلوب كل المسارات.",
      "إنقاص `k` في كل عقدة، حتى عندما يوجد ابنان.",
      "استدعاء العملية مع الابن غير الموجود: `root` يساوي `null`، والبرنامج يتوقّف بخطأ.",
      "في البند أ، وضع الابن الوحيد تحت ابن وحيد آخر: في هذا المسار توجد عقدتان كهاتين.",
    ],
    alternative: {
      why: "نحسب أكبر عدد من العُقد ذات الابن الوحيد في مسار واحد، ثم نقارنه مع `k` مرّة واحدة. هنا تصل العملية إلى `null` بأمان، فلا نحتاج حالات منفصلة. لكنها تمرّ دائمًا على كل الشجرة.",
      code: `
        static int MaxSingles(BinNode<int> t)
        {
            if (t == null)
                return 0;
            int me = 0;
            if (t.HasLeft() != t.HasRight())      // ابن وحيد
                me = 1;
            return me + Math.Max(MaxSingles(t.GetLeft()), MaxSingles(t.GetRight()));
        }

        public static bool IsSparseK(BinNode<int> root, int k)
        {
            return MaxSingles(root) <= k;
        }`,
      run: treeOf("a", EXAM_T) + "\nConsole.WriteLine(IsSparseK(a, 1));\nConsole.WriteLine(IsSparseK(a, 2));\n" + treeOf("b", SUGGESTED) + "\nConsole.WriteLine(IsSparseK(b, 1));", out: "False\nTrue\nTrue",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "نزهة سهلة",
      ask: "خريطة متنزّه مرسومة كشجرة ثنائيّة. الجذر هو المدخل، وكل ورقة هي نقطة مشاهدة. قيمة كل عقدة هي درجة الصعوبة في المحطة. محطة صعوبتها أكبر من 5 هي محطة صعبة. اكتب عملية تُعيد `true` إذا وُجد مسار واحد على الأقل من المدخل إلى نقطة مشاهدة، فيه `k` محطات صعبة على الأكثر.",
      signature: "public static bool HasEasyPath(BinNode<int> t, int k)",
      input: "شجرة ثنائيّة `t` ليست فارغة، وعدد `k` ليس سالبًا.", output: "`true` إذا وُجد مسار مناسب، وإلا `false`.", keep: true,
      figure: "المثال: المحطات الصعبة ملوّنة",
      before: [{ kind: "tree", label: "مع `k = 1` يوجد مسار مناسب: 2 ثم 8 ثم 3", tree: [2, [8, 9, 3], [7, null, 6]], hi: ["L", "LL", "R", "RR"] }],
      hints: ["يكفي مسار واحد. أي إشارة منطقيّة تربط بين الابنين؟", "إذا كان للعقدة ابن أيمن فقط، لا يوجد مسار من جهة اليسار. ماذا يجب أن تُعيد هذه الجهة؟"],
      steps: [
        "إذا كانت العقدة صعبة نُنقص `k` بواحد. إذا أصبح `k` سالبًا نُعيد `false`: لا فائدة من النزول أكثر.",
        "إذا وصلنا إلى ورقة و `k` ليس سالبًا، وجدنا مسارًا مناسبًا.",
        "وإلا نفحص كل ابن موجود. يكفي أن ينجح واحد منهما.",
      ],
      code: `
        public static bool HasEasyPath(BinNode<int> t, int k)
        {
            if (t.GetValue() > 5)
                k--;
            if (k < 0)
                return false;
            if (!t.HasLeft() && !t.HasRight())
                return true;
            if (t.HasLeft() && HasEasyPath(t.GetLeft(), k))
                return true;
            return t.HasRight() && HasEasyPath(t.GetRight(), k);
        }`,
      prove: { run: treeOf("t", [2, [8, 9, 3], [7, null, 6]]) + "\nConsole.WriteLine(HasEasyPath(t, 1));\nConsole.WriteLine(HasEasyPath(t, 0));", out: "True\nFalse" },
      efficiency: "`n` هو عدد العُقد. نصل إلى كل عقدة مرّة واحدة على الأكثر: `O(n)`.",
      tests: [
        { given: "محطة واحدة سهلة: 4، `k = 0`", run: treeOf("t", 4) + "\nConsole.WriteLine(HasEasyPath(t, 0));", out: "True" },
        { given: "محطة واحدة صعبة: 9، `k = 0`", run: treeOf("t", 9) + "\nConsole.WriteLine(HasEasyPath(t, 0));", out: "False" },
        { given: "الجذر 1 وابن أيمن فقط قيمته 8، `k = 0`: الجهة الفارغة ليست مسارًا", run: treeOf("t", [1, null, 8]) + "\nConsole.WriteLine(HasEasyPath(t, 0));", out: "False" },
      ],
      mistakes: [
        "إعادة `true` عند `null`: الجهة الفارغة تبدو مسارًا مناسبًا، مع أننا لم نصل إلى ورقة.",
        "كتابة `&&` بين الابنين: نطلب أن تكون كل المسارات سهلة، والمطلوب مسار واحد.",
      ],
    }),
  },
};
