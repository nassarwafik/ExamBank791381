// DS3 — بنك تمارين الوحدة 3 (سلاسل الخلايا المترابطة): أسئلة أصلية بأربعة مستويات، لكل سؤال تلميحات وحل وحالات خاصة.
import { XP, XH, XCS, SHORT, SOLUTION, EXERCISE, BANK, proved, chainOf } from "../dsl.mjs";

const chain = (name, values) => chainOf(name, "int", values);
const head = text => text + "\n{\n    // اكتب هنا\n}";
/** One chain of a drawing, its first cell marked with the head's name. */
const drawn = (items, label, name = "Head", hi) => ({ kind: "chain", items, pointers: [[name, 0]], ...(hi ? { hi } : {}), label });
const SHOW = `
public static string Show(Node<int> Head)
{
    string s = "[";
    Node<int> Pos = Head;
    while (Pos != null)
    {
        s += Pos.GetValue();
        if (Pos.HasNext()) s += ",";
        Pos = Pos.GetNext();
    }
    return s + "]";
}`;
/** Edge cases of an operation that returns a number / a bool / the head, or changes the chain it receives. */
const value = (op, values, out, given = "`" + JSON.stringify(values) + "`") => ({ given, run: chain("Head", values) + "\nConsole.Write(" + op + "(Head));", out });
const bool = (op, values, out) => ({ ...value(op, values, out ? "True" : "False"), given: values.length ? "`" + JSON.stringify(values) + "`" : "سلسلة فارغة", result: "`" + out + "`" });
const changed = (op, values, out, given) => ({ given: given ?? (values.length ? "`" + JSON.stringify(values) + "`" : "سلسلة فارغة"), run: chain("Head", values) + "\n" + op + "(Head);\nConsole.Write(Show(Head));", out: JSON.stringify(out), ...(out.length ? {} : { result: "سلسلة فارغة" }), lib: SHOW });

const AVERAGE = `
public static double Average(Node<int> Head)
{
    double Sum = 0;
    int Count = 0;
    Node<int> Pos = Head;
    while (Pos != null)
    {
        Sum += Pos.GetValue();
        Count++;
        Pos = Pos.GetNext();
    }
    return Sum / Count;
}`;
const GAP = `
public static int Gap(Node<int> Head)
{
    int Max = Head.GetValue();
    int Min = Head.GetValue();
    Node<int> Pos = Head.GetNext();
    while (Pos != null)
    {
        int x = Pos.GetValue();
        if (x > Max)
            Max = x;
        if (x < Min)
            Min = x;
        Pos = Pos.GetNext();
    }
    return Max - Min;
}`;
const ALL_EVEN = `
public static bool AllEven(Node<int> Head)
{
    Node<int> Pos = Head;
    while (Pos != null)
    {
        if (Pos.GetValue() % 2 != 0)
            return false;
        Pos = Pos.GetNext();
    }
    return true;
}`;
const ALL_EVEN_REC = `
public static bool AllEven(Node<int> Head)
{
    if (Head == null)
        return true;
    if (Head.GetValue() % 2 != 0)
        return false;
    return AllEven(Head.GetNext());
}`;
const LAST_OF = `
public static Node<int> GetLastOf(Node<int> Head, int Num)
{
    Node<int> Found = null;
    Node<int> Pos = Head;
    while (Pos != null)
    {
        if (Pos.GetValue() == Num)
            Found = Pos;
        Pos = Pos.GetNext();
    }
    return Found;
}`;
// how many cells follow the cell that was found: it tells the last occurrence from an earlier one
const AFTER = `
public static string After(Node<int> Pos)
{
    if (Pos == null)
        return "null";
    int Count = 0;
    while (Pos.HasNext())
    {
        Count++;
        Pos = Pos.GetNext();
    }
    return "" + Count;
}`;
const lastOf = (values, n, out, given, result) => ({ given, run: chain("Head", values) + "\nConsole.Write(After(GetLastOf(Head, " + n + ")));", lib: AFTER, out, result });
const ALTERNATES = `
public static bool IsAlternating(Node<int> Head)
{
    Node<int> Pos = Head;
    while (Pos != null && Pos.HasNext())
    {
        bool Even1 = Pos.GetValue() % 2 == 0;
        bool Even2 = Pos.GetNext().GetValue() % 2 == 0;
        if (Even1 == Even2)
            return false;
        Pos = Pos.GetNext();
    }
    return true;
}`;
const ECHO = `
public static void Echo(Node<int> Pos)
{
    if (Pos == null)
        return;
    Console.Write(Pos.GetValue() + " ");
    Echo(Pos.GetNext());
    if (Pos.GetValue() % 2 == 0)
        Console.Write(Pos.GetValue() + " ");
}`;
const COUNT_GREATER = `
public static int CountGreater(Node<int> Head, int Num)
{
    if (Head == null)
        return 0;
    int Rest = CountGreater(Head.GetNext(), Num);
    if (Head.GetValue() > Num)
        return 1 + Rest;
    return Rest;
}`;
const greater = (values, n, out, given) => ({ given, run: chain("Head", values) + "\nConsole.Write(CountGreater(Head, " + n + "));", out });
const ADD_OPPOSITE = `
public static void AddOpposite(Node<int> Head)
{
    Node<int> Pos = Head;
    while (Pos != null)
    {
        if (Pos.GetValue() < 0)
        {
            Node<int> NewNode = new Node<int>(-Pos.GetValue(), Pos.GetNext());
            Pos.SetNext(NewNode);
            Pos = NewNode;
        }
        Pos = Pos.GetNext();
    }
}`;
const REMOVE_REPEATS = `
public static void RemoveRepeats(Node<int> Head)
{
    Node<int> Pos = Head;
    while (Pos != null && Pos.HasNext())
    {
        if (Pos.GetValue() == Pos.GetNext().GetValue())
            Pos.SetNext(Pos.GetNext().GetNext());
        else
            Pos = Pos.GetNext();
    }
}`;
const EVENS_FIRST = `
public static Node<int> EvensFirst(Node<int> Head)
{
    Node<int> Start = new Node<int>(0);
    Node<int> Last = Start;
    Node<int> Pos = Head;
    while (Pos != null)
    {
        if (Pos.GetValue() % 2 == 0)
        {
            Last.SetNext(new Node<int>(Pos.GetValue()));
            Last = Last.GetNext();
        }
        Pos = Pos.GetNext();
    }
    Pos = Head;
    while (Pos != null)
    {
        if (Pos.GetValue() % 2 != 0)
        {
            Last.SetNext(new Node<int>(Pos.GetValue()));
            Last = Last.GetNext();
        }
        Pos = Pos.GetNext();
    }
    return Start.GetNext();
}`;
const evens = (values, out) => ({ given: values.length ? "`" + JSON.stringify(values) + "`" : "سلسلة فارغة", run: chain("Head", values) + "\nNode<int> R = EvensFirst(Head);\nConsole.Write(Show(R));", out: JSON.stringify(out), ...(out.length ? {} : { result: "`null`" }) });
const REVERSE_FIRST = `
public static Node<int> ReverseFirst(Node<int> Head, int k)
{
    if (Head == null || k <= 0)
        return Head;
    Node<int> Done = null;
    Node<int> Pos = Head;
    int i = 0;
    while (Pos != null && i < k)
    {
        Node<int> Next = Pos.GetNext();
        Pos.SetNext(Done);
        Done = Pos;
        Pos = Next;
        i++;
    }
    Head.SetNext(Pos);
    return Done;
}`;
const reversed = (values, k, out, given) => ({ given, run: chain("Head", values) + "\nHead = ReverseFirst(Head, " + k + ");\nConsole.Write(Show(Head));", out: JSON.stringify(out), ...(out.length ? {} : { result: "`null`" }) });
const LONGEST_RUN = `
public static int LongestRun(Node<int> Head)
{
    if (Head == null)
        return 0;
    int Count = 1, Max = 1;
    Node<int> Pos = Head;
    while (Pos.HasNext())
    {
        if (Pos.GetNext().GetValue() == Pos.GetValue())
            Count++;
        else
            Count = 1;
        if (Count > Max)
            Max = Count;
        Pos = Pos.GetNext();
    }
    return Max;
}`;
const GET_SUM = `
public static int GetSum(Node<int> Pos)
{
    int Sum = 0;
    while (Pos != null)
    {
        Sum += Pos.GetValue();
        Pos = Pos.GetNext();
    }
    return Sum;
}`;
const GET_BALANCE = GET_SUM + `
public static Node<int> GetBalance(Node<int> Head)
{
    int Total = GetSum(Head);
    int Before = 0;
    Node<int> Pos = Head;
    while (Pos != null)
    {
        int After = Total - Before - Pos.GetValue();
        if (Before == After)
            return Pos;
        Before += Pos.GetValue();
        Pos = Pos.GetNext();
    }
    return null;
}`;
const GET_BALANCE_SLOW = GET_SUM + `
public static Node<int> GetBalance(Node<int> Head)
{
    int Before = 0;
    Node<int> Pos = Head;
    while (Pos != null)
    {
        if (Before == GetSum(Pos.GetNext()))
            return Pos;
        Before += Pos.GetValue();
        Pos = Pos.GetNext();
    }
    return null;
}`;
const balanceRun = values => chain("Head", values) + "\nNode<int> P = GetBalance(Head);\nif (P == null)\n    Console.Write(\"null\");\nelse\n    Console.Write(P.GetValue());";
const balance = (values, out, given, result) => ({ given, run: balanceRun(values), out, ...(result ? { result } : {}) });

export default [
  { lesson: { num: 95, title: "بنك التمارين", pages: [
    {
      num: 91, title: "بنك التمارين: مبتدئ",
      objective: "أن تكتب عمليات بتمشيط واحد: معدّل، أكبر وأصغر قيمة، فحص شرط على كل القيم.",
      keywords: ["بنك التمارين", "معدّل", "أصغر قيمة", "فحص"],
      blocks: [
        XP("حاول أن تكتب الحل قبل أن تفتحه. إذا توقّفت، اطلب تلميحًا واحدًا في كل مرة."),
        ...BANK(
          EXERCISE({
            level: "مبتدئ", title: "معدّل القيم", ask: "اكتب العملية `Average` التي تتلقّى سلسلة أعداد صحيحة **غير فارغة** وتعيد معدّل قيمها.",
            signature: head("public static double Average(Node<int> Head)"),
            input: "`Head`: رأس سلسلة غير فارغة. مثال: `[4,7,2,5]`", output: "المعدّل، عدد من نوع `double`. في المثال: `4.5`",
            keep: true, keepNote: "نقرأ القيم فقط.",
            hints: ["أي عددين تحتاج لتحسب المعدّل؟", "هل تحتاج إلى تمشيطين، أم يكفي تمشيط واحد فيه متغيّران؟", "انتبه إلى نمط متغيّر المجموع: قسمة عدد صحيح على عدد صحيح تُسقط الكسر."],
            steps: ["نمشّط مرة واحدة. في كل خلية نزيد المجموع بقيمتها والعدّاد بواحد.", "متغيّر المجموع من نمط `double`، فتكون القسمة قسمة عادية ولا يضيع الكسر.", "السلسلة غير فارغة، فالعدّاد أكبر من 0 عند القسمة."],
            code: AVERAGE, trace: { run: chain("Head", [4, 7, 2, 5]) + "\nConsole.WriteLine(Average(Head));", given: "السلسلة `Head = [4,7,2,5]`، والاستدعاء `Average(Head)`." },
            efficiency: "`O(n)`: تمشيط واحد، وفي كل خلية عدد ثابت من الأوامر.",
            tests: [value("Average", [7], "7"), value("Average", [3, 4], "3.5"), value("Average", [-2, 2], "0"), value("Average", [5, 5, 5], "5")],
            mistakes: ["نكتب `int Sum` ثم `return Sum / Count;`، فنحصل للسلسلة `[3,4]` على 3 بدل 3.5.", "نقسم داخل الحلقة بدل أن نقسم مرة واحدة بعدها."],
          }),
          EXERCISE({
            level: "مبتدئ", title: "الفرق بين أكبر قيمة وأصغر قيمة", ask: "اكتب العملية `Gap` التي تتلقّى سلسلة **غير فارغة** وتعيد الفرق بين أكبر قيمة وأصغر قيمة فيها. اكتبها بتمشيط واحد.",
            signature: head("public static int Gap(Node<int> Head)"),
            input: "`Head`: رأس سلسلة غير فارغة. مثال: `[6,-1,9,3]`", output: "أكبر قيمة ناقص أصغر قيمة. في المثال: `9 - (-1) = 10`",
            keep: true, keepNote: "نقرأ القيم فقط.",
            hints: ["ما أول قيمة تعرفها وتصلح أن تكون الأكبر والأصغر معًا؟", "في كل خلية اسأل سؤالين: هل هذه أكبر من الأكبر؟ هل هي أصغر من الأصغر؟"],
            steps: ["نبدأ `Max` و `Min` بقيمة الخلية الأولى.", "نمشّط من الخلية الثانية، ونقارن كل قيمة بالمتغيّرين.", "نعيد الفرق بعد انتهاء الحلقة."],
            code: GAP, trace: { run: chain("Head", [6, -1, 9, 3]) + "\nConsole.WriteLine(Gap(Head));", given: "السلسلة `Head = [6,-1,9,3]`، والاستدعاء `Gap(Head)`." },
            efficiency: "`O(n)`: تمشيط واحد. تمشيطان، واحد للأكبر وواحد للأصغر، هما أيضًا `O(n)`، لكن بعدد أوامر أكبر.",
            tests: [value("Gap", [6], "0", "`[6]`: الأكبر هو الأصغر"), value("Gap", [-3, -8], "5"), value("Gap", [4, 4, 4], "0")],
            mistakes: ["نبدأ `Min` بصفر، فلا يتغيّر أبدًا إذا كانت كل القيم موجبة.", "نبدأ `Max` بصفر، فيبقى صفرًا إذا كانت كل القيم سالبة."],
          }),
          EXERCISE({
            level: "مبتدئ", title: "هل كل القيم زوجية؟", ask: "اكتب العملية `AllEven` التي تعيد `true` إذا كانت كل قيم السلسلة زوجية، وإلا تعيد `false`. للسلسلة الفارغة تعيد `true`.",
            signature: head("public static bool AllEven(Node<int> Head)"),
            input: "`Head`: رأس سلسلة، وقد تكون فارغة. مثال: `[4,6,7,2]`", output: "`true` أو `false`. في المثال: `false`، بسبب 7",
            keep: true, keepNote: "نقرأ القيم فقط.",
            hints: ["كم قيمة فردية تكفي لتعرف الجواب؟", "متى يمكن أن تعيد `false`: داخل الحلقة أم بعدها؟ ومتى تعيد `true`؟"],
            steps: ["نمشّط السلسلة ونبحث عن قيمة **فردية**.", "عند أول قيمة فردية نعيد `false` ونتوقّف.", "إذا انتهت الحلقة فلم نجد أي قيمة فردية، ونعيد `true`."],
            code: ALL_EVEN, trace: { run: chain("Head", [4, 6, 7, 2]) + "\nConsole.WriteLine(AllEven(Head));", given: "السلسلة `Head = [4,6,7,2]`، والاستدعاء `AllEven(Head)`." },
            efficiency: "في أسوأ حالة `O(n)`: كل القيم زوجية، أو الفردية في النهاية. في أفضل حالة `O(1)`: الخلية الأولى فردية.",
            tests: [bool("AllEven", [], true), bool("AllEven", [8], true), bool("AllEven", [2, 4, 3], false), bool("AllEven", [-2, 0], true)],
            mistakes: ["نكتب `return true` داخل الحلقة عند أول قيمة زوجية، فنحكم على السلسلة كلها من خلية واحدة."],
            alternative: { why: "عملية تراجعية: السلسلة الفارغة `true`، والقيمة الفردية `false`، وإلا نسأل بقية السلسلة.", code: ALL_EVEN_REC, run: chain("Head", [4, 6]) + "\nConsole.Write(AllEven(Head));", out: "True" },
          }),
        ),
      ],
    },
    {
      num: 92, title: "بنك التمارين: متوسط — بحث وفحص وتراجعية",
      objective: "أن تعيد مؤشّرًا إلى خلية، وأن تقارن خليتين متجاورتين، وأن تتتبّع عملية تراجعية وتكتبها.",
      keywords: ["بنك التمارين", "بحث", "تناوب", "تراجعية"],
      blocks: BANK(
        EXERCISE({
          level: "متوسط", title: "آخر ظهور لقيمة", ask: "اكتب العملية `GetLastOf` التي تعيد مؤشّرًا إلى **آخر** خلية قيمتها `Num`. إذا لم توجد القيمة تعيد `null`. مشّط السلسلة مرة واحدة.",
          signature: head("public static Node<int> GetLastOf(Node<int> Head, int Num)"),
          input: "رأس سلسلة، وعدد `Num`. مثال: `[3,8,3,5]` والعدد 3", output: "مؤشّر إلى خلية. في المثال: الخلية الثالثة",
          keep: true, keepNote: "نقرأ القيم فقط.",
          before: [drawn([3, 8, 3, 5], "السلسلة")], after: [{ kind: "chain", items: [3, 8, 3, 5], pointers: [["Head", 0], ["Found", 2]], hi: [2], label: "ما تعيده العملية: المؤشّر `Found`" }], figure: "آخر خلية قيمتها 3",
          hints: ["حين تجد القيمة لأول مرة، هل تعرف أنّها الأخيرة؟", "احفظ مؤشّرًا إلى آخر خلية مناسبة رأيتها حتى الآن، وتابع التمشيط."],
          steps: ["`Found` يبدأ بـ `null`: لم نجد شيئًا بعد.", "كلما وجدنا القيمة نجعل `Found` يشير إلى الخلية الحالية، ولا نتوقّف.", "بعد الحلقة يشير `Found` إلى آخر ظهور، أو يبقى `null`."],
          code: LAST_OF, trace: { lib: AFTER, quiet: ["After"], run: chain("Head", [3, 8, 3, 5]) + "\nNode<int> P = GetLastOf(Head, 3);\nConsole.WriteLine(After(P));", given: "السلسلة `Head = [3,8,3,5]`، والاستدعاء `GetLastOf(Head, 3)`. ثم يُطبع عدد الخلايا التي بعد الخلية المعادة." },
          efficiency: "`O(n)` دائمًا: قد تكون الخلية الأخيرة هي المطلوبة، فلا نستطيع أن نتوقّف قبل النهاية.",
          tests: [lastOf([], 3, "null", "سلسلة فارغة", "`null`"), lastOf([4, 5], 3, "null", "`[4,5]` والعدد 3", "`null`"), lastOf([3, 3, 3], 3, "0", "`[3,3,3]` والعدد 3", "الخلية الأخيرة"), lastOf([3, 1, 2], 3, "2", "`[3,1,2]` والعدد 3", "الخلية الأولى")],
          mistakes: ["نكتب `return Pos;` داخل الحلقة، فنحصل على **أول** ظهور.", "نعيد القيمة `Num` بدل المؤشّر إلى الخلية."],
        }),
        EXERCISE({
          level: "متوسط", title: "زوجي وفردي بالتناوب", ask: "سلسلة **متناوبة** هي سلسلة لا يتجاور فيها عددان زوجيان ولا عددان فرديان. اكتب العملية `IsAlternating` التي تفحص ذلك. السلسلة الفارغة، والسلسلة التي فيها خلية واحدة، متناوبتان.",
          signature: head("public static bool IsAlternating(Node<int> Head)"),
          input: "`Head`: رأس سلسلة، وقد تكون فارغة. مثال: `[4,7,2,9]`", output: "`true` أو `false`. في المثال: `true`",
          keep: true, keepNote: "نقرأ القيم فقط.",
          hints: ["كم خلية يجب أن تقرأ في كل دورة؟", "ما شرط الحلقة حين تقرأ الخلية التالية أيضًا؟", "احفظ لكل خلية من الخليتين جوابًا: هل هي زوجية؟ متى يكون الجوابان مخالفين للتناوب؟"],
          steps: ["نقارن كل خلية بالتي بعدها، فشرط الحلقة `Pos != null && Pos.HasNext()`.", "نفحص لكل من الخليتين: هل قيمتها زوجية؟", "إذا كان الجوابان متساويين فالخليتان من النوع نفسه، ونعيد `false`.", "إذا انتهت الحلقة نعيد `true`."],
          code: ALTERNATES, trace: { run: chain("Head", [4, 7, 9]) + "\nConsole.WriteLine(IsAlternating(Head));", given: "السلسلة `Head = [4,7,9]`: الخليتان الأخيرتان فرديتان." },
          efficiency: "في أسوأ حالة `O(n)`: السلسلة متناوبة فنفحص `n - 1` زوجًا. في كل زوج عدد ثابت من الأوامر.",
          tests: [bool("IsAlternating", [], true), bool("IsAlternating", [5], true), bool("IsAlternating", [2, 2], false), bool("IsAlternating", [-3, 4, -1], true)],
          mistakes: ["نفحص الفردي بالشرط `x % 2 == 1`. للعدد `-3` الباقي هو `-1`، فيفشل الفحص. الشرط الآمن: `x % 2 != 0`.", "نفحص فقط أنّ الأولى زوجية والثانية فردية، فنرفض سلسلة تبدأ بعدد فردي."],
        }),
        EXERCISE({
          level: "متوسط", title: "عدّ القيم الأكبر من عدد، بالتراجعية", ask: "اكتب عملية **تراجعية** `CountGreater` تعيد عدد الخلايا التي قيمتها أكبر من `Num`. لا تستعمل حلقة.",
          signature: head("public static int CountGreater(Node<int> Head, int Num)"),
          input: "رأس سلسلة، وعدد `Num`. مثال: `[5,1,8]` والعدد 4", output: "عدد صحيح. في المثال: `2`",
          keep: true, keepNote: "نقرأ القيم فقط.",
          hints: ["ما الجواب للسلسلة الفارغة؟", "افترض أنّك تعرف الجواب لبقية السلسلة. ماذا تضيف الخلية الأولى؟"],
          steps: ["شرط التوقّف: السلسلة فارغة، فالجواب 0.", "نستدعي العملية على بقية السلسلة ونحفظ جوابها في `Rest`.", "إذا كانت قيمة الخلية الحالية أكبر من `Num` نعيد `1 + Rest`، وإلا نعيد `Rest`."],
          code: COUNT_GREATER, trace: { run: chain("Head", [5, 1, 8]) + "\nConsole.WriteLine(CountGreater(Head, 4));", given: "السلسلة `Head = [5,1,8]`، والاستدعاء `CountGreater(Head, 4)`." },
          efficiency: "`O(n)`: استدعاء واحد لكل خلية، واستدعاء أخير للسلسلة الفارغة. الذاكرة الإضافية أيضًا `O(n)`، لأن الاستدعاءات تنتظر بعضها.",
          tests: [greater([], 4, "0", "سلسلة فارغة"), greater([4, 4], 4, "0", "`[4,4]` والعدد 4"), greater([-1, -7], -5, "1", "`[-1,-7]` والعدد `-5`")],
          mistakes: ["نكتب الاستدعاء التراجعي ولا نستعمل القيمة التي يعيدها، فيضيع عدد الخلايا الباقية.", "نعيد 1 حالًا عند أول قيمة مناسبة بلا أن نضيف جواب البقية."],
        }),
      ).concat([
        XH("متوسط — تتبّع: ماذا تطبع `Echo`؟", 3),
        XCS(ECHO),
        proved(SHORT("ماذا تطبع `Echo(Head)` للسلسلة `Head = [4,7,2]`؟ اكتب الأعداد وبينها فراغ.", "4 7 2 2 4", "في النزول تُطبع كل القيم: 4 ثم 7 ثم 2. في العودة تُطبع القيم الزوجية فقط، والأخيرة أولًا: 2 ثم 4.", { hints: ["ما الذي يُطبع قبل الاستدعاء التراجعي، وما الذي يُطبع بعده؟", "أي خلية تصل أولًا إلى السطر الذي بعد الاستدعاء؟"] }), { code: ECHO, run: chain("Head", [4, 7, 2]) + "\nEcho(Head);", out: "4 7 2 2 4 " }),
        SOLUTION({ title: "حل: ماذا تطبع `Echo`؟", answer: "`4 7 2 2 4`", steps: ["كل استدعاء يطبع قيمته ثم يستدعي العملية على بقية السلسلة: `4 7 2`.", "عند `null` تبدأ العودة. الاستدعاء الأخير يكمل أولًا: القيمة 2 زوجية فتُطبع.", "القيمة 7 فردية فلا تُطبع مرة ثانية، ثم تُطبع 4."], trace: { code: ECHO, run: chain("Head", [4, 7, 2]) + "\nEcho(Head);", given: "السلسلة `Head = [4,7,2]`، والاستدعاء `Echo(Head)`." } }),
      ]),
    },
    {
      num: 93, title: "بنك التمارين: متوسط — إدخال وحذف بشرط",
      objective: "أن تغيّر سلسلة أثناء تمشيطها دون أن تتخطّى خلية أو تدور بلا نهاية.",
      keywords: ["بنك التمارين", "إدخال بشرط", "حذف بشرط"],
      blocks: BANK(
        EXERCISE({
          level: "متوسط", title: "إدخال العدد المقابل بعد كل عدد سالب", ask: "اكتب العملية `AddOpposite` التي تُدخل بعد كل خلية قيمتها سالبة خلية جديدة فيها العدد المقابل. مثلًا بعد `-2` تُدخل 2.",
          signature: head("public static void AddOpposite(Node<int> Head)"),
          input: "`Head`: رأس سلسلة، وقد تكون فارغة. مثال: `[3,-2,-5]`", output: "لا تعيد شيئًا. السلسلة نفسها تصير `[3,-2,2,-5,5]`",
          keep: false, keepNote: "تُضاف إليها خلايا، والخلايا القديمة تبقى بالترتيب نفسه.",
          before: [drawn([3, -2, -5], "قبل")], after: [drawn([3, -2, 2, -5, 5], "بعد: خليتان جديدتان", "Head", [2, 4])],
          hints: ["هل يمكن أن يتغيّر الرأس؟ ماذا يعني ذلك لنمط العملية؟", "الخلية الجديدة تُربط بما بعد `Pos` أولًا، ثم يُربط `Pos` بها.", "بعد الإدخال، من أين تتابع: من الخلية الجديدة أم من التي بعدها؟"],
          steps: ["الإدخال يكون دائمًا **بعد** خلية، فالرأس لا يتغيّر والعملية `void`.", "عند قيمة سالبة ننشئ خلية قيمتها المقابل، وتشير إلى ما بعد `Pos`. ثم نربط `Pos` بها.", "ننقل `Pos` إلى الخلية الجديدة، ثم نتقدّم كالمعتاد إلى الخلية الأصلية التالية."],
          code: ADD_OPPOSITE, trace: { lib: SHOW, quiet: ["Show"], run: chain("Head", [3, -2, -5]) + "\nAddOpposite(Head);\nConsole.WriteLine(Show(Head));", given: "السلسلة `Head = [3,-2,-5]`، والاستدعاء `AddOpposite(Head)`." },
          efficiency: "`O(n)`: نمرّ مرة واحدة على كل خلية أصلية، وكل إدخال `O(1)` لأن المؤشّر إلى الخلية السابقة معنا.",
          lib: SHOW,
          tests: [changed("AddOpposite", [], []), changed("AddOpposite", [-4], [-4, 4]), changed("AddOpposite", [1, 0], [1, 0]), changed("AddOpposite", [6, -1], [6, -1, 1], "السالب في الخلية الأخيرة: `[6,-1]`")],
          mistakes: ["نُدخل المقابل **قبل** العدد السالب، وهذا يحتاج إلى الخلية السابقة.", "نربط `Pos` بالخلية الجديدة أولًا فتضيع بقية السلسلة."],
        }),
        EXERCISE({
          level: "متوسط", title: "حذف التكرار من سلسلة مرتّبة", ask: "السلسلة مرتّبة تصاعديًا، وقد تتكرّر فيها قيم. اكتب العملية `RemoveRepeats` التي تُبقي خلية واحدة من كل قيمة.",
          signature: head("public static void RemoveRepeats(Node<int> Head)"),
          input: "`Head`: رأس سلسلة مرتّبة تصاعديًا، وقد تكون فارغة. مثال: `[2,2,2,5,9,9]`", output: "لا تعيد شيئًا. السلسلة نفسها تصير `[2,5,9]`",
          keep: false, keepNote: "تُحذف منها خلايا.",
          before: [drawn([2, 2, 2, 5, 9, 9], "قبل", "Head", [1, 2, 5])], after: [drawn([2, 5, 9], "بعد: من كل قيمة خلية واحدة")],
          hints: ["في سلسلة مرتّبة، أين توجد القيم المتساوية؟", "إذا أبقيت الخلية الأولى من كل قيمة، هل يتغيّر الرأس؟", "بعد أن تحذف خلية، هل فحصت الخلية التي صارت بعد `Pos`؟"],
          steps: ["القيم المتساوية متجاورة، فيكفي أن نقارن كل خلية بالتي بعدها.", "إذا كانتا متساويتين نتخطّى التالية، ونبقى في مكاننا: قد يكون هناك تكرار آخر.", "إذا كانتا مختلفتين نتقدّم."],
          code: REMOVE_REPEATS, trace: { lib: SHOW, quiet: ["Show"], run: chain("Head", [2, 2, 2, 5]) + "\nRemoveRepeats(Head);\nConsole.WriteLine(Show(Head));", given: "السلسلة `Head = [2,2,2,5]`، والاستدعاء `RemoveRepeats(Head)`." },
          efficiency: "`O(n)`: في كل دورة إمّا نحذف خلية وإمّا نتقدّم خلية، فعدد الدورات `n - 1`.",
          tests: [changed("RemoveRepeats", [], []), changed("RemoveRepeats", [7], [7]), changed("RemoveRepeats", [4, 4, 4], [4], "كل القيم متساوية: `[4,4,4]`"), changed("RemoveRepeats", [1, 3, 8], [1, 3, 8], "بلا تكرار: `[1,3,8]`")],
          mistakes: ["نتقدّم بعد كل حذف، فتصير `[2,2,2,5]` السلسلة `[2,2,5]`.", "نستعمل هذه العملية لسلسلة غير مرتّبة. للسلسلة `[1,2,1]` لا تحذف شيئًا، لأن القيمتين المتساويتين غير متجاورتين."],
        }),
      ),
    },
    {
      num: 94, title: "بنك التمارين: متقدّم",
      objective: "أن تبني سلسلة جديدة بترتيب مطلوب، وأن تعكس جزءًا من سلسلة.",
      keywords: ["بنك التمارين", "الحفاظ على الأصل", "عكس جزء"],
      blocks: BANK(
        EXERCISE({
          level: "متقدّم", title: "الزوجية أولًا، والأصل محفوظ", ask: "اكتب العملية `EvensFirst` التي تعيد سلسلة **جديدة**: فيها أولًا كل القيم الزوجية، ثم كل القيم الفردية. في كل مجموعة يبقى الترتيب كما في الأصل. المطلوب درجة نجاعة `O(n)`.",
          signature: head("public static Node<int> EvensFirst(Node<int> Head)"),
          input: "`Head`: رأس سلسلة، وقد تكون فارغة. مثال: `[5,8,3,2]`", output: "رأس السلسلة الجديدة. في المثال: `[8,2,5,3]`. للسلسلة الفارغة: `null`",
          keep: true, keepNote: "لذلك نبني خلية جديدة لكل قيمة، ولا نغيّر أي مؤشّر في الأصل.",
          before: [drawn([5, 8, 3, 2], "الأصل: لا يتغيّر")], after: [{ kind: "chain", items: [8, 2, 5, 3], label: "السلسلة الجديدة" }], figure: "المثال: الأصل والنتيجة",
          hints: ["هل يجب أن تفعل كل شيء في تمشيط واحد كي تكون النجاعة `O(n)`؟", "احفظ مؤشّرًا إلى آخر خلية في السلسلة الجديدة، كي لا تبحث عن النهاية في كل مرة.", "خلية مساعدة في البداية توفّر عليك فحص «هل هذه أول خلية؟»."],
          steps: ["خلية مساعدة `Start` لا تدخل في النتيجة، و `Last` هو آخر خلية في السلسلة الجديدة.", "التمشيط الأول يضيف بعد `Last` نسخة من كل قيمة زوجية.", "التمشيط الثاني، من الرأس من جديد، يضيف نسخة من كل قيمة فردية.", "النتيجة تبدأ بعد الخلية المساعدة: `Start.GetNext()`."],
          code: EVENS_FIRST, trace: { lib: SHOW, quiet: ["Show"], run: chain("Head", [5, 8, 3, 2]) + "\nNode<int> R = EvensFirst(Head);\nConsole.WriteLine(Show(R));\nConsole.WriteLine(Show(Head));", given: "السلسلة `Head = [5,8,3,2]`. بعد الاستدعاء تُطبع النتيجة ثم السلسلة الأصلية." },
          efficiency: "`O(n)`: تمشيطان متتاليان، أي نحو `2n` خطوة. تمشيطان متتاليان ليسا حلقتين متداخلتين.",
          lib: SHOW,
          tests: [evens([], []), evens([7], [7]), evens([4, 6], [4, 6]), evens([1, 2, 1], [2, 1, 1])],
          mistakes: ["نضيف في النهاية بتمشيط من الرأس في كل مرة. النتيجة صحيحة، لكن النجاعة تصير `O(n²)`.", "ننسى أن نعيد `Pos` إلى `Head` قبل الحلقة الثانية، فلا تعمل أبدًا.", "ننقل خلايا الأصل نفسها بدل أن ننسخ القيم، فتتغيّر السلسلة الأصلية."],
        }),
        EXERCISE({
          level: "متقدّم", title: "عكس أول `k` خلايا", ask: "اكتب العملية `ReverseFirst` التي تعكس أول `k` خلايا في السلسلة، وتترك البقية كما هي. لا تنشئ خلايا جديدة. إذا كان `k` أكبر من طول السلسلة تُعكس كلها.",
          signature: head("public static Node<int> ReverseFirst(Node<int> Head, int k)"),
          input: "رأس سلسلة، وعدد صحيح `k`. مثال: `[1,2,3,4,5]` و `k = 3`", output: "رأس السلسلة بعد التغيير. في المثال: `[3,2,1,4,5]`",
          keep: false, keepNote: "تتغيّر المؤشّرات بين الخلايا نفسها.",
          before: [drawn([1, 2, 3, 4, 5], "قبل", "Head", [0, 1, 2])], after: [{ kind: "chain", items: [3, 2, 1, 4, 5], pointers: [["Done", 0], ["Head", 2]], hi: [0, 1, 2], label: "بعد: `Head` القديم صار آخر الجزء المعكوس" }],
          hints: ["كيف تعكس سلسلة كاملة بثلاثة متغيّرات؟ ما الذي يتغيّر في شرط الحلقة؟", "بعد الحلقة عندك جزءان منفصلان. من يشير إلى بداية كل جزء؟", "الخلية التي كانت أولى صارت آخر الجزء المعكوس. بأي خلية يجب أن تُربط؟"],
          steps: ["إذا كانت السلسلة فارغة أو `k` ليس موجبًا، لا شيء نعكسه.", "نعكس كما في `Reverse`، لكن الحلقة تتوقّف بعد `k` خلايا أو عند نهاية السلسلة.", "الآن `Done` رأس الجزء المعكوس، و `Pos` أول خلية لم تُعكس، و `Head` آخر خلية في الجزء المعكوس.", "نربط الجزأين: `Head.SetNext(Pos)`، ونعيد `Done`."],
          code: REVERSE_FIRST, trace: { lib: SHOW, quiet: ["Show"], run: chain("Head", [1, 2, 3, 4]) + "\nHead = ReverseFirst(Head, 2);\nConsole.WriteLine(Show(Head));", given: "السلسلة `Head = [1,2,3,4]`، والاستدعاء `Head = ReverseFirst(Head, 2);`." },
          efficiency: "`O(k)`، وفي أسوأ حالة (`k` يساوي طول السلسلة أو أكبر) `O(n)`: كل خلية من أول `k` خلايا تتغيّر مرة واحدة، والبقية لا نمرّ عليها.",
          lib: SHOW,
          tests: [reversed([], 2, [], "سلسلة فارغة، `k = 2`"), reversed([6, 9], 1, [6, 9], "`[6,9]`، `k = 1`"), reversed([6, 9], 5, [9, 6], "`k` أكبر من الطول: `[6,9]`، `k = 5`"), reversed([6, 9], 0, [6, 9], "`[6,9]`، `k = 0`")],
          mistakes: ["ننسى الربط الأخير، فتنتهي السلسلة بعد `k` خلايا وتضيع البقية.", "نعيد `Head`، وهو لم يعد الخلية الأولى."],
        }),
      ),
    },
    {
      num: 95, title: "بنك التمارين: مستوى البجروت",
      objective: "أن تحلّ سؤالين مركّبين: كتابة، حالات خاصة، ثم حساب النجاعة وتحسينها.",
      keywords: ["بنك التمارين", "مستوى البجروت", "نجاعة"],
      blocks: [
        XP("هذان سؤالان **أصليّان** كُتبا لهذه الدورة بأسلوب الامتحان. ليسا من امتحان رسمي."),
        ...BANK(
          EXERCISE({
            level: "مستوى البجروت", title: "أطول فترة بلا تغيير", ask: "جهاز يقيس درجة الحرارة كل ساعة ويضيف القياس إلى سلسلة. **فترة ثابتة** هي قياسات متتالية متساوية. اكتب العملية `LongestRun` التي تعيد طول أطول فترة ثابتة، وحدّد درجة نجاعتها.",
            signature: head("public static int LongestRun(Node<int> Head)"),
            input: "`Head`: رأس سلسلة القياسات، وقد تكون فارغة. مثال: `[21,22,22,22,20,20]`", output: "طول أطول فترة ثابتة. في المثال: `3`. للسلسلة الفارغة: `0`",
            keep: true, keepNote: "نقرأ القيم فقط.",
            before: [drawn([21, 22, 22, 22, 20, 20], "أطول فترة ثابتة: ثلاث خلايا قيمتها 22", "Head", [1, 2, 3])], figure: "المثال",
            hints: ["ما طول أقصر فترة ثابتة في سلسلة غير فارغة؟", "احتفظ بعددين: طول الفترة الحالية، وأكبر طول رأيته.", "ماذا يصير طول الفترة الحالية حين تختلف قيمتان متجاورتان؟ هل يصير 0 أم 1؟"],
            steps: ["السلسلة الفارغة حالة خاصة: نعيد 0.", "`Count` طول الفترة الحالية و `Max` أكبر طول. كلاهما يبدأ بـ 1، لأن الخلية الأولى وحدها فترة طولها 1.", "نقارن كل خلية بالتي بعدها: إذا تساوتا يزيد `Count` بواحد، وإلا تبدأ فترة جديدة و `Count` يساوي 1.", "بعد كل مقارنة نحدّث `Max`، فلا ننسى فترة تنتهي عند آخر السلسلة."],
            code: LONGEST_RUN, trace: { run: chain("Head", [22, 22, 20, 20, 20]) + "\nConsole.WriteLine(LongestRun(Head));", given: "السلسلة `Head = [22,22,20,20,20]`. الفترة الأطول هنا في النهاية." },
            efficiency: "`O(n)`: تمشيط واحد، و `n - 1` مقارنة بين خليتين متجاورتين.",
            tests: [value("LongestRun", [], "0", "سلسلة فارغة"), value("LongestRun", [18], "1"), value("LongestRun", [5, 5, 5], "3"), value("LongestRun", [1, 2, 1], "1"), value("LongestRun", [3, 4, 4], "2", "الفترة في النهاية: `[3,4,4]`")],
            mistakes: ["نحدّث `Max` فقط حين تنتهي فترة، فتضيع الفترة التي في آخر السلسلة.", "نعيد `Count` إلى 0 بدل 1 عند التغيير.", "نعدّ كل الخلايا التي قيمتها 22، حتى غير المتتالية."],
          }),
          EXERCISE({
            level: "مستوى البجروت", title: "خلية التوازن", ask: "**خلية التوازن** هي خلية مجموع القيم التي قبلها يساوي مجموع القيم التي بعدها. إذا لم توجد خلايا في إحدى الجهتين فمجموع هذه الجهة 0. (أ) اكتب عملية مساعدة `GetSum` تعيد مجموع القيم من خلية معطاة حتى نهاية السلسلة. (ب) اكتب العملية `GetBalance` التي تعيد مؤشّرًا إلى أول خلية توازن، أو `null` إذا لم توجد. (ج) حدّد درجة نجاعة `GetBalance`، وحاول أن تصل إلى `O(n)`.",
            signature: "public static int GetSum(Node<int> Pos)\n{\n    // (أ)\n}\npublic static Node<int> GetBalance(Node<int> Head)\n{\n    // (ب)\n}",
            input: "`Head`: رأس سلسلة، وقد تكون فارغة. مثال: `[2,3,9,1,4]`", output: "مؤشّر إلى خلية. في المثال: الخلية 9، لأن `2 + 3 = 1 + 4`",
            keep: true, keepNote: "نقرأ القيم فقط.",
            before: [{ kind: "chain", items: [2, 3, 9, 1, 4], pointers: [["Head", 0], ["Pos", 2]], hi: [2], label: "قبل الخلية 9 المجموع 5، وبعدها المجموع 5" }], figure: "المثال",
            hints: ["كيف يتغيّر «المجموع قبل» حين نتقدّم خلية واحدة؟ هل يجب أن نحسبه من البداية؟", "إذا عرفت مجموع السلسلة كلها والمجموع قبل الخلية وقيمة الخلية، ماذا بقي؟", "احسب المجموع الكلي مرة واحدة قبل الحلقة."],
            steps: ["(أ) `GetSum` تمشيط عادي يبدأ من المؤشّر الذي تلقّته.", "(ب) نحسب المجموع الكلي `Total` مرة واحدة. المتغيّر `Before` يبدأ بـ 0.", "المجموع بعد الخلية هو `Total` ناقص `Before` ناقص قيمة الخلية.", "إذا تساوى المجموعان نعيد `Pos`. وإلا نضيف قيمة الخلية إلى `Before` ونتقدّم.", "(ج) تمشيط للمجموع الكلي، ثم تمشيط للبحث: `O(n)`."],
            code: GET_BALANCE, trace: { quiet: ["GetSum"], run: balanceRun([2, 3, 9, 1, 4]).replace("Console.Write(\"null\")", "Console.WriteLine(\"null\")").replace("Console.Write(P", "Console.WriteLine(P"), given: "السلسلة `Head = [2,3,9,1,4]`، والاستدعاء `GetBalance(Head)`. العملية `GetSum` تُنفَّذ بلا خطوات خاصة بها." },
            efficiency: "`O(n)`: تمشيطان متتاليان. داخل حلقة البحث عدد ثابت من الأوامر، بلا تمشيط جديد.",
            tests: [balance([], "null", "سلسلة فارغة", "`null`"), balance([7], "7", "`[7]`: المجموعان 0", "الخلية 7"), balance([1, 2], "null", "`[1,2]`", "`null`"), balance([3, -3, 5], "5", "`[3,-3,5]`: خلية التوازن هي الأخيرة", "الخلية 5")],
            mistakes: ["نجمع قيمة الخلية نفسها مع إحدى الجهتين.", "نعيد قيمة الخلية (`int`) بدل المؤشّر إليها، فلا نستطيع أن نعبّر عن «لا توجد».", "نحدّث `Before` قبل الفحص."],
            alternative: { why: "الحل الأبسط يستدعي `GetSum(Pos.GetNext())` في كل دورة. الجواب صحيح، لكن داخل الحلقة تمشيطًا آخر: `n - 1` ثم `n - 2` وهكذا، أي `O(n²)`. في الامتحان اكتب هذا الحل إذا لم تجد الأسرع، واذكر نجاعته الصحيحة.", code: GET_BALANCE_SLOW, run: balanceRun([2, 3, 9, 1, 4]), out: "9" },
          }),
        ),
      ],
    },
  ] } },
];
