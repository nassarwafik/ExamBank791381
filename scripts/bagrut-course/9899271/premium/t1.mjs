// DS4 — the layer of «امتحان تجريبي 1» (see ../premium.mjs). Everything here is the book's, never the exam's.
import { XP, XH, FIG, EXERCISE, dedent, queueOf, chainOf, treeOf } from "../../../ds-course/dsl.mjs";
import exam from "../t1.mjs";

/** The named methods / classes of an exam question's worked program, copied from the program itself: what a trace shows, or what a test
 *  runs when only some of the program's methods matter. */
export function cut(unit, question, ...names) {
  const page = unit.lessons.flatMap(l => l.pages).find(p => p.title.startsWith("السؤال " + question + " "));
  const code = page.blocks.at(-1).code;
  return names.map(name => {
    const at = new RegExp("^[ \\t]*(?:public |static )[^\\n;=]*\\b" + name + "\\b *(?:\\(.*)?$", "m").exec(code);
    if (!at) throw new Error("cut: no " + name + " in " + page.title);
    let i = code.indexOf("{", at.index), depth = 0;
    for (; i < code.length; i++) { if (code[i] === "{") depth++; else if (code[i] === "}" && --depth === 0) break; }
    return dedent(code.slice(at.index, i + 1));
  }).join("\n\n");
}

const PAIRS = cut(exam, 1, "ClosePairs");
const pairs = (v, d) => queueOf("q", "int", v) + `\nConsole.WriteLine(ClosePairs(q, ${d}));`;
const LIST = [4, 7, 2, 9, 5, 1];
const SPLIT_TREE = [73846, [738, [73, 7, 3], 8], [46, 4, 6]];

const LEADERS = `
  public static bool Top(Node<int> lst, int x)
  {
      if (lst == null)
          return true;
      if (lst.GetValue() > x)
          return false;
      return Top(lst.GetNext(), x);
  }

  public static int Secret(Node<int> lst)
  {
      if (lst == null)
          return 0;
      int r = Secret(lst.GetNext());
      if (Top(lst.GetNext(), lst.GetValue()))
          return r + 1;
      return r;
  }`;

export default {
  1: {
    topic: "الدور: مقارنة كل زوج من العناصر",
    skills: ["المرور على دور", "المقارنة بين أزواج", "القيمة المطلقة"],
    level: "متوسط",
    read: ["m05-l02-p01", "m05-l90-p91", "m02-l06-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم الدَّوْر، وضع خطًّا بين عنصري كل زوج قريب من مثال السؤال. ثم اسأل: كيف أتأكد أنني لم أنسَ زوجًا، ولم أعدّ زوجًا مرتين؟"),
      FIG("الدَّوْر الذي في السؤال: القيمة 8 في الرأس", [{ kind: "queue", label: "`q`", items: [8, 3, 12, 5, 9, 20, 4] }]),
    ],
    hints: [
      "خذ عنصرًا واحدًا فقط. مع أي عناصر يجب أن تقارنه؟",
      "الدَّوْر يُظهر الرأس فقط. كي ترى باقي العناصر يجب أن تُخرجها. أين تحفظها حتى تحتاج إليها مرة ثانية؟",
      "اكتب تكرارًا خارجيًّا يعمل ما دام في الدَّوْر عناصر. داخله تكرار يُفرغ الدَّوْر إلى دَوْر مساعد ويعدّ، ثم تكرار يُعيد العناصر.",
    ],
    steps: [
      "نُخرج العنصر الأول من `q` ونحفظه في `x`. لن يعود `x` إلى الدَّوْر.",
      "نُخرج كل عنصر `y` من العناصر الباقية. إذا كان `Math.Abs(x - y) <= d` نزيد العدّاد. `Math.Abs` تُعيد القيمة المطلقة، أي العدد بلا إشارة ناقص.",
      "ندخل `y` إلى الدَّوْر المساعد `temp`، لأننا نحتاج إليه في المقارنات القادمة.",
      "نُعيد كل العناصر من `temp` إلى `q`، ونبدأ من جديد مع العنصر التالي.",
      "عندما يفرغ `q` نكون قد قارنّا كل زوج مرة واحدة: `x` يُقارن فقط بمن جاء بعده.",
    ],
    efficiency: "نسمّي عدد العناصر `n`. العنصر الأول يُقارن مع `n − 1` عناصر، والثاني مع `n − 2`، وهكذا. المجموع `n(n − 1)/2`، إذن `O(n²)`. الإعادة من الدَّوْر المساعد تضيف عملًا بالمقدار نفسه، فلا تغيّر الدرجة.",
    trace: { code: PAIRS, run: pairs([5, 8, 6], 2), given: "الدَّوْر `q = [5,8,6]` و `d = 2`.", max: 150 },
    after: [{ kind: "queue", label: "`q` بعد `ClosePairs`: فارغ", items: [] }],
    tests: [
      { code: PAIRS, given: "دَوْر السؤال، `d = 2`", run: pairs([8, 3, 12, 5, 9, 20, 4], 2), out: "4" },
      { code: PAIRS, given: "عنصران والفرق يساوي `d`: `[1,4]`، `d = 3`", run: pairs([1, 4], 3), out: "1" },
      { code: PAIRS, given: "`d = 0` وقيم متساوية: `[7,2,7,7]`", run: pairs([7, 2, 7, 7], 0), out: "3" },
      { code: PAIRS, given: "أعداد سالبة: `[-3,2,-1]`، `d = 2`", run: pairs([-3, 2, -1], 2), out: "1" },
      { code: PAIRS, given: "كل الأزواج قريبة: `[1,2,3,4]`، `d = 10`", run: pairs([1, 2, 3, 4], 10), out: "6" },
    ],
    mistakes: [
      "مقارنة كل عنصر بالعنصر الذي بعده فقط: نخسر الأزواج البعيدة، مثل `(8, 9)` في دَوْر السؤال.",
      "كتابة `< d` بدل `<= d`: زوج فرقه يساوي `d` بالضبط لا يُعدّ.",
      "نسيان `Math.Abs`: الفرق `3 − 12` سالب، فيُعدّ زوجًا قريبًا بالخطأ.",
      "إعادة `x` إلى `q` في آخر كل دورة: الدَّوْر لا يفرغ أبدًا، والبرنامج لا يتوقف.",
    ],
    alternative: {
      why: "ننقل العناصر مرة واحدة إلى دَوْر `all` ونعدّها. بعد ذلك ندير `all`: كل عنصر نُخرجه للمقارنة ندخله فورًا إلى النهاية. نعرف كم عنصرًا بقي، فنعرف متى تنتهي الدورة. بعد الدورة يعود الترتيب كما كان. الدرجة تبقى `O(n²)`.",
      code: `
        public static int ClosePairsRotate(Queue<int> q, int d)
        {
            int n = 0, count = 0;
            Queue<int> all = new Queue<int>();
            while (!q.IsEmpty())
            {
                all.Insert(q.Remove());
                n++;
            }
            for (int left = n - 1; left > 0; left--)
            {
                int x = all.Remove();
                for (int i = 0; i < left; i++)
                {
                    int y = all.Remove();
                    if (Math.Abs(x - y) <= d)
                        count++;
                    all.Insert(y);
                }
            }
            return count;
        }`,
      run: queueOf("q", "int", [8, 3, 12, 5, 9, 20, 4]) + "\nConsole.WriteLine(ClosePairsRotate(q, 2));", out: "4",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "طردان في مصعد البضائع", figure: "المثال",
      ask: "في الدَّوْر `q` أوزان طرود تنتظر مصعد البضائع. المصعد ينقل طردين معًا، بشرط أن يكون مجموع وزنيهما أصغر من `max` أو مساويًا له. اكتب عملية تُعيد أكبر مجموع مسموح لطردين. إذا لم يوجد زوج مسموح تُعيد العملية `-1`. لا تستعمل مصفوفة.",
      signature: "public static int BestLoad(Queue<int> q, int max)",
      input: "دَوْر `q` من أعداد موجبة فيه عنصران على الأقل، وعدد موجب `max`.", output: "أكبر مجموع لوزنين لا يزيد عن `max`، أو `-1`.", keep: false,
      before: [{ kind: "queue", label: "المثال: مع `max = 100` أفضل زوج هو 60 و 35", items: [60, 50, 80, 35] }],
      hints: ["هل يكفي أن نأخذ الطردين الأثقل؟ جرّب على المثال.", "افحص كل زوج مرة واحدة، كما في السؤال السابق. ماذا تحفظ بدل العدّاد؟"],
      steps: [
        "نبدأ مع `best = -1`: لم نجد زوجًا بعد.",
        "نُخرج الوزن الأول `x`، ونمرّ على كل الأوزان الباقية بمساعدة دَوْر مساعد.",
        "لكل وزن `y` نفحص شرطين: المجموع لا يزيد عن `max`، والمجموع أكبر من `best`. إذا تحقّق الشرطان نحدّث `best`.",
        "نُعيد الأوزان إلى `q` ونكرّر حتى يفرغ.",
      ],
      code: `
        public static int BestLoad(Queue<int> q, int max)
        {
            int best = -1;
            while (!q.IsEmpty())
            {
                int x = q.Remove();
                Queue<int> temp = new Queue<int>();
                while (!q.IsEmpty())
                {
                    int y = q.Remove();
                    if (x + y <= max && x + y > best)
                        best = x + y;
                    temp.Insert(y);
                }
                while (!temp.IsEmpty())
                    q.Insert(temp.Remove());
            }
            return best;
        }`,
      prove: { run: queueOf("q", "int", [60, 50, 80, 35]) + "\nConsole.WriteLine(BestLoad(q, 100));", out: "95" },
      efficiency: "`O(n²)` حيث `n` عدد الطرود: نفحص كل زوج مرة واحدة.",
      tests: [
        { given: "لا يوجد زوج مسموح: `[70,90]`، `max = 100`", run: queueOf("q", "int", [70, 90]) + "\nConsole.WriteLine(BestLoad(q, 100));", out: "-1" },
        { given: "المجموع يساوي `max`: `[40,60,55]`", run: queueOf("q", "int", [40, 60, 55]) + "\nConsole.WriteLine(BestLoad(q, 100));", out: "100" },
        { given: "طردان بالوزن نفسه: `[30,30]`، `max = 60`", run: queueOf("q", "int", [30, 30]) + "\nConsole.WriteLine(BestLoad(q, 60));", out: "60" },
      ],
      mistakes: ["أخذ أثقل طردين: 80 و 60 مجموعهما أكبر من 100، فالزوج غير مسموح.", "البدء مع `best = 0`: عندما لا يوجد زوج مسموح تُعيد العملية 0 بدل `-1`."],
    }),
  },
  2: {
    topic: "سلسلة حلقات: تتبّع عمليتين تراجعيتين، واحدة تستدعي الأخرى",
    skills: ["تتبّع تراجعية", "جمع النتيجة في طريق العودة", "شرح عمل العملية بالكلمات", "حساب النجاعة"],
    level: "متوسط",
    read: ["m03-l06-p01", "m01-l02-p01", "m02-l06-p01"],
    before: [
      XH("قبل أن تتتبّع", 3),
      XP("ارسم السلسلة. انزل حتى `null` بلا أن تحسب شيئًا. بعد ذلك ارجع من النهاية إلى البداية، واكتب فوق كل حلقة القيمة التي تُعيدها العملية."),
      FIG("السلسلة التي في السؤال", [{ kind: "chain", label: "`lst`", items: LIST, pointers: [["lst", 0]] }]),
    ],
    hints: [
      "في `What` يأتي الاستدعاء التراجعي قبل المقارنة. متى تُنفَّذ المقارنة: في النزول أم في العودة؟",
      "اكتب جدولًا: سطر لكل حلقة، وعمود للقيمة `r` التي وصلت من بقية السلسلة، وعمود للقيمة التي تُعيدها الحلقة. املأه من آخر حلقة.",
      "في `Guess` لا تتتبّع `What` من جديد. اقرأ الاستدعاء بالكلمات: أي سلسلة تتلقّى `What`، وما هو `x`؟ ثم اكتب عددًا واحدًا لكل حلقة واجمع.",
    ],
    steps: [
      "`What(lst, 5)`: ننزل حتى `null` التي تُعيد 0. ثم نرجع: 1 تُعيد 1، و 5 تُعيد 1، و 9 تُعيد 1، و 2 تُعيد 2، و 7 تُعيد 2، و 4 تُعيد 3.",
      "الشرح: `What` تُعيد عدد الحلقات التي قيمتها أصغر من `x`. كل حلقة كهذه تضيف 1، وكل حلقة أخرى تُعيد ما وصلها بلا تغيير.",
      "`Guess` تستدعي `What` على ما بعد الحلقة، و `x` هو قيمة الحلقة نفسها. إذن لكل حلقة نعدّ القيم الأصغر منها التي تأتي بعدها.",
      "في السؤال: للحلقة 4 نعدّ 2، وللحلقة 7 نعدّ 3، وللحلقة 2 نعدّ 1، وللحلقة 9 نعدّ 2، وللحلقة 5 نعدّ 1، وللحلقة 1 نعدّ 0. المجموع 9.",
      "الشرح: `Guess` تُعيد عدد الأزواج التي فيها قيمة كبيرة، وبعدها في السلسلة قيمة أصغر منها.",
      "جرّب بنفسك في المحرّر: البرنامج التالي يطبع نتيجة `What` لكل حلقة. «تشغيل مرئي» يعرض الاستدعاءات واحدًا واحدًا.",
    ],
    efficiency: "نسمّي عدد الحلقات `n`. في `What` استدعاء واحد لكل حلقة وعمل ثابت في كل استدعاء: `O(n)`. أما `Guess` فتستدعي `What` لكل حلقة على ما بعدها: `(n − 1) + (n − 2) + … + 0 = n(n − 1)/2`، إذن `O(n²)`.",
    trace: { code: cut(exam, 2, "What", "Guess"), run: chainOf("lst", "int", [3, 1, 2]) + "\nConsole.WriteLine(Guess(lst));", given: "السلسلة `lst → 3 → 1 → 2 → null`.", max: 150 },
    after: [{ kind: "chain", label: "`lst` بعد `Guess`: لم تتغيّر", items: LIST, pointers: [["lst", 0]] }],
    tests: [
      { given: "سلسلة السؤال: `What(lst, 5)` ثم `Guess(lst)`", run: chainOf("lst", "int", LIST) + "\nConsole.WriteLine(What(lst, 5));\nConsole.WriteLine(Guess(lst));", out: "3\n9" },
      { given: "سلسلة فارغة (`null`)", run: chainOf("lst", "int", []) + "\nConsole.WriteLine(What(lst, 5));\nConsole.WriteLine(Guess(lst));", out: "0\n0" },
      { given: "ترتيب تصاعدي: `1 → 2 → 3`", run: chainOf("lst", "int", [1, 2, 3]) + "\nConsole.WriteLine(Guess(lst));", out: "0" },
      { given: "ترتيب تنازلي: `4 → 3 → 2 → 1`", run: chainOf("lst", "int", [4, 3, 2, 1]) + "\nConsole.WriteLine(Guess(lst));", out: "6" },
      { given: "قيم متساوية: `5 → 5 → 5`", run: chainOf("lst", "int", [5, 5, 5]) + "\nConsole.WriteLine(Guess(lst));", out: "0" },
    ],
    mistakes: [
      "جمع 1 في طريق النزول: المقارنة مكتوبة بعد الاستدعاء، فهي تُنفَّذ في طريق العودة. في هذا المثال النتيجة نفسها، لكن التتبّع خاطئ وتخسر درجات.",
      "قراءة `<` كأنها `<=`: عندها تُعدّ الحلقة 5 في `What(lst, 5)`، ونحصل على 4 بدل 3.",
      "في `Guess` مقارنة الحلقة بكل السلسلة، لا بما بعدها فقط: `What` تبدأ من `lst.GetNext()`.",
      "شرح العملية سطرًا سطرًا («إذا كانت null تُعيد 0…»). المطلوب جملة واحدة: ماذا تعني القيمة التي تُعيدها؟",
    ],
    alternative: {
      why: "العمليتان نفسهما بأمر `while` بدل التراجعية. أمر `while` الخارجي يقف على حلقة، وأمر `while` الداخلي يعدّ القيم الأصغر منها في الحلقات التي بعدها. النتيجة هي نفسها والنجاعة هي نفسها `O(n²)`، لكن الاستدعاءات لا تتراكم.",
      code: `
        public static int GuessLoops(Node<int> lst)
        {
            int count = 0;
            while (lst != null)
            {
                Node<int> pos = lst.GetNext();
                while (pos != null)
                {
                    if (pos.GetValue() < lst.GetValue())
                        count++;
                    pos = pos.GetNext();
                }
                lst = lst.GetNext();
            }
            return count;
        }`,
      run: chainOf("lst", "int", LIST) + "\nConsole.WriteLine(GuessLoops(lst));", out: "9",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "العملية السرّية وأطوال الأبراج", figure: "المثال",
      ask: "في السلسلة أطوال أبراج تقف في صف واحد. أمامك العمليتان `Top` و `Secret`. (1) ماذا يطبع السطر `Console.WriteLine(Secret(lst))` للسلسلة التي في الرسم؟ اعرض التتبّع. (2) اشرح في جملة واحدة ماذا تُعيد `Secret`. (3) اكتب عملية `NoRecursion` بلا تراجعية، تُعيد دائمًا نفس ما تُعيده `Secret`.",
      signature: LEADERS + "\n\n  public static int NoRecursion(Node<int> lst)",
      input: "سلسلة أعداد صحيحة `lst`، وقد تكون فارغة.", output: "العدد الذي تُعيده `Secret(lst)`.", keep: true,
      before: [{ kind: "chain", label: "المثال", items: [6, 9, 4, 7, 2], pointers: [["lst", 0]] }],
      hints: ["ماذا تعني `Top(lst, x)`؟ متى تُعيد `false`؟", "لكل برج اسأل: هل يوجد بعده برج أعلى منه؟", "في الحل بلا تراجعية: مؤشّر على البرج الحالي، ومؤشّر ثانٍ يمرّ على كل ما بعده."],
      steps: [
        "`Top(lst, x)` تُعيد `true` إذا لم توجد في السلسلة قيمة أكبر من `x`.",
        "نتتبّع من النهاية: 2 هو الأخير فيُعدّ، و 7 لا يوجد بعده أكبر منه فيُعدّ، و 4 بعده 7 فلا يُعدّ، و 9 يُعدّ، و 6 بعده 9 فلا يُعدّ. يُطبع 3.",
        "الشرح: `Secret` تُعيد عدد الأبراج التي لا يوجد بعدها برج أعلى منها.",
        "بلا تراجعية: لكل حلقة `p` نبدأ مع `top = true`، ونمرّ بـ `r` على ما بعدها. إذا وجدنا قيمة أكبر تصبح قيمة `top` هي `false`.",
      ],
      answer: "يُطبع 3: الأبراج 9 و 7 و 2.",
      code: `
        public static int NoRecursion(Node<int> lst)
        {
            int count = 0;
            for (Node<int> p = lst; p != null; p = p.GetNext())
            {
                bool top = true;
                for (Node<int> r = p.GetNext(); r != null; r = r.GetNext())
                {
                    if (r.GetValue() > p.GetValue())
                        top = false;
                }
                if (top)
                    count++;
            }
            return count;
        }`,
      lib: LEADERS,
      prove: { lib: LEADERS, run: chainOf("lst", "int", [6, 9, 4, 7, 2]) + "\nConsole.WriteLine(Secret(lst));\nConsole.WriteLine(NoRecursion(lst));", out: "3\n3" },
      efficiency: "`O(n²)` في الحالتين، حيث `n` عدد الحلقات: لكل حلقة نمرّ في أسوأ حالة على كل ما بعدها.",
      tests: [
        { given: "سلسلة فارغة", run: chainOf("lst", "int", []) + "\nConsole.WriteLine(Secret(lst));\nConsole.WriteLine(NoRecursion(lst));", out: "0\n0" },
        { given: "أطوال متساوية: `5 → 5 → 5`", run: chainOf("lst", "int", [5, 5, 5]) + "\nConsole.WriteLine(Secret(lst));\nConsole.WriteLine(NoRecursion(lst));", out: "3\n3" },
        { given: "ترتيب تصاعدي: `1 → 2 → 3`", run: chainOf("lst", "int", [1, 2, 3]) + "\nConsole.WriteLine(Secret(lst));\nConsole.WriteLine(NoRecursion(lst));", out: "1\n1" },
      ],
      mistakes: ["عدم عدّ آخر برج: لا يوجد بعده شيء، إذن لا يوجد أعلى منه، فهو يُعدّ.", "قراءة `>` كأنها `>=`: عندها لا يُعدّ برج إذا جاء بعده برج بنفس الطول."],
    }),
  },
  3: {
    topic: "شجرة ثنائية: بناء ابنين من أرقام العدد، ثم بناء تراجعي",
    skills: ["فصل أرقام عدد بالقسمة والباقي", "إضافة ابنين إلى ورقة", "تتبّع بناء شجرة", "شرح عمل العملية بالكلمات"],
    level: "متوسط",
    read: ["m06-l02-p02", "m06-l03-p01", "m01-l03-p01"],
    before: [
      XH("قبل أن تكتب", 3),
      XP("ارسم الورقة 4825 قبل العملية وبعدها. اكتب بجانبها: كم رقمًا فيها؟ كم رقمًا يذهب إلى اليمين؟ على أي عدد نقسم كي نفصل هذه الأرقام؟"),
      FIG("مثال الامتحان: الورقة 4825 قبل `CutDigits` وبعدها", [{ kind: "tree", label: "قبل", tree: 4825 }, { kind: "tree", label: "بعد", tree: [4825, 48, 25] }]),
    ],
    hints: [
      "كيف تأخذ آخر رقم من عدد؟ وكيف تأخذ آخر رقمين؟ أي عدد يتغيّر بين الحالتين؟",
      "احسب العدد `p`: واحد وبعده أصفار، بعدد الأرقام التي تريد قصّها من اليمين.",
      "الباقي من القسمة على `p` يعطي جزءًا، وناتج القسمة يعطي الجزء الآخر. في البند ب ارسم الشجرة مستوى بعد مستوى، ولا تتوقف حتى تكون كل ورقة رقمًا واحدًا.",
    ],
    steps: [
      "نحسب `d`، عدد الأرقام، بواسطة `NumDigits`. إذا كان `d = 1` نُعيد `false` ولا نضيف شيئًا.",
      "نبدأ من `p = 1` ونضربه في 10 عدد `d / 2` من المرات. مثلًا: لأربعة أرقام `p = 100`.",
      "الأرقام اليمنى هي `v % p`، والأرقام اليسرى هي `v / p`. الأصفار في بداية الجزء الأيمن تختفي وحدها، لأننا نحفظ عددًا صحيحًا.",
      "نضيف الابنين بواسطة `SetLeft` و `SetRight`، ونُعيد `true`.",
      "تتبّع `What` للعدد 73846: يصبح 738 و 46. ثم 738 يصبح 73 و 8. ثم 73 يصبح 7 و 3. و 46 يصبح 4 و 6.",
      "في الشجرة خمس أوراق، وكل ورقة تُعيد 1. إذن تُعيد `What` القيمة 5.",
      "الشرح: `What` تقصّ العدد حتى تصبح كل ورقة رقمًا واحدًا، وتُعيد عدد أرقام العدد الأصلي.",
    ],
    efficiency: "نسمّي عدد الأرقام `d`. تمرّ `CutDigits` على الأرقام مرتين على الأكثر: مرة للعدّ، ومرة لحساب `p`. إذن `O(d)`. أما `What` فتبني `2d − 1` عقدة. في كل مستوى نقصّ معًا `d` أرقام على الأكثر، وعدد المستويات نحو `log d`، إذن `O(d log d)`.",
    trace: { code: cut(exam, 3, "CutDigits", "What"), lib: cut(exam, 3, "NumDigits"), quiet: ["NumDigits"], run: treeOf("tr", 738) + "\nConsole.WriteLine(What(tr));", given: "ورقة `tr` قيمتها 738. العملية `NumDigits` تعمل بلا خطوات.", max: 150 },
    after: [{ kind: "tree", label: "الشجرة بعد `What` للعدد 73846", tree: SPLIT_TREE }],
    tests: [
      { given: "السؤال: `What` لورقة قيمتها 73846", run: treeOf("tr", 73846) + "\nConsole.WriteLine(What(tr));\nConsole.WriteLine(ShowTree(tr));", out: "5\n73846(738(73(7, 3), 8), 46(4, 6))" },
      { given: "رقم واحد: 6", run: treeOf("tr", 6) + "\nConsole.WriteLine(CutDigits(tr));\nConsole.WriteLine(ShowTree(tr));", out: "False\n6" },
      { given: "القيمة 0", run: treeOf("tr", 0) + "\nConsole.WriteLine(CutDigits(tr));\nConsole.WriteLine(ShowTree(tr));", out: "False\n0" },
      { given: "رقمان والأيمن صفر: 90", run: treeOf("tr", 90) + "\nConsole.WriteLine(CutDigits(tr));\nConsole.WriteLine(ShowTree(tr));", out: "True\n90(9, 0)" },
      { given: "عدد أرقام فردي: 307", run: treeOf("tr", 307) + "\nConsole.WriteLine(CutDigits(tr));\nConsole.WriteLine(ShowTree(tr));", out: "True\n307(30, 7)" },
    ],
    mistakes: [
      "قصّ نصف العدد (`v / 2`) بدل نصف الأرقام: 4825 يصبح 2412، وهذا ليس جزءًا من الأرقام.",
      "تبديل الابنين: ناتج القسمة هو الأرقام اليسرى، والباقي هو الأرقام اليمنى.",
      "أخذ `d / 2` أرقام إلى اليسار عندما يكون `d` فرديًّا: للعدد 307 يجب أن يكون الأيمن 7 والأيسر 30، وليس العكس.",
      "رسم الشجرة بعد قصّ واحد فقط: `What` تستدعي نفسها على الابنين، فيستمر القصّ حتى الأرقام المنفردة.",
    ],
    alternative: {
      why: "نحسب `p` بلا `NumDigits`: نضربه في 10 ما دام نصف الأرقام لم يكتمل. إذا بقي `p = 1`، ففي العدد رقم واحد. الشرط مكتوب بالقسمة كي لا يتجاوز الضرب مدى `int`.",
      code: `
        public static bool CutWithoutCount(BinNode<int> tr)
        {
            int v = tr.GetValue();
            int p = 1;
            while (p <= v / p / 10)
                p *= 10;
            if (p == 1)
                return false;
            tr.SetLeft(new BinNode<int>(v / p));
            tr.SetRight(new BinNode<int>(v % p));
            return true;
        }`,
      run: ["a", "b", "c", "e"].map((n, i) => treeOf(n, [4825, 307, 6, 12345][i]) + `\nConsole.WriteLine(CutWithoutCount(${n}));` + (i === 2 ? "" : `\nConsole.WriteLine(${n}.GetLeft().GetValue() + " " + ${n}.GetRight().GetValue());`)).join("\n"),
      out: "True\n48 25\nTrue\n30 7\nFalse\nTrue\n123 45",
    },
    similar: EXERCISE({
      level: "مستوى البجروت", title: "تقسيم شحنة على شاحنات",
      ask: "في الورقة `tr` عدد صناديق شحنة. الشاحنة تحمل `max` صندوقًا على الأكثر. إذا كانت الشحنة أكبر من `max` نقسمها إلى ابنين: في الأيسر نصف الصناديق (قسمة صحيحة)، وفي الأيمن الباقي. نقسم كل ابن بالطريقة نفسها عند الحاجة. اكتب عملية تبني الشجرة وتُعيد عدد الشاحنات، أي عدد الأوراق.",
      signature: "public static int Trucks(BinNode<int> tr, int max)",
      input: "ورقة `tr` قيمتها أكبر من 0، وعدد `max` أكبر من 0.", output: "عدد الأوراق في نهاية العملية.", keep: false, keepNote: "تضيف العملية عقدًا تحت `tr`.",
      before: [{ kind: "tree", label: "قبل: 13 صندوقًا، و `max = 4`", tree: 13 }],
      after: [{ kind: "tree", label: "بعد: 4 شاحنات", tree: [13, [6, 3, 3], [7, 3, 4]] }],
      hints: ["متى لا نقسم؟ وماذا تُعيد العملية في هذه الحالة؟", "أضف الابنين أولًا، ثم اطلب من كل ابن عدد شاحناته."],
      steps: ["نحفظ عدد الصناديق في `v`. إذا كان `v <= max` تكفي شاحنة واحدة، فنُعيد 1.", "نضيف ابنًا أيسر قيمته `v / 2`، وابنًا أيمن قيمته `v - v / 2`. هكذا لا يضيع صندوق عندما يكون العدد فرديًّا.", "نستدعي العملية للابنين ونُعيد مجموع النتيجتين."],
      code: `
        public static int Trucks(BinNode<int> tr, int max)
        {
            int v = tr.GetValue();
            if (v <= max)
                return 1;
            tr.SetLeft(new BinNode<int>(v / 2));
            tr.SetRight(new BinNode<int>(v - v / 2));
            return Trucks(tr.GetLeft(), max) + Trucks(tr.GetRight(), max);
        }`,
      prove: { run: treeOf("tr", 13) + "\nConsole.WriteLine(Trucks(tr, 4));\nConsole.WriteLine(tr.GetLeft().GetValue() + \" \" + tr.GetRight().GetValue());", out: "4\n6 7" },
      efficiency: "نسمّي عدد الأوراق `k`. في الشجرة `2k − 1` عقدة، وفي كل عقدة عمل ثابت: `O(k)`. أسوأ حالة هي `max = 1`، وعندها `k` يساوي عدد الصناديق.",
      tests: [
        { given: "تكفي شاحنة واحدة: 4 صناديق، `max = 4`", run: treeOf("tr", 4) + "\nConsole.WriteLine(Trucks(tr, 4));\nConsole.WriteLine(tr.HasLeft());", out: "1\nFalse" },
        { given: "صندوق واحد في كل شاحنة: 5 صناديق، `max = 1`", run: treeOf("tr", 5) + "\nConsole.WriteLine(Trucks(tr, 1));", out: "5" },
        { given: "10 صناديق، `max = 4`: القسمة وحدها تعطي 3", run: treeOf("tr", 10) + "\nConsole.WriteLine(Trucks(tr, 4));", out: "4" },
        { given: "صندوق واحد زيادة: 9 صناديق، `max = 8`", run: treeOf("tr", 9) + "\nConsole.WriteLine(Trucks(tr, 8));", out: "2" },
      ],
      mistakes: ["وضع `v / 2` في الابنين: لعدد فردي يضيع صندوق.", "حساب العدد بالقسمة بدل البناء: مع 10 صناديق و `max = 4` تعطي القسمة 3 شاحنات. لكن هنا 10 يصبح 5 و 5، وكل 5 يصبح 2 و 3، فنحصل على 4 شاحنات."],
    }),
  },
};
