// DS4 — the layer of «امتحان تجريبي 5» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, FIG, EXERCISE, queueOf, chainOf, treeOf } from "../../../ds-course/dsl.mjs";

const EXAM_Q = [3, 5, 2, 4, 6];
const kkk = (v, k) => queueOf("q", "int", v) + `\nConsole.WriteLine(Kkk(q, ${k}));\nConsole.WriteLine(q);`;
const mystery = (v, n) => queueOf("q", "int", v) + `\nConsole.WriteLine(Mystery(q, ${n}));\nConsole.WriteLine(q);`;

// the songs of a driver: A, B, C … with the given lengths
const MAKE = `
  static Playlist Make(int[] lengths)
  {
      string names = "ABCDEFGH";
      Node<Song> first = null;
      for (int i = lengths.Length - 1; i >= 0; i--)
          first = new Node<Song>(new Song("" + names[i], lengths[i]), first);
      return new Playlist(first);
  }`;
const SONG = `
  public class Song
  {
      private string title;
      private int length;
      public Song(string title, int length) { this.title = title; this.length = length; }
      public string GetTitle() { return title; }
      public int GetLength() { return length; }
      public override string ToString() { return title + "(" + length + ")"; }
  }`;
const PRINT = `
  static void Print(Node<int> p)
  {
      while (p != null)
      {
          Console.Write(p.GetValue() + " → ");
          p = p.GetNext();
      }
      Console.WriteLine("null");
  }`;
const songs = v => `Playlist p = Make(new int[] { ${v.join(", ")} });\n`;
const cut = (v, n, t) => songs(v) + `Console.WriteLine(p.RemoveLastLong(${n}, ${t}));\nConsole.WriteLine(p);`;
const shorten = (v, m) => songs(v) + `Console.WriteLine(p.Shorten(${m}));\nConsole.WriteLine(p);`;

const EXAM_T = [5, [-8, [1, [-12, -3, null], null], -5], [3, [12, null, -1], [8, null, -6]]];

export default {
  1: {
    topic: "الدور والتراجعية: تتبّع عملية تدير الدَّوْر",
    skills: ["تتبّع دَوْر يدور", "فهم «علامة نهاية»", "تتبّع عملية تراجعية", "وصف ما تفعله عملية", "نجاعة عملية تستدعي عملية"],
    level: "متوسط",
    read: ["m05-l02-p01", "m01-l01-p01", "m02-l02-p02"],
    before: [
      XH("قبل أن تتتبّع", 3),
      XP("ارسم الدَّوْر بعد الأمر الأوّل في العملية. ثم حضّر جدولًا، واكتب فيه سطرًا واحدًا لكل دورة من الحلقة."),
      FIG("الدَّوْر قبل الاستدعاء وبعد `q.Insert(0)`", [
        { kind: "queue", label: "`q` قبل الاستدعاء", items: EXAM_Q },
        { kind: "queue", label: "`q` قبل الحلقة", items: [...EXAM_Q, 0] },
      ]),
    ],
    hints: [
      "متى تتوقّف الحلقة؟ ابحث عن القيمة التي دخلت إلى الدَّوْر في البداية، واسأل: متى تصل إلى الرأس؟",
      "في كل دورة اسأل: أي متغيّر يكبر الآن، `a` أم `b`؟ ثم انقل الرأس إلى النهاية في رسمك.",
      "في البند ب لا تتتبّع `Kkk` من جديد. استعمل ما فهمته في البند أ كي تعرف ماذا تُعيد في كل استدعاء. في الجدول: سطر واحد لكل استدعاء.",
    ],
    steps: [
      "`Kkk` تُدخل 0 إلى نهاية الدَّوْر. كل الأعداد أكبر من 0، لذلك عندما يصل 0 إلى الرأس نعرف أن كل القيم مرّت مرّة واحدة.",
      "المتغيّر `i` يعدّ القيم من الرأس. أوّل `k` قيم تُجمع في `a`، والباقي في `b`.",
      "كل قيمة تخرج من الرأس تدخل فورًا إلى النهاية. بعد إخراج 0 يعود الدَّوْر كما كان.",
      "`Mystery` تجرّب `n`، ثم `n - 1`، وهكذا. تتوقّف عند أوّل عدد تُعيد له `Kkk` القيمة `true`، أو عند 0.",
      "القيمة المُعادة لا تتغيّر في طريق العودة: كل استدعاء يُعيد ما حصل عليه.",
      "برنامج الحل يشغّل `Kkk` لكل `k` من 0 حتى 5، ويطبع الدَّوْر بعد كل استدعاء. لاحظ أن الدَّوْر لا يتغيّر.",
    ],
    efficiency: "نسمّي عدد القيم في الدَّوْر `n`. الحلقة في `Kkk` تدور مرّة لكل قيمة، وفي كل دورة عمل ثابت: `O(n)`، مهما كانت قيمة `k`. أسوأ حالة في `Mystery`: لا يوجد مكان يقسم الدَّوْر إلى مجموعين متساويين، فتستدعي `Kkk` نحو `n` مرّات: `n · O(n) = O(n²)`.",
    trace: { run: mystery(EXAM_Q, 5), given: "استدعاء الامتحان: الدَّوْر `q = [3,5,2,4,6]` و `n = 5`. تظهر أيضًا خطوات `Kkk`، وبينها `Kkk(q, 3)`.", max: 150 },
    after: [{ kind: "queue", label: "`q` بعد `Mystery`: كما كان", items: EXAM_Q }],
    tests: [
      { given: "دَوْر الامتحان، `Kkk` مع `k = 3`", run: kkk(EXAM_Q, 3), out: "True\n[3,5,2,4,6]" },
      { given: "دَوْر فارغ، `Kkk` مع `k = 2`: المجموعان 0", run: kkk([], 2), out: "True\n[]" },
      { given: "`[4,4]`، و `k` أكبر من عدد القيم: `k = 5`", run: kkk([4, 4], 5), out: "False\n[4,4]" },
      { given: "`Mystery` على `[1,2,4]`: لا يوجد مكان مناسب", run: mystery([1, 2, 4], 3), out: "0\n[1,2,4]" },
      { given: "`Mystery` على دَوْر بقيمة واحدة: `[7]`", run: mystery([7], 1), out: "0\n[7]" },
      { given: "`Mystery` على `[9,2,3,4]`: القيمة الأولى وحدها تكفي", run: mystery([9, 2, 3, 4], 4), out: "1\n[9,2,3,4]" },
    ],
    mistakes: [
      "كتابة الدَّوْر في الجدول بلا 0 في النهاية: عندها لا نعرف متى تتوقّف الحلقة.",
      "القول إن نجاعة `Kkk` هي `O(k)`: الحلقة لا تتوقّف بعد `k` قيم، بل تمرّ على كل الدَّوْر.",
      "القول إن نجاعة `Mystery` هي `O(n)` لأنها تستدعي نفسها `n` مرّات: ننسى أن كل استدعاء يشغّل `Kkk`، وهي تمرّ على كل الدَّوْر.",
      "الشرح «العملية تجمع قيمًا وتقارن»: هذا وصف للأوامر. يجب أن نكتب ماذا تعني القيمة المُعادة، وماذا يحدث عندما لا يوجد مكان مناسب.",
    ],
    alternative: {
      why: "يمكن أن نجد المكان نفسه بنجاعة `O(n)`: في المرور الأوّل نحسب مجموع كل القيم، وفي المرور الثاني نجمع من الرأس ونفحص بعد كل قيمة هل المجموع حتى الآن يساوي مجموع الباقي.",
      code: `
        public static int BalancePlace(Queue<int> q)
        {
            q.Insert(0);                   // علامة نهاية
            int sum = 0;
            while (q.Head() != 0)
            {
                sum += q.Head();
                q.Insert(q.Remove());
            }
            q.Insert(q.Remove());          // العلامة تعود إلى النهاية
            int a = 0, i = 0, place = 0;
            while (q.Head() != 0)
            {
                i++;
                a += q.Head();
                if (a == sum - a)
                    place = i;
                q.Insert(q.Remove());
            }
            q.Remove();
            return place;
        }`,
      run: queueOf("q", "int", EXAM_Q) + "\nConsole.WriteLine(BalancePlace(q));\nConsole.WriteLine(q);\n" + queueOf("r", "int", [1, 2, 4]) + "\nConsole.WriteLine(BalancePlace(r));",
      out: "3\n[3,5,2,4,6]\n0",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "أيام القراءة",
      ask: "سجّلت سارة في دَوْر كم صفحة قرأت في كل يوم. كل الأعداد أكبر من 0. (1) اكتب العملية `DaysWith`: تُعيد عدد الأيام التي قرأت فيها سارة `x` صفحات على الأقل. (2) العملية `Secret` معطاة وتستعمل `DaysWith`. ماذا تُعيد `Secret(q, 5)` للدَّوْر الذي في الرسم؟ (3) اشرح ماذا تُعيد `Secret` عندما يكون `h` عدد الأيام في الدَّوْر، وما هي نجاعتها.",
      signature: `
        public static int DaysWith(Queue<int> q, int x)

        public static int Secret(Queue<int> q, int h)
        {
            if (h == 0)
                return 0;
            if (DaysWith(q, h) >= h)
                return h;
            return Secret(q, h - 1);
        }`,
      input: "دَوْر `q` من أعداد أكبر من 0، وعدد `x` أكبر من 0.", output: "`DaysWith` تُعيد عدد القيم في `q` التي تساوي `x` أو أكبر منه.", keep: true,
      keepNote: "`Secret` تستعمل نفس الدَّوْر في كل استدعاء.",
      figure: "المثال: صفحات سارة في خمسة أيام",
      before: [{ kind: "queue", label: "`q`", items: [4, 1, 6, 2, 1] }],
      hints: [
        "كيف تعرف أن كل القيم مرّت مرّة واحدة؟ لا توجد في الدَّوْر قيمة 0.",
        "تتبّع `Secret` في جدول: في كل سطر `h`، وعدد الأيام التي فيها `h` صفحات على الأقل. قارن بين العددين.",
      ],
      steps: [
        "في `DaysWith` نُدخل 0 علامة نهاية، ونُدير الدَّوْر، ونعدّ كل قيمة تساوي `x` أو أكبر. في النهاية نُخرج العلامة.",
        "`h = 5`: يوم واحد فقط فيه 5 صفحات على الأقل، و 1 أصغر من 5. ننتقل إلى `h = 4`.",
        "`h = 4`: يومان، 4 و 6. العدد 2 أصغر من 4. ننتقل إلى `h = 3`.",
        "`h = 3`: اليومان نفسهما، 4 و 6. العدد 2 أصغر من 3. ننتقل إلى `h = 2`.",
        "`h = 2`: ثلاثة أيام، 4 و 6 و 2. العدد 3 أكبر من 2، فتُعيد العملية 2.",
        "`Secret` تُعيد أكبر عدد `h` بحيث توجد `h` أيام على الأقل، وفي كل يوم منها `h` صفحات على الأقل.",
      ],
      answer: "`Secret(q, 5)` تُعيد 2.",
      code: `
        public static int DaysWith(Queue<int> q, int x)
        {
            q.Insert(0);
            int count = 0;
            while (q.Head() != 0)
            {
                if (q.Head() >= x)
                    count++;
                q.Insert(q.Remove());
            }
            q.Remove();
            return count;
        }

        public static int Secret(Queue<int> q, int h)
        {
            if (h == 0)
                return 0;
            if (DaysWith(q, h) >= h)
                return h;
            return Secret(q, h - 1);
        }`,
      prove: { run: queueOf("q", "int", [4, 1, 6, 2, 1]) + "\nConsole.WriteLine(Secret(q, 5));\nConsole.WriteLine(q);", out: "2\n[4,1,6,2,1]" },
      efficiency: "`n` هو عدد الأيام في الدَّوْر. `DaysWith` تمرّ على كل الدَّوْر: `O(n)`. `Secret` تستدعيها `n` مرّات على الأكثر، إذن `O(n²)`.",
      tests: [
        { given: "`DaysWith` مع `x = 3` على المثال", run: queueOf("q", "int", [4, 1, 6, 2, 1]) + "\nConsole.WriteLine(DaysWith(q, 3));", out: "2" },
        { given: "دَوْر فارغ، `h = 0`", run: "Queue<int> q = new Queue<int>();\nConsole.WriteLine(Secret(q, 0));", out: "0" },
        { given: "يوم واحد: `[9]`، `h = 1`", run: queueOf("q", "int", [9]) + "\nConsole.WriteLine(Secret(q, 1));", out: "1" },
        { given: "كل الأيام صفحة واحدة: `[1,1,1]`، `h = 3`", run: queueOf("q", "int", [1, 1, 1]) + "\nConsole.WriteLine(Secret(q, 3));", out: "1" },
      ],
      mistakes: [
        "ترك 0 في الدَّوْر بعد الحلقة: الاستدعاء التالي يتوقّف مبكّرًا ويعدّ أقل من المطلوب.",
        "إخراج القيم بلا إعادتها: `Secret` تحصل على دَوْر فارغ في الاستدعاء الثاني.",
      ],
    }),
  },

  2: {
    topic: "سلسلة حلقات: حذف آخر الحلقات التي تحقّق شرطًا",
    skills: ["العدّ قبل الحذف", "حذف حلقة بمؤشّرين", "حذف الحلقة الأولى", "استعمال عملية داخل عملية"],
    level: "متقدّم",
    read: ["m03-l04-p01", "m03-l05-p01", "m03-l02-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم السلسلة، واكتب في كل حلقة طول الأغنية فقط. أحِط الأغاني التي طولها أكبر من 200، ورقّمها: 1، 2، 3."),
      FIG("سلسلة المثال: أطوال الأغاني", [{ kind: "chain", label: "`lst` قبل العملية", items: [210, 185, 240, 150, 210, 195, 170], pointers: [["lst", 0]] }]),
    ],
    hints: [
      "عندما تقف على أغنية طويلة، ماذا يجب أن تعرف عن باقي السلسلة كي تقرّر هل تحذفها؟",
      "انظر إلى أرقام الأغاني الطويلة التي أحطتها. أي أرقام تُحذف في المثال الأوّل؟ كيف تحسب أوّل رقم منها؟",
      "للحذف احتفظ بالحلقة السابقة. افحص حالتين: توجد حلقة سابقة، أو لا توجد. وفي البند ب اسأل: أي قيمة `t` تجعل الأغاني الأطول وحدها أطول من `t`؟",
    ],
    steps: [
      "مرور أوّل: نعدّ في `c` الأغاني التي طولها أكبر من `t`.",
      "نترك أوّل `c - n` منها، ونحفظ هذا العدد في `keep`. إذا كان `c` أصغر من `n` فإن `keep = 0`، وتُحذف كل الأغاني الطويلة.",
      "مرور ثانٍ بمؤشّرين، `prev` و `cur`. نعدّ الأغاني الطويلة في `seen`، ونحذف كل أغنية طويلة رقمها أكبر من `keep`.",
      "للحذف: إذا كان `prev` يساوي `null` نحرّك `lst` إلى الحلقة التالية. وإلا نربط `prev` بالحلقة التالية.",
      "بعد الحذف `prev` لا يتحرّك: الحلقة التي بعده جديدة، وقد نحذفها أيضًا.",
      "البند ب: ما دام مجموع الأطوال أكبر من `maxTotal` نجد الطول الأكبر `m`، ونستدعي `RemoveLastLong(1, m - 1)`. هكذا تُحذف آخر أغنية طولها `m`.",
    ],
    efficiency: "نسمّي عدد الأغاني `L`. في `RemoveLastLong` مروران على السلسلة: `O(L)`. في `Shorten` كل حذف يحتاج حساب المجموع، وإيجاد الأطول، والحذف: `O(L)` لكل أغنية محذوفة. قد نحذف نحو `L` أغانٍ، لذلك أسوأ حالة `O(L²)`.",
    trace: {
      code: `
        public class Playlist
        {
            private Node<Song> lst;
            public Playlist(Node<Song> lst) { this.lst = lst; }

            public int RemoveLastLong(int n, int t)
            {
                int c = 0;
                for (Node<Song> p = lst; p != null; p = p.GetNext())
                    if (p.GetValue().GetLength() > t)
                        c++;
                int keep = Math.Max(c - n, 0);
                int seen = 0, removed = 0;
                Node<Song> prev = null, cur = lst;
                while (cur != null)
                {
                    Node<Song> next = cur.GetNext();
                    bool isLong = cur.GetValue().GetLength() > t;
                    if (isLong)
                        seen++;
                    if (isLong && seen > keep)
                    {
                        if (prev == null)
                            lst = next;
                        else
                            prev.SetNext(next);
                        removed++;
                    }
                    else
                        prev = cur;
                    cur = next;
                }
                return removed;
            }
        }`,
      lib: [SONG, MAKE], run: songs([7, 3, 6, 8]) + "Console.WriteLine(p.RemoveLastLong(2, 5));", quiet: ["GetLength"],
      given: "أربع أغانٍ أطوالها `7, 3, 6, 8`. نستدعي `RemoveLastLong(2, 5)`: الأغنيتان المحذوفتان متجاورتان.", max: 150,
    },
    after: [
      { kind: "chain", label: "بعد `RemoveLastLong(2, 200)`", items: [210, 185, 150, 195, 170], pointers: [["lst", 0]] },
      { kind: "chain", label: "بعد `RemoveLastLong(5, 190)`: الحلقة الأولى حُذفت", items: [185, 150, 170], pointers: [["lst", 0]] },
    ],
    tests: [
      { given: "أطوال `7,3,6,8,4`، مع `n = 2` و `t = 5`: حذف حلقتين متجاورتين", lib: MAKE, run: cut([7, 3, 6, 8, 4], 2, 5), out: "2\nlst → A(7) → B(3) → E(4) → null" },
      { given: "أطوال `9,2,3`، مع `n = 1` و `t = 5`: حذف الحلقة الأولى", lib: MAKE, run: cut([9, 2, 3], 1, 5), out: "1\nlst → B(2) → C(3) → null" },
      { given: "لا أغنية أطول من `t`: أطوال `1,2,3`، مع `n = 2` و `t = 3`", lib: MAKE, run: cut([1, 2, 3], 2, 3), out: "0\nlst → A(1) → B(2) → C(3) → null" },
      { given: "الأغاني الطويلة أقل من `n`: أطوال `8,1,9,1`، مع `n = 3` و `t = 5`", lib: MAKE, run: cut([8, 1, 9, 1], 3, 5), out: "2\nlst → B(1) → D(1) → null" },
      { given: "`Shorten(10)` والمجموع يساوي 10: أطوال `4,6`", lib: MAKE, run: shorten([4, 6], 10), out: "0\nlst → A(4) → B(6) → null" },
      { given: "`Shorten(6)`، كل الأطوال متساوية: `5,5,5`", lib: MAKE, run: shorten([5, 5, 5], 6), out: "2\nlst → A(5) → null" },
    ],
    mistakes: [
      "حذف أوّل `n` أغانٍ طويلة بدل آخر `n`: نبدأ بالحذف قبل أن نعرف كم أغنية طويلة توجد.",
      "تحريك `prev` بعد الحذف: يشير إلى حلقة خرجت من السلسلة، فلا يُحذف جارها الطويل فعلًا.",
      "نسيان حذف الحلقة الأولى: `prev` يساوي `null`، والأمر `prev.SetNext` يوقف البرنامج بخطأ.",
      "كتابة `>=` بدل `>`: تُحذف أغنية طولها `t` بالضبط.",
      "في البند ب، حذف أوّل أغنية من الأطول. المطلوب حذف الأخيرة بينها.",
    ],
    alternative: {
      why: "حل بلا عدّ مسبق: عملية مساعدة تحذف آخر أغنية طويلة واحدة، ونستدعيها حتى `n` مرّات. البرنامج أبسط، لكن كل حذف يمرّ على السلسلة كلها: `O(n · L)` بدل `O(L)`، و `L` هو عدد الأغاني.",
      code: `
        public class Playlist
        {
            private Node<Song> lst;
            public Playlist(Node<Song> lst) { this.lst = lst; }

            // تحذف آخر أغنية طولها أكبر من t؛ تُعيد false إذا لم توجد
            private bool RemoveOne(int t)
            {
                Node<Song> prev = null, before = null, last = null;
                for (Node<Song> p = lst; p != null; p = p.GetNext())
                {
                    if (p.GetValue().GetLength() > t)
                    {
                        last = p;
                        before = prev;
                    }
                    prev = p;
                }
                if (last == null)
                    return false;
                if (before == null)
                    lst = last.GetNext();
                else
                    before.SetNext(last.GetNext());
                return true;
            }

            public int RemoveLastLong(int n, int t)
            {
                int removed = 0;
                while (removed < n && RemoveOne(t))
                    removed++;
                return removed;
            }

            public override string ToString()
            {
                string s = "lst → ";
                for (Node<Song> p = lst; p != null; p = p.GetNext())
                    s += p.GetValue() + " → ";
                return s + "null";
            }
        }`,
      lib: [SONG, MAKE], run: cut([210, 185, 240, 150, 210, 195, 170], 2, 200) + "\np = Make(new int[] { 9, 2, 8 });\nConsole.WriteLine(p.RemoveLastLong(5, 5));\nConsole.WriteLine(p);",
      out: "2\nlst → A(210) → B(185) → D(150) → F(195) → G(170) → null\n2\nlst → B(2) → null",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "نقاط الحفظ في اللعبة",
      ask: "لعبة تحفظ تقدّم اللاعب في سلسلة حلقات من أعداد صحيحة. العدد 0 هو نقطة حفظ، وكل عدد آخر هو عدد القطع الذهبيّة التي جمعها اللاعب. كي توفّر اللعبة مكانًا، تُبقي آخر `n` نقاط حفظ فقط، وتحذف نقاط الحفظ التي قبلها. باقي الحلقات تبقى بنفس الترتيب. اكتب العملية. تُعيد العملية الحلقة الأولى في السلسلة بعد الحذف.",
      signature: "public static Node<int> KeepLastSaves(Node<int> lst, int n)",
      input: "سلسلة حلقات `lst`، وقد تكون فارغة، وعدد `n` ليس سالبًا.", output: "الحلقة الأولى في السلسلة بعد الحذف، أو `null` إذا بقيت فارغة.", keep: false, keepNote: "نحذف حلقات من نفس السلسلة، بلا حلقات جديدة.",
      before: [{ kind: "chain", label: "قبل: `n = 2`", items: [0, 5, 0, 3, 0, 8, 0], pointers: [["lst", 0]] }],
      after: [{ kind: "chain", label: "بعد: بقيت آخر نقطتين", items: [5, 3, 0, 8, 0], pointers: [["lst", 0]] }],
      hints: ["كم نقطة حفظ يجب أن تحذف؟ أي عدد ينقصك كي تحسب ذلك؟", "النقاط التي تُحذف هي الأولى في السلسلة. ماذا يحدث إذا كانت الحلقة الأولى واحدة منها؟"],
      steps: [
        "مرور أوّل: نعدّ نقاط الحفظ في `c`. يجب أن نحذف أوّل `c - n` منها.",
        "مرور ثانٍ بمؤشّرين: ما دام بقي ما نحذفه، نحذف كل حلقة قيمتها 0.",
        "إذا حذفنا الحلقة الأولى نحرّك `lst`، لذلك يجب أن تُعيد العملية `lst`.",
      ],
      code: `
        public static Node<int> KeepLastSaves(Node<int> lst, int n)
        {
            int c = 0;
            for (Node<int> p = lst; p != null; p = p.GetNext())
                if (p.GetValue() == 0)
                    c++;
            int toDelete = c - n;
            Node<int> prev = null, cur = lst;
            while (cur != null && toDelete > 0)
            {
                if (cur.GetValue() == 0)
                {
                    if (prev == null)
                        lst = cur.GetNext();
                    else
                        prev.SetNext(cur.GetNext());
                    toDelete--;
                }
                else
                    prev = cur;
                cur = cur.GetNext();
            }
            return lst;
        }`,
      lib: PRINT,
      prove: { lib: PRINT, run: chainOf("a", "int", [0, 5, 0, 3, 0, 8, 0]) + "\nPrint(KeepLastSaves(a, 2));", out: "5 → 3 → 0 → 8 → 0 → null" },
      efficiency: "نسمّي عدد الحلقات `L`. مروران على السلسلة على الأكثر: `O(L)`.",
      tests: [
        { given: "سلسلة فارغة، `n = 1`", run: "Print(KeepLastSaves(null, 1));", out: "null" },
        { given: "نقاط الحفظ أقل من `n`: `4 → 0`، `n = 3`", run: chainOf("a", "int", [4, 0]) + "\nPrint(KeepLastSaves(a, 3));", out: "4 → 0 → null" },
        { given: "كل الحلقات نقاط حفظ: `0 → 0 → 0`، `n = 0`", run: chainOf("a", "int", [0, 0, 0]) + "\nPrint(KeepLastSaves(a, 0));", out: "null" },
        { given: "حلقتان متجاورتان للحذف: `6 → 0 → 0 → 0`، `n = 1`", run: chainOf("a", "int", [6, 0, 0, 0]) + "\nPrint(KeepLastSaves(a, 1));", out: "6 → 0 → null" },
      ],
      mistakes: [
        "عملية لا تُعيد شيئًا: إذا حُذفت الحلقة الأولى، يبقى مع من استدعى العملية مؤشّر إلى الحلقة المحذوفة.",
        "العدّ من نهاية السلسلة: في سلسلة حلقات نتقدّم إلى الأمام فقط، لذلك نعدّ أوّلًا.",
      ],
    }),
  },

  3: {
    topic: "شجرة ثنائيّة: مستوى عقدة والبحث من كل عقدة",
    skills: ["عملية تراجعية تحمل المستوى", "إعادة قيمة خاصّة عندما لا نجد", "مرور على كل العُقد", "استعمال عملية داخل عملية"],
    level: "متقدّم",
    read: ["m06-l01-p01", "m06-l03-p01", "m06-l04-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("انظر إلى رسم الشجرة التي في الجدول. اكتب بجانب كل سطر من العُقد رقم المستوى، ثم صِل كل عدد بالعدد المعاكس له."),
      FIG("شجرة المثال `t`", [{ kind: "tree", label: "11 عقدة، الجذر 5", tree: EXAM_T, pointers: [["t", ""]] }]),
    ],
    hints: [
      "ما المعلومة التي تنقصك عن كل عدد كي تحسب الفرق؟ هل عقدة الشجرة تعرف مستواها؟",
      "اكتب عملية مساعدة تبحث عن عدد واحد. لتعرف المستوى، انقل معها عددًا يكبر بواحد في كل نزول. ماذا تُعيد إذا وصلت إلى `null`؟",
      "في البند ب قف على كل عقدة واسأل عن زوجها. أين يمكن أن يكون الزوج: تحت العقدة فقط، أم في كل الشجرة؟",
    ],
    steps: [
      "عملية مساعدة `Level(t, x, lvl)` تُعيد مستوى `x`. إذا وصلنا إلى `null` نُعيد `-1`، وإذا وجدنا `x` نُعيد `lvl`.",
      "نبحث في الابن الأيسر مع `lvl + 1`. إذا أعاد البحث `-1` نبحث في الابن الأيمن.",
      "`LevelGap` تحسب مستوى `num` ومستوى العدد المعاكس. إذا لم يوجد المعاكس نُعيد `-1`، وإلا نُعيد الفرق بالقيمة المطلقة.",
      "نحن نقرأ من الشجرة فقط، لذلك تبقى كما كانت.",
      "`MaxGapFrom` تمرّ على كل العُقد، وتستدعي `LevelGap` مع قيمة كل عقدة. البحث دائمًا في الشجرة كلها، من `root`.",
      "نحفظ أكبر قيمة. إذا لم يوجد أي زوج تبقى `-1`.",
      "`LevelGap` تفترض أن `num` يظهر في الشجرة، كما كُتب في السؤال.",
    ],
    efficiency: "نسمّي عدد العُقد `n`. في `LevelGap` بحثان في الشجرة: `O(n)`. في `MaxGap` نستدعي `LevelGap` مرّة لكل عقدة: `n · O(n) = O(n²)`.",
    trace: {
      run: treeOf("t", [1, [2, -1, null], -2]) + "\nConsole.WriteLine(MaxGap(t));", quiet: ["Level"],
      given: "شجرة صغيرة: الجذر 1، وابناه 2 و `-2`، والعدد `-1` ابن أيسر للعقدة 2. العملية `Level` تعمل هنا بلا خطوات، كي نرى المرور على العُقد.", max: 150,
    },
    after: [{ kind: "tree", label: "الشجرة لم تتغيّر. أكبر فرق بين 3 و `-3`", tree: EXAM_T, hi: ["R", "LLLL"] }],
    tests: [
      { given: "شجرة المثال، `MaxGap`", run: treeOf("t", EXAM_T) + "\nConsole.WriteLine(MaxGap(t));", out: "3" },
      { given: "عقدة واحدة: 4، `MaxGap`", run: treeOf("t", 4) + "\nConsole.WriteLine(MaxGap(t));", out: "-1" },
      { given: "الزوج في نفس المستوى: الجذر 1 وابناه 7 و `-7`، `LevelGap(t, 7)`", run: treeOf("t", [1, 7, -7]) + "\nConsole.WriteLine(LevelGap(t, 7));", out: "0" },
      { given: "الزوج في فرعين مختلفين: الجذر 1، تحته 2 و 3، وتحت 3 العدد `-2`", run: treeOf("t", [1, 2, [3, -2, null]]) + "\nConsole.WriteLine(MaxGap(t));", out: "1" },
      { given: "سلسلة إلى اليسار: 9 ثم 8 ثم 7 ثم `-9`، `LevelGap(t, -9)`", run: treeOf("t", [9, [8, [7, -9, null], null], null]) + "\nConsole.WriteLine(LevelGap(t, -9));", out: "3" },
    ],
    mistakes: [
      "البحث عن العدد المعاكس تحت العقدة فقط: الزوج قد يكون في فرع آخر من الشجرة، مثل 3 و `-3` في المثال.",
      "إعادة `lvl + 1` عندما نصل إلى `null`: يبدو كأننا وجدنا العدد في مستوى لا يوجد فيه.",
      "جمع نتيجتي البحث في الابنين: عندما لا نجد العدد في أحدهما نجمع `-1` مع المستوى، والنتيجة خاطئة.",
      "نسيان القيمة المطلقة: نحصل على فرق سالب عندما يكون `num` أعلى من زوجه.",
      "استعمال مصفوفة لحفظ المستويات: كُتب في السؤال أن حلًّا كهذا لا يحصل على درجات.",
    ],
    alternative: {
      why: "في البند ب نعرف مستوى العقدة الحاليّة من النزول، لذلك يكفي بحث واحد، عن العدد المعاكس فقط. عدد البحوث يصغر إلى النصف، والنجاعة تبقى `O(n²)`.",
      code: `
        static int Level(BinNode<int> t, int x, int lvl)
        {
            if (t == null)
                return -1;
            if (t.GetValue() == x)
                return lvl;
            int left = Level(t.GetLeft(), x, lvl + 1);
            if (left != -1)
                return left;
            return Level(t.GetRight(), x, lvl + 1);
        }

        static int MaxGapFrom(BinNode<int> root, BinNode<int> node, int lvl)
        {
            if (node == null)
                return -1;
            int best = -1;
            int other = Level(root, -node.GetValue(), 0);
            if (other != -1)
                best = Math.Abs(lvl - other);
            best = Math.Max(best, MaxGapFrom(root, node.GetLeft(), lvl + 1));
            return Math.Max(best, MaxGapFrom(root, node.GetRight(), lvl + 1));
        }

        public static int MaxGap(BinNode<int> t)
        {
            return MaxGapFrom(t, t, 0);
        }`,
      run: treeOf("t", EXAM_T) + "\nConsole.WriteLine(MaxGap(t));\nConsole.WriteLine(MaxGap(new BinNode<int>(4)));", out: "3\n-1",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "الطابق الأغنى",
      ask: "بيت من غرف مرسوم كشجرة ثنائيّة: كل عقدة هي غرفة، وقيمتها عدد القطع الذهبيّة فيها. قيمة سالبة تعني غرفة فيها دَين. الطابق هو مستوى في الشجرة، والجذر في الطابق 0. اكتب عملية تُعيد رقم الطابق الذي مجموع قيمه هو الأكبر. إذا تساوى طابقان أو أكثر، تُعيد العملية الرقم الأصغر.",
      signature: "public static int RichestLevel(BinNode<int> t)",
      input: "شجرة ثنائيّة `t` من أعداد صحيحة، ليست فارغة.", output: "رقم المستوى الذي مجموع قيمه هو الأكبر.", keep: true,
      figure: "المثال: مجاميع الطوابق 5 ثم 9 ثم 8",
      before: [{ kind: "tree", label: "الطابق 1 هو الأغنى", tree: [5, [2, 4, -3], [7, null, 7]], hi: ["L", "R"] }],
      hints: ["كيف تحسب مجموع طابق واحد إذا أعطيتك رقمه؟ ماذا يحدث لهذا الرقم عندما ننزل إلى ابن؟", "إلى أي طابق نصل؟ احسب ارتفاع الشجرة، ثم افحص كل الطوابق من 0."],
      steps: [
        "`LevelSum(t, k)` تُعيد مجموع الطابق `k`. عندما يكون `k = 0` نُعيد قيمة العقدة، وإلا نجمع من الابنين مع `k - 1`.",
        "`Height` تُعيد رقم آخر طابق. ارتفاع شجرة فارغة هو `-1`.",
        "نبدأ من الطابق 0 ومجموعه، ثم نفحص كل طابق. نغيّر الجواب فقط إذا كان المجموع أكبر تمامًا، فيبقى الرقم الأصغر عند التساوي.",
      ],
      code: `
        static int LevelSum(BinNode<int> t, int k)
        {
            if (t == null)
                return 0;
            if (k == 0)
                return t.GetValue();
            return LevelSum(t.GetLeft(), k - 1) + LevelSum(t.GetRight(), k - 1);
        }

        static int Height(BinNode<int> t)
        {
            if (t == null)
                return -1;
            return 1 + Math.Max(Height(t.GetLeft()), Height(t.GetRight()));
        }

        public static int RichestLevel(BinNode<int> t)
        {
            int best = 0;
            int bestSum = LevelSum(t, 0);
            int h = Height(t);
            for (int k = 1; k <= h; k++)
            {
                int sum = LevelSum(t, k);
                if (sum > bestSum)
                {
                    best = k;
                    bestSum = sum;
                }
            }
            return best;
        }`,
      prove: { run: treeOf("t", [5, [2, 4, -3], [7, null, 7]]) + "\nConsole.WriteLine(RichestLevel(t));", out: "1" },
      efficiency: "`n` هو عدد العُقد و `h` هو ارتفاع الشجرة. كل حساب لطابق يمرّ على `n` عُقد على الأكثر، وعدد الطوابق `h + 1`: `O(n · h)`. في شجرة تشبه سلسلة `h = n - 1`، إذن أسوأ حالة `O(n²)`.",
      tests: [
        { given: "عقدة واحدة: 4", run: treeOf("t", 4) + "\nConsole.WriteLine(RichestLevel(t));", out: "0" },
        { given: "كل القيم سالبة: `-5`، وتحته `-3`، وتحته `-1`", run: treeOf("t", [-5, [-3, -1, null], null]) + "\nConsole.WriteLine(RichestLevel(t));", out: "2" },
        { given: "تساوٍ: الجذر 6 وابناه 2 و 4", run: treeOf("t", [6, 2, 4]) + "\nConsole.WriteLine(RichestLevel(t));", out: "0" },
      ],
      mistakes: [
        "البدء من `bestSum = 0`: عندما تكون كل المجاميع سالبة لا نجد أي طابق، ونُعيد 0 دائمًا.",
        "كتابة `>=` في المقارنة: عند التساوي نُعيد الطابق الأكبر رقمًا.",
      ],
    }),
  },
};
