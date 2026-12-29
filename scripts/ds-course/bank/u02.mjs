// بنك تمارين الوحدة 2 — كتابة حلول ناجعة وتعليل نجاعتها (ليس من الكتاب).
import { XH, XP, XCS, XNOTE, MC, SHORT, BANK, EXERCISE, proved } from "../dsl.mjs";

const arr = (v, name = "A") => (v.length ? `int[] ${name} = { ${v.join(", ")} };` : `int[] ${name} = new int[0];`);
const onA = (v, call) => arr(v) + "\nConsole.Write(" + call + ");";
const test = (given, v, call, out) => ({ given, run: onA(v, call), out });
const SHOW = `
public static string Show(int[] A)
{
    string s = "{";
    for (int t = 0; t < A.Length; t++)
    {
        if (t > 0) s += ", ";
        s += A[t];
    }
    return s + "}";
}`;

const AVERAGE_EVEN = `
public static double AverageEven(int[] A)
{
    int sum = 0, count = 0;
    for (int i = 0; i < A.Length; i++)
    {
        if (A[i] % 2 == 0)
        {
            sum += A[i];
            count++;
        }
    }
    if (count == 0) return 0;
    return (double)sum / count;
}`;
const RANGE = `
public static int Range(int[] A)
{
    int min = A[0], max = A[0];
    for (int i = 1; i < A.Length; i++)
    {
        if (A[i] < min) min = A[i];
        if (A[i] > max) max = A[i];
    }
    return max - min;
}`;
const SUM_EVEN = `
public static int SumEvenUpTo(int n)
{
    int k = n / 2;
    return k * (k + 1);
}`;
const SUM_EVEN_LOOP = `
public static int SumEvenUpTo(int n)
{
    int sum = 0;
    for (int i = 2; i <= n; i += 2)
        sum += i;
    return sum;
}`;
const HAS_DUPLICATE = `
public static bool HasDuplicate(int[] A)
{
    for (int i = 1; i < A.Length; i++)
        if (A[i] == A[i - 1]) return true;
    return false;
}`;
const HAS_DUPLICATE_SLOW = `
public static bool HasDuplicate(int[] A)
{
    for (int i = 0; i < A.Length; i++)
        for (int j = i + 1; j < A.Length; j++)
            if (A[i] == A[j]) return true;
    return false;
}`;
const MERGE_SORTED = `
public static int[] MergeSorted(int[] A, int[] B)
{
    int[] C = new int[A.Length + B.Length];
    int i = 0, j = 0;
    for (int k = 0; k < C.Length; k++)
    {
        if (j == B.Length || (i < A.Length && A[i] <= B[j]))
        {
            C[k] = A[i];
            i++;
        }
        else
        {
            C[k] = B[j];
            j++;
        }
    }
    return C;
}`;
const merge = (a, b) => arr(a) + "\n" + arr(b, "B") + "\nConsole.Write(Show(MergeSorted(A, B)));";
const INSERT_SORTED = `
public static int[] InsertSorted(int[] A, int x)
{
    int[] B = new int[A.Length + 1];
    int i = 0;
    while (i < A.Length && A[i] < x)
    {
        B[i] = A[i];
        i++;
    }
    B[i] = x;
    while (i < A.Length)
    {
        B[i + 1] = A[i];
        i++;
    }
    return B;
}`;
const WITHOUT = `
public static int[] Without(int[] A, int k)
{
    int count = 0;
    for (int i = 0; i < A.Length; i++)
        if (A[i] != k) count++;
    int[] B = new int[count];
    int next = 0;
    for (int i = 0; i < A.Length; i++)
    {
        if (A[i] != k)
        {
            B[next] = A[i];
            next++;
        }
    }
    return B;
}`;
const FIRST_INDEX = `
public static int FirstIndexOf(int[] A, int k)
{
    int low = 0, high = A.Length - 1;
    int found = -1;
    while (low <= high)
    {
        int mid = (low + high) / 2;
        if (A[mid] < k)
            low = mid + 1;
        else
        {
            if (A[mid] == k) found = mid;
            high = mid - 1;
        }
    }
    return found;
}`;
const BEST_WINDOW = `
public static int BestWindow(int[] A, int k)
{
    int sum = 0;
    for (int i = 0; i < k; i++)
        sum += A[i];
    int best = sum;
    for (int i = k; i < A.Length; i++)
    {
        sum = sum + A[i] - A[i - k];
        if (sum > best) best = sum;
    }
    return best;
}`;
const COMMON_SLOW = `
// العملية المعطاة
public static int MostCommonSlow(int[] A)
{
    int best = A[0], bestCount = 0;
    for (int i = 0; i < A.Length; i++)
    {
        int count = 0;
        for (int j = 0; j < A.Length; j++)
            if (A[j] == A[i]) count++;
        if (count > bestCount || (count == bestCount && A[i] < best))
        {
            best = A[i];
            bestCount = count;
        }
    }
    return best;
}`;
const COMMON_FAST = `
public static int MostCommon(int[] A)
{
    int[] count = new int[10];
    for (int i = 0; i < A.Length; i++)
        count[A[i]]++;
    int best = 0;
    for (int d = 1; d < 10; d++)
        if (count[d] > count[best]) best = d;
    return best;
}`;
const PUZZLE = `
public static int Puzzle(int n)
{
    int count = 0;
    for (int i = 1; i <= n; i++)
        for (int j = i; j > 1; j = j / 2)
            count++;
    return count;
}`;

export default [
  { lesson: { num: 95, title: "بنك التمارين", pages: [
    {
      num: 91, title: "مبتدئ: مرور واحد يكفي",
      objective: "أن تكتب حلًّا بمرور واحد أو بلا حلقة، وأن تعلّل نجاعته.",
      keywords: ["بنك التمارين", "معدّل", "فرق", "معادلة"],
      blocks: [
        XNOTE("في كل تمرين هنا سؤالان", "اكتب العملية، ثم اكتب جملة واحدة: ما نجاعتها **ولماذا**. الجواب «خطية» بلا سبب نصف جواب."),
        ...BANK(
          EXERCISE({
            level: "مبتدئ", title: "معدّل القيم الزوجية",
            ask: "اكتب عملية تعيد معدّل القيم الزوجية في المصفوفة. مُرّ على المصفوفة مرة واحدة فقط. إن لم توجد قيمة زوجية، أعد 0.",
            signature: "public static double AverageEven(int[] A)",
            input: "مصفوفة أعداد صحيحة `A`، قد تكون فارغة", output: "معدّل القيم الزوجية، عدد من نوع `double`", keep: true, keepNote: "نقرأ القيم فقط.",
            hints: ["لحساب المعدّل نحتاج إلى عددين. ما هما؟", "هل تستطيع أن تحسبهما معًا في الحلقة نفسها؟"],
            steps: ["نحفظ مجموع القيم الزوجية في `sum` وعددها في `count`.", "نمرّ على المصفوفة. عند كل قيمة زوجية نحدّث المتغيّرين.", "بعد الحلقة: إذا كان `count` صفرًا نعيد 0، وإلا نقسم المجموع على العدد."],
            code: AVERAGE_EVEN, trace: { run: onA([4, 3, 6], "AverageEven(A)"), given: "المصفوفة `A = {4, 3, 6}`." },
            efficiency: "`O(n)`: حلقة واحدة تدور `n` مرة، وفي كل دورة عدد ثابت من الخطوات. الذاكرة الإضافية `O(1)`: متغيّران.",
            tests: [test("مصفوفة فارغة", [], "AverageEven(A)", "0"), test("كل القيم فردية `{3, 5}`", [3, 5], "AverageEven(A)", "0"), test("`{2, 3, 5, 4, 1, 1}`", [2, 3, 5, 4, 1, 1], "AverageEven(A)", "3")],
            mistakes: ["نقسم على `A.Length`: هذا عدد كل القيم، لا عدد الزوجية.", "ننسى الحالة `count == 0`: قسمة 0 على 0.", "ننسى `(double)`: الكسر يضيع."],
          }),
          EXERCISE({
            level: "مبتدئ", title: "الفرق بين الأكبر والأصغر",
            ask: "اكتب عملية تعيد الفرق بين أكبر قيمة وأصغر قيمة. مثال: في `{4, 9, 1, 6}` الفرق هو 8.",
            signature: "public static int Range(int[] A)",
            input: "مصفوفة أعداد صحيحة فيها خلية واحدة على الأقل", output: "أكبر قيمة ناقص أصغر قيمة", keep: true,
            hints: ["بأي قيمة نبدأ المتغيّرين `min` و `max` حتى يعمل الحل للأعداد السالبة أيضًا؟", "هل نحتاج إلى ترتيب المصفوفة؟ ما ثمن الترتيب؟"],
            steps: ["نبدأ `min` و `max` من القيمة `A[0]`.", "نمرّ على بقية الخلايا ونحدّث المتغيّرين.", "نعيد `max - min`."],
            code: RANGE, trace: { run: onA([4, 9, 1, 6], "Range(A)"), given: "المصفوفة `A = {4, 9, 1, 6}`." },
            efficiency: "`O(n)`: كل خلية تُفحص مرة واحدة. حلّ يرتّب المصفوفة أولًا يحتاج إلى `O(n log n)` على الأقل بالطرق التي تعلّمناها، ويغيّر الأصل.",
            tests: [test("قيمة واحدة `{7}`", [7], "Range(A)", "0"), test("كل القيم سالبة `{-5, -2, -9}`", [-5, -2, -9], "Range(A)", "7"), test("كل القيم متساوية `{3, 3}`", [3, 3], "Range(A)", "0")],
            mistakes: ["نبدأ `min = 0`: في مصفوفة كل قيمها موجبة يبقى 0، والجواب خاطئ.", "نعيد `min - max`: الفرق يخرج سالبًا."],
          }),
          EXERCISE({
            level: "مبتدئ", title: "مجموع الأعداد الزوجية بلا حلقة",
            ask: "اكتب عملية تعيد مجموع الأعداد الزوجية من 2 حتى `n`، بنجاعة `O(1)`. مثال: `n = 7`، والمجموع `2 + 4 + 6 = 12`.",
            signature: "public static int SumEvenUpTo(int n)",
            input: "عدد صحيح `n >= 0`", output: "مجموع الأعداد الزوجية من 2 حتى `n`", keep: true, keepNote: "المعطى عدد، ولا يوجد مبنى يتغيّر.",
            hints: ["أخرج العامل 2 من كل حدّ في `2 + 4 + 6`. ماذا يبقى بين القوسين؟", "كم عددًا زوجيًا يوجد من 2 حتى `n`؟", "المجموع `1 + 2 + ... + k` يساوي `k(k + 1) / 2`."],
            steps: ["عدد الأعداد الزوجية حتى `n` هو `k = n / 2`، قسمة أعداد صحيحة.", "المجموع هو `2(1 + 2 + ... + k)`.", "نعوّض معادلة جاوس: `2 * k(k + 1) / 2 = k(k + 1)`."],
            code: SUM_EVEN, prove: { run: "Console.Write(SumEvenUpTo(7));", out: "12" },
            efficiency: "`O(1)`: قسمة وجمع وضرب، مهما كبر `n`.",
            tests: [{ given: "`n = 0`", run: "Console.Write(SumEvenUpTo(0));", out: "0" }, { given: "`n = 1`: لا يوجد عدد زوجي", run: "Console.Write(SumEvenUpTo(1));", out: "0" }, { given: "`n = 8`: العدد نفسه يدخل في المجموع", run: "Console.Write(SumEvenUpTo(8));", out: "20" }],
            mistakes: ["نكتب `n * (n + 1) / 2`: هذا مجموع كل الأعداد، لا الزوجية فقط.", "نقسم على 2 مرة زائدة: العامل 2 يختصر مع القسمة على 2."],
            alternative: { why: "الحلقة تعطي الجواب نفسه، لكنها تدور `n / 2` مرة: `O(n)`.", code: SUM_EVEN_LOOP, run: "Console.Write(SumEvenUpTo(7));", out: "12" },
          }),
        ),
      ],
    },
    {
      num: 92, title: "متوسط: نستفيد من الترتيب ونبني مصفوفة جديدة",
      objective: "أن تكتب حلولًا خطية تستفيد من ترتيب القيم أو تبني مصفوفة جديدة وتحافظ على الأصل.",
      keywords: ["بنك التمارين", "قيمة مكرّرة", "دمج", "إدخال", "حذف بشرط"],
      blocks: BANK(
        EXERCISE({
          level: "متوسط", title: "هل تتكرّر قيمة؟",
          ask: "المصفوفة مرتّبة تصاعديًا. اكتب عملية تفحص هل توجد فيها قيمة تظهر أكثر من مرة، بنجاعة `O(n)`.",
          signature: "public static bool HasDuplicate(int[] A)",
          input: "مصفوفة مرتّبة تصاعديًا، قد تكون فارغة", output: "`true` إذا تكرّرت قيمة، وإلا `false`", keep: true,
          hints: ["في مصفوفة مرتّبة: أين تقف القيم المتساوية؟", "كم مقارنة تكفي لكل خلية؟"],
          steps: ["في مصفوفة مرتّبة تأتي القيم المتساوية متجاورة.", "يكفي أن نقارن كل خلية بالتي قبلها، من الخلية 1.", "نعيد `true` عند أول تساوٍ. إذا انتهت الحلقة نعيد `false`."],
          code: HAS_DUPLICATE, trace: { run: onA([1, 4, 4, 9], "HasDuplicate(A)"), given: "المصفوفة `A = {1, 4, 4, 9}`." },
          efficiency: "`O(n)` في أسوأ حالة: لا يوجد تكرار، فننفّذ `n - 1` مقارنة. في أحسن حالة أول قيمتين متساويتان: مقارنة واحدة.",
          tests: [test("مصفوفة فارغة", [], "HasDuplicate(A)", "False"), test("قيمة واحدة `{5}`", [5], "HasDuplicate(A)", "False"), test("التكرار في النهاية `{1, 2, 3, 3}`", [1, 2, 3, 3], "HasDuplicate(A)", "True")],
          mistakes: ["نبدأ من `i = 0` ونقرأ `A[i - 1]`: الخلية `-1` غير موجودة.", "نستعمل الحل على مصفوفة غير مرتّبة: في `{4, 1, 4}` القيمتان ليستا متجاورتين، والجواب `false` خاطئ."],
          alternative: { why: "حلّ يعمل بلا ترتيب: نقارن كل خلية بكل ما بعدها. ثمنه `O(n²)`. إذا كانت المصفوفة غير مرتّبة، يمكن أيضًا أن نرتّب نسخة منها بـ `MergeSort` ثم نمرّ مرة واحدة: `O(n log n)`.", code: HAS_DUPLICATE_SLOW, run: onA([4, 1, 4], "HasDuplicate(A)"), out: "True" },
        }),
        EXERCISE({
          level: "متوسط", title: "دمج مصفوفتين مرتّبتين",
          ask: "اكتب عملية تتلقّى مصفوفتين مرتّبتين تصاعديًا وتعيد مصفوفة جديدة مرتّبة فيها كل القيم. مثال: من `{1, 5}` و `{2, 5, 8}` نحصل على `{1, 2, 5, 5, 8}`.",
          signature: "public static int[] MergeSorted(int[] A, int[] B)",
          input: "مصفوفتان مرتّبتان تصاعديًا، طولاهما `n` و `m`، وقد تكونان فارغتين", output: "مصفوفة جديدة مرتّبة طولها `n + m`", keep: true, keepNote: "نكتب في المصفوفة الجديدة فقط.",
          hints: ["أي خليتين تنافسان على المكان الأول في النتيجة؟", "كم إندكسًا نحتاج؟ لكل مصفوفة إندكس خاص بها.", "ماذا نفعل عندما تنتهي إحدى المصفوفتين؟ افحص ذلك قبل المقارنة."],
          steps: ["نبني `C` بطول `n + m`، ونبدأ `i` و `j` من 0.", "لكل خلية في `C` نختار القيمة الأصغر بين `A[i]` و `B[j]`، ونتقدّم في المصفوفة التي أخذنا منها.", "إذا انتهت `B` نأخذ من `A`، وإذا انتهت `A` نأخذ من `B`. هذا الفحص يأتي قبل قراءة الخلايا."],
          code: MERGE_SORTED, trace: { run: merge([1, 5], [2, 5, 8]), lib: SHOW, given: "`A = {1, 5}` و `B = {2, 5, 8}`." }, lib: SHOW,
          efficiency: "`O(n + m)`: الحلقة تدور مرة لكل قيمة في النتيجة. الذاكرة الإضافية `O(n + m)` للمصفوفة الجديدة. نسخ القيم ثم ترتيبها بـ `Bubble_Sort` يحتاج إلى `O((n + m)²)`.",
          tests: [{ given: "المصفوفتان فارغتان", run: merge([], []), out: "{}" }, { given: "`A` فارغة و `B = {3, 4}`", run: merge([], [3, 4]), out: "{3, 4}" }, { given: "كل قيم `A` أكبر: `{7, 9}` و `{1, 2}`", run: merge([7, 9], [1, 2]), out: "{1, 2, 7, 9}" }],
          mistakes: ["نقارن `A[i] <= B[j]` قبل أن نفحص هل بقيت خلايا: خطأ `IndexOutOfRangeException`.", "نكتب حلقة تتوقّف عندما تنتهي إحدى المصفوفتين، وننسى ما بقي في الأخرى."],
        }),
        EXERCISE({
          level: "متوسط", title: "إدخال قيمة في مكانها",
          ask: "المصفوفة مرتّبة تصاعديًا. اكتب عملية تعيد مصفوفة جديدة فيها كل القيم ومعها `x`، وتبقى مرتّبة. مثال: إدخال 6 إلى `{2, 5, 9}` يعطي `{2, 5, 6, 9}`.",
          signature: "public static int[] InsertSorted(int[] A, int x)",
          input: "مصفوفة مرتّبة تصاعديًا، قد تكون فارغة، والقيمة `x`", output: "مصفوفة جديدة مرتّبة أطول بخلية واحدة", keep: true,
          hints: ["أي قيم تبقى في الرقم نفسه؟ وأي قيم تنتقل خلية واحدة؟", "انسخ ما هو أصغر من `x`، ثم ضع `x`، ثم انسخ الباقي. إلى أي خلية؟"],
          steps: ["نبني `B` أطول بواحد.", "ننسخ القيم الأصغر من `x` في الأرقام نفسها.", "نضع `x` في المكان الذي وصلنا إليه.", "ننسخ بقية القيم: كل قيمة من الخلية `i` إلى الخلية `i + 1`."],
          code: INSERT_SORTED, trace: { run: arr([2, 5, 9]) + "\nConsole.Write(Show(InsertSorted(A, 6)));", lib: SHOW, given: "المصفوفة `A = {2, 5, 9}` و `x = 6`." }, lib: SHOW,
          efficiency: "`O(n)`: الحلقتان معًا تنسخان كل قيمة مرة واحدة. حلقتان متتاليتان نجمعهما، ولا نضربهما.",
          tests: [{ given: "مصفوفة فارغة، `x = 4`", run: arr([]) + "\nConsole.Write(Show(InsertSorted(A, 4)));", out: "{4}" }, { given: "أصغر من كل القيم: 1 إلى `{2, 5}`", run: arr([2, 5]) + "\nConsole.Write(Show(InsertSorted(A, 1)));", out: "{1, 2, 5}" }, { given: "أكبر من كل القيم: 8 إلى `{2, 5}`", run: arr([2, 5]) + "\nConsole.Write(Show(InsertSorted(A, 8)));", out: "{2, 5, 8}" }, { given: "القيمة موجودة: 5 إلى `{2, 5}`", run: arr([2, 5]) + "\nConsole.Write(Show(InsertSorted(A, 5)));", out: "{2, 5, 5}" }],
          mistakes: ["نكتب الشرط `A[i] < x && i < A.Length`: نقرأ الخلية قبل فحص الرقم، ونحصل على خطأ عندما تكون `x` الأكبر.", "نضع `x` في النهاية ثم نرتّب كل المصفوفة: الجواب صحيح، لكن النجاعة أسوأ."],
        }),
        EXERCISE({
          level: "متوسط", title: "حذف كل ظهور لقيمة",
          ask: "اكتب عملية تعيد مصفوفة جديدة بلا القيمة `k`. بقية القيم تبقى بترتيبها. طول المصفوفة الجديدة يساوي عدد القيم التي بقيت تمامًا.",
          signature: "public static int[] Without(int[] A, int k)",
          input: "مصفوفة أعداد صحيحة `A`، قد تكون فارغة، والقيمة `k`", output: "مصفوفة جديدة بلا القيمة `k`", keep: true,
          hints: ["لا نستطيع أن نبني المصفوفة قبل أن نعرف طولها. كيف نعرفه؟", "في المرور الثاني يتقدّم إندكسان، لكن ليس بالسرعة نفسها."],
          steps: ["مرور أول: نعدّ القيم التي تختلف عن `k`.", "نبني `B` بهذا الطول.", "مرور ثانٍ: ننسخ كل قيمة تختلف عن `k` إلى الخلية `next`، ونتقدّم بـ `next` بعد النسخ فقط."],
          code: WITHOUT, trace: { run: arr([3, 7, 3]) + "\nConsole.Write(Show(Without(A, 3)));", lib: SHOW, given: "المصفوفة `A = {3, 7, 3}` و `k = 3`." }, lib: SHOW,
          efficiency: "`O(n)`: مروران متتاليان، أي نحو `2n` دورة. الذاكرة الإضافية `O(n)` على الأكثر.",
          tests: [{ given: "مصفوفة فارغة", run: arr([]) + "\nConsole.Write(Show(Without(A, 3)));", out: "{}" }, { given: "كل القيم تُحذف: `{3, 3}`", run: arr([3, 3]) + "\nConsole.Write(Show(Without(A, 3)));", out: "{}" }, { given: "القيمة غير موجودة: 3 في `{1, 2}`", run: arr([1, 2]) + "\nConsole.Write(Show(Without(A, 3)));", out: "{1, 2}" }],
          mistakes: ["نبني `B` بطول `A.Length`: تبقى في النهاية أصفار زائدة، ولا نعرف هل هي قيم حقيقية.", "نكتب `B[i] = A[i]` بدل `B[next] = A[i]`: المصفوفة `B` أقصر من `A`، فيتوقّف البرنامج بالخطأ `IndexOutOfRangeException`. مثال: `{7, 3, 8}` و `k = 3`.", "عند كل حذف ننقل كل ما بعد الخلية: الحل صحيح، لكن نجاعته `O(n²)` إذا كثر الحذف."],
        }),
      ),
    },
    {
      num: 93, title: "متقدّم ومستوى البجروت",
      objective: "أن تعدّل بحثًا ثنائيًا، وأن تحسّن حلًّا معطى وتعلّل التحسين.",
      keywords: ["بنك التمارين", "بحث ثنائي", "تحسين", "مستوى البجروت", "عدّ الخطوات"],
      blocks: [
        XP("أسئلة «مستوى البجروت» كتبناها بأسلوب أسئلة الامتحان. هي **ليست** أسئلة رسمية."),
        ...BANK(
          EXERCISE({
            level: "متقدّم", title: "أول ظهور في مصفوفة مرتّبة",
            ask: "المصفوفة مرتّبة تصاعديًا وقد تتكرّر فيها القيم. اكتب عملية تعيد رقم **أول** خلية فيها `k`، أو `-1`، بنجاعة `O(log n)`. مثال: للقيمة 5 في `{2, 5, 5, 5, 9}` نعيد 1.",
            signature: "public static int FirstIndexOf(int[] A, int k)",
            input: "مصفوفة مرتّبة تصاعديًا، قد تكون فارغة، والقيمة `k`", output: "رقم أول خلية فيها `k`، أو `-1`", keep: true,
            hints: ["البحث الثنائي وجد `k` في الخلية الوسطى. هل يمكن أن يوجد ظهور أسبق؟ في أي نصف؟", "لا تتوقّف عندما تجد القيمة. احفظ رقمها وأكمل البحث.", "بعد أن تحفظ الرقم أكمل في النصف الأيسر، كما لو كانت القيمة الوسطى كبيرة."],
            steps: ["بحث ثنائي عادي، ومعه متغيّر `found` يبدأ من `-1`.", "إذا كانت القيمة الوسطى أصغر من `k` نكمل في النصف الأيمن.", "وإلا: إذا كانت تساوي `k` نحفظ `mid` في `found`. في الحالتين نكمل في النصف الأيسر.", "كل رقم نحفظه أصغر من السابق، فالأخير هو أول ظهور."],
            code: FIRST_INDEX, trace: { run: onA([2, 5, 5, 5, 9], "FirstIndexOf(A, 5)"), given: "المصفوفة `A = {2, 5, 5, 5, 9}` و `k = 5`." },
            efficiency: "`O(log n)`: في كل دورة نترك نصف المجال، وُجدت القيمة أم لم توجد.",
            tests: [test("مصفوفة فارغة", [], "FirstIndexOf(A, 5)", "-1"), test("كل القيم متساوية `{5, 5, 5, 5}`", [5, 5, 5, 5], "FirstIndexOf(A, 5)", "0"), test("القيمة غير موجودة: 4 في `{2, 5, 9}`", [2, 5, 9], "FirstIndexOf(A, 4)", "-1"), test("في الخلية الأخيرة: 9 في `{2, 5, 9}`", [2, 5, 9], "FirstIndexOf(A, 9)", "2")],
            mistakes: ["نتوقّف عند أول تساوٍ: نجد ظهورًا ما، وليس الأول بالضرورة.", "نجد القيمة ثم نرجع خلية خلية إلى الوراء: إذا كانت كل القيم متساوية نمرّ على نصف المصفوفة، والنجاعة `O(n)`."],
          }),
          EXERCISE({
            level: "متقدّم", title: "أكبر مجموع لخلايا متجاورة",
            ask: "اكتب عملية تعيد أكبر مجموع لـ `k` خلايا متجاورة، بنجاعة `O(n)`. مثال: في `{4, 1, 7, 3, 2}` مع `k = 2` أكبر مجموع هو `7 + 3 = 10`.",
            signature: "public static int BestWindow(int[] A, int k)",
            input: "مصفوفة أعداد صحيحة طولها `n`، وعدد `k` حيث `1 <= k <= n`", output: "أكبر مجموع لـ `k` خلايا متجاورة", keep: true,
            hints: ["قارن المجموع `4 + 1 + 7` بالمجموع `1 + 7 + 3`. أي قيمة خرجت وأي قيمة دخلت؟", "هل نحتاج إلى جمع `k` قيم من جديد كل مرة؟"],
            steps: ["نحسب مجموع أول `k` خلايا، وهو أكبر مجموع حتى الآن.", "ننتقل خلية واحدة: نضيف القيمة الجديدة `A[i]` ونطرح القيمة التي خرجت `A[i - k]`.", "بعد كل انتقال نقارن المجموع بأكبر مجموع."],
            code: BEST_WINDOW, trace: { run: onA([4, 1, 7, 3, 2], "BestWindow(A, 2)"), given: "المصفوفة `A = {4, 1, 7, 3, 2}` و `k = 2`." },
            efficiency: "`O(n)`: الحلقة الأولى `k` دورة والثانية `n - k`، والمجموع `n` دورة. الحل الذي يجمع `k` قيم من جديد لكل بداية يحتاج إلى نحو `n · k` خطوة.",
            tests: [test("`k` يساوي الطول: `{2, 3}` و `k = 2`", [2, 3], "BestWindow(A, 2)", "5"), test("`k = 1`: أكبر قيمة في `{4, 9, 1}`", [4, 9, 1], "BestWindow(A, 1)", "9"), test("كل القيم سالبة: `{-4, -1, -3}` و `k = 2`", [-4, -1, -3], "BestWindow(A, 2)", "-4")],
            mistakes: ["نبدأ `best = 0`: الجواب خاطئ عندما تكون كل المجاميع سالبة.", "نطرح `A[i - k + 1]`: هذه الخلية ما زالت داخل المجموعة."],
          }),
          EXERCISE({
            level: "مستوى البجروت", title: "الرقم الأكثر ظهورًا",
            ask: "في المصفوفة `A` أرقام من 0 إلى 9 فقط. العملية المعطاة `MostCommonSlow` تعيد الرقم الأكثر ظهورًا. إذا تساوى رقمان في عدد الظهور تعيد الأصغر بينهما. (أ) ما درجة نجاعة العملية المعطاة؟ علّل. (ب) اكتب عملية `MostCommon` تنفّذ المهمّة نفسها بنجاعة `O(n)`. (ج) كم ذاكرة إضافية يحتاج حلّك؟ علّل.",
            signature: COMMON_SLOW + "\n\n// العملية المطلوبة\npublic static int MostCommon(int[] A)",
            input: "مصفوفة طولها `n >= 1`، وكل قيمة فيها من 0 إلى 9", output: "الرقم الأكثر ظهورًا، والأصغر عند التساوي", keep: true,
            hints: ["في البند (أ): كم مرة تدور الحلقة الداخلية لكل دورة من الخارجية؟", "كم رقمًا مختلفًا يمكن أن يظهر؟ هل نحتاج إلى عدّ الرقم نفسه مرات كثيرة؟", "استعمل مصفوفة عدّادات: الخلية رقم `d` تحفظ كم مرة ظهر الرقم `d`."],
            steps: ["(أ) `O(n²)`: حلقتان متداخلتان، وكل واحدة تدور `n` مرة.", "(ب) نبني مصفوفة `count` من 10 خلايا، كلها 0 في البداية.", "(ب) مرور واحد على `A`: القيمة `A[i]` هي رقم الخلية التي نزيدها بواحد.", "(ب) نبحث في `count` عن أكبر عدّاد. نستعمل `>` وليس `>=`، حتى يبقى الرقم الأصغر عند التساوي.", "(ج) `O(1)`: مصفوفة العدّادات طولها 10 دائمًا، ولا تكبر مع `n`."],
            answer: "(أ) `O(n²)`. (ج) `O(1)`.",
            code: COMMON_FAST, trace: { run: onA([7, 2, 7], "MostCommon(A)"), given: "المصفوفة `A = {7, 2, 7}`." },
            checklist: ["التعليل في البند (أ) يذكر عدد دورات كل حلقة.", "الحلقة الثانية ليست داخل الأولى.", "في البند (ج) نقول لماذا 10 خلايا عدد ثابت."],
            efficiency: "`O(n)`: مرور واحد على المصفوفة، ثم 9 مقارنات دائمًا: نحو `n + 9`، والعدد 9 ثابت.",
            tests: [test("قيمة واحدة `{0}`", [0], "MostCommon(A)", "0"), test("تساوٍ بين 8 و 3: `{8, 3, 3, 8}`", [8, 3, 3, 8], "MostCommon(A)", "3"), test("كل القيم متساوية `{9, 9}`", [9, 9], "MostCommon(A)", "9")],
            mistakes: ["نعيد `count[best]`: هذا عدد مرات الظهور، لا الرقم.", "نستعمل الحل لقيم خارج المجال من 0 إلى 9: رقم الخلية غير موجود في `count`.", "نضع حلقة العدّ داخل حلقة على الأرقام العشرة. النجاعة ما زالت `O(n)`، لكننا نمرّ على المصفوفة 10 مرات بلا حاجة."],
            alternative: { why: "العملية المعطاة تعطي الجواب نفسه وتعمل لأي أعداد صحيحة، لكن ثمنها `O(n²)`.", code: COMMON_SLOW, run: onA([8, 3, 3, 8], "MostCommonSlow(A)"), out: "3" },
          }),
        ),
        XH("مستوى البجروت — تحليل: كم خطوة؟", 3),
        XP("اقرأ العملية `Puzzle`، ثم أجب عن الأسئلة الثلاثة. في الحلقة الداخلية قسمة أعداد صحيحة."),
        XCS(PUZZLE),
        proved(SHORT("ماذا تعيد `Puzzle(8)`؟", "13", "عدد دورات الداخلية لقيم `i` من 1 إلى 8: `0 + 1 + 1 + 2 + 2 + 2 + 2 + 3 = 13`.", { hints: ["احسب أولًا عدد دورات الحلقة الداخلية عندما `i = 8`.", "كم دورة عندما `i = 5`؟ القيم هي 5 ثم 2 ثم 1."] }), { code: PUZZLE, run: "Console.Write(Puzzle(8));", out: "13" }),
        MC("ما درجة نجاعة `Puzzle`؟", ["`O(n)`", "`O(n²)`", "`O(log n)`", "*`O(n log n)`"], "الحلقة الخارجية تدور `n` مرة، والداخلية نحو `log i` مرة، أي `log n` على الأكثر. ولنصف قيم `i` على الأقل يكون العدد قريبًا من `log n`، فلا تنزل الدرجة إلى `O(n)`. الداخلية تنصّف ولا تنقص بواحد، لذلك ليست `O(n²)`."),
        MC("غيّرنا الحلقة الداخلية إلى `for (int j = 1; j <= 3; j++)`. ما درجة النجاعة الآن؟", ["*`O(n)`", "`O(n log n)`", "`O(1)`", "`O(n³)`"], "الحلقة الداخلية تدور 3 مرات دائمًا، فعدد الخطوات `3n`. نحذف الثابت 3 وتبقى `O(n)`. الداخلية وحدها `O(1)`، لكنها تتكرّر `n` مرة. ولا توجد ثلاث حلقات متداخلة، فليست `O(n³)`، ولا تنصيف، فليست `O(n log n)`."),
      ],
    },
  ] } },
];
