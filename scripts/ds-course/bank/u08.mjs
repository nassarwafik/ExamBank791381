// DS3 — بنك تمارين الوحدة 8: أسئلة أصلية، كل سؤال يجمع مبنيين أو أكثر.
import { XP, EXERCISE, BANK, stackOf, chainOf, treeOf } from "../dsl.mjs";

const head = text => text + "\n{\n    // اكتب هنا\n}";
/** The same driver, ending without a line break (an edge case compares the output exactly). */
const flat = run => run.replace(/Console\.WriteLine\((.*)\);$/, "Console.Write($1);");
const SHOW = `
public static string Show(Node<int> chain)
{
    string s = "[";
    Node<int> pos = chain;
    while (pos != null)
    {
        s += pos.GetValue();
        if (pos.HasNext()) s += ",";
        pos = pos.GetNext();
    }
    return s + "]";
}`;
const SAME = `
public static bool SameContent(Stack<int> s, Node<int> chain)
{
    Stack<int> temp = new Stack<int>();
    Node<int> pos = chain;
    bool same = true;
    while (!s.IsEmpty())
    {
        int x = s.Pop();
        temp.Push(x);
        if (pos == null || pos.GetValue() != x)
            same = false;
        if (pos != null)
            pos = pos.GetNext();
    }
    if (pos != null)
        same = false;
    while (!temp.IsEmpty())
        s.Push(temp.Pop());
    return same;
}`;
const sameRun = (s, c) => stackOf("s", "int", s) + "\n" + chainOf("chain", "int", c) + "\nConsole.WriteLine(SameContent(s, chain));\nConsole.WriteLine(s);";
const same = (s, c, out, given) => ({ given, run: flat(sameRun(s, c)), out: (out ? "True" : "False") + "\n" + JSON.stringify(s), result: "`" + out + "`، والراصّة كما كانت" });
const SPLIT = `
public static void Split(Node<int> chain, Stack<int> s, Queue<int> q)
{
    Node<int> pos = chain;
    while (pos != null)
    {
        int x = pos.GetValue();
        if (x % 2 == 0)
            s.Push(x);
        else
            q.Insert(x);
        pos = pos.GetNext();
    }
}`;
const splitRun = v => chainOf("chain", "int", v) + "\nStack<int> s = new Stack<int>();\nQueue<int> q = new Queue<int>();\nSplit(chain, s, q);\nConsole.WriteLine(s);\nConsole.WriteLine(q);";
const split = (v, s, q, given) => ({ given, run: flat(splitRun(v)), out: JSON.stringify(s) + "\n" + JSON.stringify(q), result: (s.length ? "الراصّة `" + JSON.stringify(s) + "`" : "الراصّة فارغة") + (q.length ? "، والدور `" + JSON.stringify(q) + "`" : "، والدور فارغ") });
const ADD_LEAVES = `
public static void AddLeaves(BinNode<int> bt, Queue<int> q)
{
    if (bt == null)
        return;
    if (!bt.HasLeft() && !bt.HasRight())
        q.Insert(bt.GetValue());
    AddLeaves(bt.GetLeft(), q);
    AddLeaves(bt.GetRight(), q);
}`;
const LEAVES_SORTED = ADD_LEAVES + `
public static bool LeavesSorted(BinNode<int> bt)
{
    Queue<int> q = new Queue<int>();
    AddLeaves(bt, q);
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        if (!q.IsEmpty() && x > q.Head())
            return false;
    }
    return true;
}`;
const leaves = (t, out, given) => ({ given, run: treeOf("bt", t) + "\nConsole.Write(LeavesSorted(bt));", out: out ? "True" : "False", result: "`" + out + "`" });
const LEVEL_MAX = `
public static Node<int> MaxOfLevels(BinNode<int> bt)
{
    if (bt == null)
        return null;
    Queue<BinNode<int>> q = new Queue<BinNode<int>>();
    q.Insert(bt);
    int count = 1;
    Node<int> start = new Node<int>(0);
    Node<int> last = start;
    while (count > 0)
    {
        int next = 0;
        int max = q.Head().GetValue();
        for (int i = 0; i < count; i++)
        {
            BinNode<int> cell = q.Remove();
            if (cell.GetValue() > max)
                max = cell.GetValue();
            if (cell.HasLeft())
            {
                q.Insert(cell.GetLeft());
                next++;
            }
            if (cell.HasRight())
            {
                q.Insert(cell.GetRight());
                next++;
            }
        }
        last.SetNext(new Node<int>(max));
        last = last.GetNext();
        count = next;
    }
    return start.GetNext();
}`;
const levRun = t => treeOf("bt", t) + "\nNode<int> res = MaxOfLevels(bt);\nConsole.WriteLine(Show(res));";
const lev = (t, out, given) => ({ given, run: flat(levRun(t)), out: JSON.stringify(out), ...(out.length ? {} : { result: "`null`" }) });
const SUM_STACK = `
public static int SumStack(Stack<int> s)
{
    Stack<int> temp = new Stack<int>();
    int sum = 0;
    while (!s.IsEmpty())
    {
        int x = s.Pop();
        sum += x;
        temp.Push(x);
    }
    while (!temp.IsEmpty())
        s.Push(temp.Pop());
    return sum;
}`;
const HEAVIEST = SUM_STACK + `
public static Stack<int> Heaviest(Node<Stack<int>> chain)
{
    if (chain == null)
        return null;
    Stack<int> best = chain.GetValue();
    int max = SumStack(best);
    Node<Stack<int>> pos = chain.GetNext();
    while (pos != null)
    {
        int sum = SumStack(pos.GetValue());
        if (sum > max)
        {
            max = sum;
            best = pos.GetValue();
        }
        pos = pos.GetNext();
    }
    return best;
}`;
const shelves = stacks => stacks.map((s, i) => stackOf("s" + (i + 1), "int", s)).join("\n") + "\nNode<Stack<int>> chain = " + stacks.reduceRight((next, _s, i) => "new Node<Stack<int>>(s" + (i + 1) + (next ? ", " + next : "") + ")", "") + ";";
const heavyRun = stacks => shelves(stacks) + "\nStack<int> h = Heaviest(chain);\nConsole.WriteLine(h);";
const PATH = `
public static bool PathTo(BinNode<int> bt, int x, Stack<int> s)
{
    if (bt == null)
        return false;
    if (bt.GetValue() == x || PathTo(bt.GetLeft(), x, s) || PathTo(bt.GetRight(), x, s))
    {
        s.Push(bt.GetValue());
        return true;
    }
    return false;
}`;
const T_PATH = [8, [3, 1, 6], [5, null, 7]];
const pathRun = (t, x) => treeOf("bt", t) + "\nStack<int> s = new Stack<int>();\nConsole.WriteLine(PathTo(bt, " + x + ", s));\nConsole.WriteLine(s);";
const path = (t, x, out, st, given) => ({ given, run: flat(pathRun(t, x)), out: (out ? "True" : "False") + "\n" + JSON.stringify(st), result: "`" + out + "`" + (st.length ? "، والراصّة `" + JSON.stringify(st) + "`" : "، والراصّة فارغة") });

export default [
  { lesson: { num: 95, title: "بنك التمارين", pages: [
    {
      num: 91, title: "بنك التمارين: متوسط",
      objective: "أن تكتب عملية تعمل على سلسلة مع راصّة أو دور، وأن تقول ماذا بقي في كل مبنى.",
      keywords: ["بنك التمارين", "راصّة وسلسلة", "سلسلة ودور"],
      blocks: BANK(
        EXERCISE({
          level: "متوسط", title: "من سلسلة إلى راصّة ودور", ask: "اكتب العملية `Split` التي تتلقّى سلسلة أعداد صحيحة، وراصّة فارغة `s`، ودورًا فارغًا `q`. العملية تُدخل كل عدد زوجي إلى الراصّة، وكل عدد فردي إلى الدور، بترتيب السلسلة.",
          signature: head("public static void Split(Node<int> chain, Stack<int> s, Queue<int> q)"),
          input: "سلسلة، وقد تكون فارغة، وراصّة فارغة ودور فارغ. مثال: `[1,2,3,4]`", output: "لا تعيد شيئًا. في المثال تصير الراصّة `[4,2]` والدور `[1,3]`، والرأس مكتوب أولًا",
          keep: true, keepNote: "السلسلة لا تتغيّر. الراصّة والدور يُملآن.",
          before: [{ kind: "chain", items: [1, 2, 3, 4], pointers: [["chain", 0]], label: "السلسلة" }], after: [{ kind: "stack", items: [4, 2], label: "الراصّة: آخر زوجي في الرأس" }, { kind: "queue", items: [1, 3], label: "الدور: أول فردي في الرأس" }],
          hints: ["كم مرة يجب أن نمرّ على السلسلة؟", "العملية `void`. كيف يرى من استدعاها القيم التي دخلت إلى `s` و `q`؟", "في كل خلية قرار واحد: إلى أي مبنى تدخل القيمة؟"],
          steps: ["نمشّط السلسلة بمؤشّر مساعد `pos`.", "قيمة زوجية تدخل إلى الراصّة، وقيمة فردية تدخل إلى الدور.", "الأعداد الزوجية تظهر في الراصّة بترتيب مقلوب، والفردية تبقى في الدور بترتيب السلسلة.", "لا ننشئ راصّة أو دورًا جديدًا: العملية تملأ المبنيين اللذين تلقّتهما."],
          code: SPLIT, trace: { run: splitRun([1, 2, 3, 4]), given: "السلسلة `[1,2,3,4]`، وراصّة `s` ودور `q` فارغان. الاستدعاء `Split(chain, s, q)`." },
          efficiency: "`O(n)`، حيث `n` طول السلسلة: تمشيط واحد، و `Push` و `Insert` نجاعتهما `O(1)`.",
          tests: [split([], [], [], "سلسلة فارغة"), split([6], [6], [], "خلية واحدة: `[6]`"), split([7, 7, 5], [], [7, 7, 5], "كلها فردية: `[7,7,5]`"), split([-2, -3, 0], [0, -2], [-3], "سالب وصفر: `[-2,-3,0]`")],
          mistakes: ["نكتب `s = new Stack<int>();` داخل العملية. عندها تُملأ راصّة أخرى، والراصّة عند من استدعى العملية تبقى فارغة.", "نفحص الفردي بالشرط `x % 2 == 1`، فلا يدخل `-3` إلى الدور."],
        }),
        EXERCISE({
          level: "متوسط", title: "هل في الراصّة والسلسلة القيم نفسها؟", ask: "اكتب العملية `SameContent` التي تعيد `true` إذا كانت قيم الراصّة من الرأس إلى القاع هي قيم السلسلة من أولها إلى آخرها، بالترتيب نفسه.",
          signature: head("public static bool SameContent(Stack<int> s, Node<int> chain)"),
          input: "راصّة وسلسلة، وقد تكون كل منهما فارغة. مثال: `[4,7,2]` و `[4,7,2]`", output: "`true` أو `false`. في المثال: `true`",
          keep: true, keepNote: "الراصّة أيضًا، حتى إذا كان الجواب `false`.",
          before: [{ kind: "stack", items: [4, 7, 2], label: "الراصّة `s`" }, { kind: "chain", items: [4, 7, 2], pointers: [["chain", 0]], label: "السلسلة" }], figure: "المثال",
          hints: ["أي من المبنيين يتغيّر حين نقرأ منه؟", "ماذا يحدث للراصّة إذا كتبت `return false;` داخل الحلقة؟", "متغيّر `bool` يحفظ الجواب حتى تنتهي من إرجاع القيم."],
          steps: ["نُخرج القيم من الراصّة إلى راصّة مساعدة، ونتقدّم في السلسلة معها.", "عند أي اختلاف نحفظ `false` في متغيّر، ولا نخرج من العملية.", "إذا انتهت السلسلة قبل الراصّة، أو بقيت فيها خلايا بعدها، فالجواب `false`.", "نعيد القيم إلى الراصّة، ثم نعيد الجواب."],
          code: SAME, trace: { run: sameRun([4, 7], [4, 9]), given: "الراصّة `s = [4,7]` والسلسلة `[4,9]`. بعد الجواب تُطبع الراصّة." },
          efficiency: "`O(n)`، حيث `n` عدد قيم الراصّة: كل قيمة تخرج مرة وتعود مرة، وفي السلسلة لا نتقدّم أكثر من `n` خطوات.",
          tests: [same([], [], true, "كلتاهما فارغة"), same([5], [], false, "الراصّة `[5]` والسلسلة فارغة"), same([1, 2], [1, 2, 3], false, "السلسلة أطول: `[1,2]` و `[1,2,3]`"), same([2, 1], [1, 2], false, "القيم نفسها بترتيب آخر: `[2,1]` و `[1,2]`")],
          mistakes: ["نكتب `return false;` عند أول اختلاف، فتبقى الراصّة ناقصة.", "نقرأ `pos.GetValue()` بلا فحص `null` حين تكون السلسلة أقصر."],
        }),
      ),
    },
    {
      num: 92, title: "بنك التمارين: متقدّم",
      objective: "أن تستعمل دورًا لتفحص شجرة أو لتبني منها سلسلة.",
      keywords: ["بنك التمارين", "شجرة ودور", "أوراق", "مستويات"],
      blocks: BANK(
        EXERCISE({
          level: "متقدّم", title: "هل الأوراق مرتّبة من اليسار إلى اليمين؟", ask: "اكتب العملية `LeavesSorted` التي تعيد `true` إذا كانت قيم أوراق الشجرة، من اليسار إلى اليمين، مرتّبة تصاعديًا (يجوز أن تتساوى قيمتان). استعن بعملية مساعدة تجمع الأوراق في دور.",
          signature: "public static void AddLeaves(BinNode<int> bt, Queue<int> q)\n{\n    // عملية مساعدة\n}\npublic static bool LeavesSorted(BinNode<int> bt)\n{\n    // اكتب هنا\n}",
          input: "شجرة ثنائية من أعداد صحيحة، وقد تكون فارغة", output: "`true` أو `false`. في المثال: `true`، فالأوراق هي 1 ثم 6 ثم 7. الشجرة الفارغة: `true`",
          keep: true, keepNote: "الدور المساعد نبنيه نحن، فلا بأس أن يفرغ.",
          before: [{ kind: "tree", tree: T_PATH, pointers: [["bt", ""]], hi: ["LL", "LR", "RR"], label: "الأوراق: 1 و6 و7" }], figure: "المثال",
          hints: ["متى تكون الخلية ورقة؟", "أي ابن تزور أولًا لتدخل الأوراق من اليسار إلى اليمين؟", "بعد أن تُخرج قيمة، بأي عملية ترى القيمة التالية دون إخراجها؟"],
          steps: ["`AddLeaves`: الشجرة الفارغة لا تضيف شيئًا. الورقة تُدخل قيمتها. ثم نزور اليسار قبل اليمين.", "نُخرج من الدور قيمة، ونقارنها بالرأس الجديد إذا لم يفرغ الدور.", "إذا كانت أكبر منه نعيد `false`. وإذا فرغ الدور نعيد `true`."],
          code: LEAVES_SORTED, trace: { quiet: ["AddLeaves"], run: treeOf("bt", T_PATH) + "\nConsole.WriteLine(LeavesSorted(bt));", given: "الشجرة التي في الرسم. العملية `AddLeaves` تُنفَّذ بلا خطوات خاصة بها." },
          efficiency: "`O(n)`، حيث `n` عدد خلايا الشجرة: `AddLeaves` تزور كل خلية مرة، والفحص يمرّ على الأوراق فقط.",
          tests: [leaves(null, true, "شجرة فارغة"), leaves(5, true, "خلية واحدة"), leaves([1, 9, 4], false, "جذر وابناه: 9 ثم 4"), leaves([1, 4, 4], true, "ورقتان متساويتان: 4 و4")],
          mistakes: ["نقارن بـ `q.Head()` بلا فحص أنّ الدور لم يفرغ.", "نحسب الخلية التي لها ابن واحد ورقة."],
        }),
        EXERCISE({
          level: "متقدّم", title: "أكبر قيمة في كل مستوى", ask: "اكتب العملية `MaxOfLevels` التي تعيد سلسلة: قيمة الخلية الأولى هي أكبر قيمة في المستوى 0، وقيمة الثانية أكبر قيمة في المستوى 1، وهكذا.",
          signature: head("public static Node<int> MaxOfLevels(BinNode<int> bt)"),
          input: "شجرة ثنائية من أعداد صحيحة، وقد تكون فارغة", output: "رأس سلسلة. في المثال: `[8,5,7]`. للشجرة الفارغة: `null`",
          keep: true, keepNote: "نقرأ الشجرة فقط.",
          before: [{ kind: "tree", tree: T_PATH, pointers: [["bt", ""]], label: "الشجرة" }], after: [{ kind: "chain", items: [8, 5, 7], label: "النتيجة: خلية لكل مستوى" }], figure: "المثال",
          hints: ["أي مبنى نستعمله للتمشيط بحسب المستوى؟", "حين تبدأ مستوى جديدًا، ما الذي يوجد في الدور بالضبط؟", "احفظ عدد خلايا المستوى الحالي، وعدّ أثناء ذلك الأبناء الذين تُدخلهم."],
          steps: ["في بداية كل دورة خارجية يحوي الدور خلايا مستوى واحد بالضبط، وعددها `count`.", "نُخرج `count` خلايا، نحدّث أكبر قيمة، ونُدخل الأبناء الموجودين ونعدّهم في `next`.", "نضيف أكبر قيمة إلى نهاية السلسلة، بمساعدة المؤشّر `last`.", "عدد خلايا المستوى التالي هو `next`. إذا كان 0 انتهت الشجرة."],
          code: LEVEL_MAX, trace: { lib: SHOW, quiet: ["Show"], run: levRun([8, 3, [5, null, 7]]), given: "شجرة جذرها 8، وابناه 3 و5، وللخلية 5 ابن أيمن 7." },
          efficiency: "`O(n)`: حلقة داخل حلقة، لكن كل خلية تدخل الدور مرة وتخرج مرة. مجموع دورات الحلقة الداخلية كلها `n`.",
          lib: SHOW,
          tests: [lev(null, [], "شجرة فارغة"), lev(4, [4], "خلية واحدة: 4"), lev([-5, -9, -2], [-5, -2], "قيم سالبة: الجذر `-5` وابناه `-9` و `-2`"), lev([1, [2, 3, null], null], [1, 2, 3], "خلية واحدة في كل مستوى")],
          mistakes: ["نبدأ `max` بصفر، فتفشل العملية مع مستوى كل قيمه سالبة.", "نكتب `while (!q.IsEmpty())` في الحلقة الداخلية، فتختلط المستويات.", "نقول إنّ النجاعة `O(n²)` فقط لأن في الكود حلقتين متداخلتين."],
        }),
      ),
    },
    {
      num: 93, title: "بنك التمارين: مستوى البجروت",
      objective: "أن تحلّ سؤالين من عدة بنود، يجمعان مبنيين أو أكثر.",
      keywords: ["بنك التمارين", "مستوى البجروت", "سلسلة راصّات", "مسار في شجرة"],
      blocks: [
        XP("هذان سؤالان **أصليّان** كُتبا لهذه الدورة بأسلوب الامتحان. ليسا من امتحان رسمي. حاول أن تحلّ كل بند قبل أن تنتقل إلى الذي بعده."),
        ...BANK(
          EXERCISE({
            level: "مستوى البجروت", title: "رفوف الصناديق", ask: "في مخزن رفوف مرتّبة في سلسلة. على كل رفّ صناديق موضوعة واحدًا فوق الآخر، محفوظة في راصّة من أوزانها. (أ) اكتب العملية `SumStack` التي تعيد مجموع الأوزان في راصّة وتحافظ عليها. (ب) اكتب العملية `Heaviest` التي تتلقّى سلسلة الرفوف وتعيد راصّة الرفّ الذي مجموع أوزانه هو الأكبر. إذا تساوى رفّان تعيد الأول. (ج) حدّد درجة نجاعة `Heaviest`، واشرح ما هو `n` عندك.",
            signature: "public static int SumStack(Stack<int> s)\n{\n    // (أ)\n}\npublic static Stack<int> Heaviest(Node<Stack<int>> chain)\n{\n    // (ب)\n}",
            input: "`chain`: سلسلة، قيمة كل خلية راصّة من أعداد موجبة. مثال: ثلاثة رفوف `[3,4]` و `[9]` و `[2,2,2]`", output: "راصّة. في المثال: `[9]`. لسلسلة فارغة: `null`",
            keep: true, keepNote: "السلسلة وكل الراصّات فيها.",
            before: [{ kind: "stack", items: [3, 4], label: "الرفّ الأول: المجموع 7" }, { kind: "stack", items: [9], label: "الرفّ الثاني: المجموع 9" }, { kind: "stack", items: [2, 2, 2], label: "الرفّ الثالث: المجموع 6" }], figure: "المثال: ثلاثة رفوف",
            hints: ["ما نمط `pos.GetValue()` في هذه السلسلة؟", "العملية (ب) تشبه إيجاد أكبر قيمة في سلسلة. ما الذي نقارنه هنا؟", "احفظ شيئين معًا: أكبر مجموع، والراصّة التي أعطته."],
            steps: ["(أ) نُخرج القيم إلى راصّة مساعدة ونجمعها، ثم نعيدها.", "(ب) نبدأ من الرفّ الأول: هو الأفضل حتى الآن. ثم نمشّط بقية السلسلة.", "لكل رفّ نحسب المجموع مرة واحدة ونحفظه في متغيّر. إذا كان **أكبر** من الأفضل نحدّث المجموع والراصّة.", "المقارنة `>` لا `>=`، كي يبقى الأول عند التساوي.", "(ج) كل صندوق يخرج مرة ويعود مرة. إذا كان `n` عدد الصناديق كلها و `r` عدد الرفوف، فالنجاعة `O(n + r)`."],
            code: HEAVIEST, trace: { quiet: ["SumStack"], run: heavyRun([[3, 4], [9], [2, 2, 2]]), given: "سلسلة فيها ثلاث راصّات: `[3,4]` و `[9]` و `[2,2,2]`. العملية `SumStack` تُنفَّذ بلا خطوات خاصة بها." },
            efficiency: "`O(n + r)`، حيث `n` عدد الصناديق كلها و `r` عدد الرفوف. إذا لم يكن أي رفّ فارغًا، فعدد الرفوف لا يزيد على عدد الصناديق، وتصير الدرجة `O(n)`.",
            tests: [
              { given: "سلسلة فارغة", run: "Console.Write(Heaviest(null) == null);", out: "True", result: "`null`" },
              { given: "رفّ واحد فارغ", run: flat(heavyRun([[]])), out: "[]", result: "راصّة فارغة" },
              { given: "تساوٍ: `[5,1]` و `[6]`", run: flat(heavyRun([[5, 1], [6]])), out: "[5,1]", result: "الأول: `[5,1]`" },
              { given: "الرفوف بعد العملية: `[1,2]` و `[8]`", run: shelves([[1, 2], [8]]) + "\nHeaviest(chain);\nConsole.Write(s1);\nConsole.Write(s2);", out: "[1,2][8]", result: "`[1,2]` و `[8]`: لم تتغيّر" },
            ],
            mistakes: ["لا نعيد القيم في `SumStack`، فتعيد `Heaviest` راصّة فارغة.", "نستدعي `SumStack` مرتين لكل رفّ: مرة للمقارنة ومرة للتحديث. الجواب صحيح، لكن العمل يتضاعف.", "نعيد أكبر مجموع (`int`) بدل الراصّة."],
          }),
          EXERCISE({
            level: "مستوى البجروت", title: "المسار من الجذر إلى خلية", ask: "في شجرة ثنائية كل القيم مختلفة. (أ) اكتب العملية `PathTo` التي تتلقّى شجرة وعددًا `x` وراصّة **فارغة**. إذا كان `x` في الشجرة، تملأ الراصّة بقيم المسار من الجذر إلى خليته، بحيث يكون الجذر في الرأس، وتعيد `true`. وإلا تعيد `false` وتبقى الراصّة فارغة. (ب) ما درجة نجاعة العملية؟ (ج) كيف تعرف من الراصّة في أي مستوى توجد خلية `x`؟",
            signature: head("public static bool PathTo(BinNode<int> bt, int x, Stack<int> s)"),
            input: "شجرة، وعدد `x`، وراصّة فارغة. مثال: الشجرة التي في الرسم والعدد 6", output: "`true` أو `false`، والراصّة. في المثال: `true` والراصّة `[8,3,6]`",
            keep: true, keepNote: "الشجرة لا تتغيّر. الراصّة تُملأ.",
            before: [{ kind: "tree", tree: T_PATH, pointers: [["bt", ""]], hi: ["", "L", "LR"], label: "المسار من الجذر إلى 6" }], after: [{ kind: "stack", items: [8, 3, 6], label: "الراصّة: الجذر في الرأس" }], figure: "المثال",
            hints: ["من يجب أن يدخل الراصّة أولًا كي يكون الجذر في الرأس؟", "متى تكون الخلية على المسار؟ إذا كانت هي المطلوبة، أو إذا كانت المطلوبة تحتها.", "أدخل القيمة في طريق **العودة** من التراجعية، بعد أن تعرف الجواب من الابنين."],
            steps: ["الشجرة الفارغة لا تحوي `x`: نعيد `false`.", "الخلية على المسار إذا كانت قيمتها `x`، أو إذا وُجد المسار في اليسار أو في اليمين.", "إذا كانت على المسار نُدخل قيمتها ونعيد `true`. الخلية المطلوبة تدخل أولًا، والجذر أخيرًا، فيكون في الرأس.", "(ب) في أسوأ حالة نزور كل الخلايا: `O(n)`.", "(ج) المستوى هو عدد القيم في الراصّة ناقص 1، لأن الجذر في المستوى 0."],
            code: PATH, trace: { run: pathRun([8, 3, [5, null, 7]], 7), given: "شجرة جذرها 8، وابناه 3 و5، وللخلية 5 ابن أيمن 7. نبحث عن 7، والراصّة `s` فارغة." },
            efficiency: "`O(n)` في أسوأ حالة: `x` غير موجود، أو هو آخر خلية نزورها. الشجرة ليست شجرة بحث، فلا نعرف أي جهة نترك.",
            tests: [path(null, 4, false, [], "شجرة فارغة، `x = 4`"), path(4, 4, true, [4], "خلية واحدة 4، `x = 4`"), path(T_PATH, 8, true, [8], "`x` هو الجذر: الشجرة التي في الرسم، `x = 8`"), path(T_PATH, 9, false, [], "غير موجود: الشجرة التي في الرسم، `x = 9`")],
            mistakes: ["نُدخل القيمة في طريق **النزول**. عندها تبقى في الراصّة قيم من فروع لا توصل إلى `x`، ويكون الجذر في القاع.", "نستدعي العملية على الابنين ولا نفحص ما أعادته."],
          }),
        ),
      ],
    },
  ] } },
];
