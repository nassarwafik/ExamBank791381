// RT1 — «محرّر زمن التشغيل»: the ready TEMPLATES — the examples of the chapter «تحليل نجاعة الألغوريثمات» (book p. 61–87, as
// printed: Print, LinearSearch, Sum, the 2-D Sum, the nested loop, Bubble_Sort, the halving, MergeSort + Merge) and, from the teacher,
// one more example for every order of growth, the traps the chapter warns about, and the book's own classes (Node, Stack, Queue,
// BinNode). Pure data, in the tool's own lazy chunk; a test proves the order of every template.
import { iso, type EditorTemplate } from "../webLabTemplates/types";

const t = (id: string, group: string, title: string, note: string, text: string): EditorTemplate =>
  ({ id, group, title: iso(title), note: iso(note), text: text.trim() + "\n" });

const G_BOOK = "أمثلة الكتاب";
const G_CONST = "ثابتة O(1)";
const G_LOG = "لوغاريثمية O(log n) وجذرية O(√n)";
const G_LIN = "خطية O(n)";
const G_NLOG = "خطية لوغاريثمية O(n log n)";
const G_POLY = "تربيعية O(n²) وتكعيبية O(n³)";
const G_EXP = "أُسّية O(2ⁿ)";
const G_TRAP = "انتبه: أفخاخ شائعة";
const G_DS = "مباني المعطيات";

export const RUNTIME_TEMPLATES: readonly EditorTemplate[] = [
  // ── the book's examples, as printed ──────────────────────────────────────────────────────────────────────────────────
  t("print", G_BOOK, "`Print` — عدّ العمليات (ص 63)", "الكتاب: `T(n) = 4n + 2` ⇐ `O(n)`", `
public static void Print(int n)
{
    for (int i = 1; i <= n; i = i + 1)
        Console.WriteLine(i);
}`),
  t("linear-search", G_BOOK, "`LinearSearch` — أسوأ حالة وأحسن حالة (ص 66)", "الكتاب: أسوأ حالة `T(n) = 5n + 4`", `
public static int LinearSearch(int[] A, int k)
{
    int n = A.Length;
    for (int i = 0; i < n; i++)
        if (A[i] == k) return i;
    return -1;
}`),
  t("sum-1000", G_BOOK, "`Sum` من 1 إلى 1000 (ص 67)", "الكتاب: `T(n) = 5004` ⇐ `O(1)`", `
public static int Sum()
{
    int s = 0;
    for (int i = 1; i <= 1000; i++)
        s += i;
    return s;
}`),
  t("sum-2d", G_BOOK, "`Sum` لمصفوفة ثنائية مربّعة (ص 68)", "الكتاب: `6n² + 5n + 6` ⇐ `O(n²)`", `
public static int Sum(int[,] M)
{
    int n = M.GetLength(0);
    int s = 0;
    for (int Row = 0; Row < n; Row++)
        for (int Col = 0; Col < n; Col++) s += M[Row, Col];
    return s;
}`),
  t("nested", G_BOOK, "حلقة داخلية حتى `i` (ص 69)", "متوالية حسابية ⇐ `O(n²)`؛ الكتاب لم يعدّ عمليات الحلقة الخارجية نفسها", `
int x = 1;
for (int i = 1; i <= n; i++) // الحلقة الخارجيّة
{
    for (int j = 1; j <= i; j++)
        x = x * j;
    Console.WriteLine(x);
}`),
  t("bubble", G_BOOK, "`Bubble_Sort` — ترتيب الفقاعات (ص 70)", "حلقتان متداخلتان ⇐ `O(n²)`", `
public static void Bubble_Sort(int[] A)
{
    for (int i = A.Length - 1; i >= 0; i--)
    {
        for (int j = 1; j <= i; j++)
        {
            if (A[j - 1] > A[j])
            {
                int Temp = A[j - 1];
                A[j - 1] = A[j];
                A[j] = Temp;
            }
        }
    }
}`),
  t("halving", G_BOOK, "التنصيف `L = L / 2` (ص 72)", "عدد الدورات `log₂n` ⇐ `O(log n)`", `
int L = n;
while (L != 1)
{
    L = L / 2;
}`),
  t("merge-sort", G_BOOK, "`MergeSort` و `Merge` — الترتيب بالدمج (ص 74)", "`T(n) = 2T(n/2) + O(n)` ⇐ `O(n log n)`", `
public static void MergeSort(int[] A, int s, int e)
{
    if (s >= e)
        return;
    int m = (s + e) / 2;
    MergeSort(A, s, m);
    MergeSort(A, m + 1, e);
    Merge(A, s, m, e);
}

public static void Merge(int[] A, int s, int m, int e)
{
    int n1 = m - s + 1;
    int n2 = e - m;
    int[] L = new int[n1];
    int[] R = new int[n2];
    int i = 0, j = 0;
    for (i = 0; i < n1; ++i) L[i] = A[s + i];
    for (j = 0; j < n2; ++j) R[j] = A[m + 1 + j];
    i = 0; j = 0;
    int k = s;
    while (i < n1 && j < n2)
    {
        if (L[i] <= R[j])
        {
            A[k] = L[i]; i++;
        }
        else
        {
            A[k] = R[j]; j++;
        }
        k++;
    }
    while (i < n1)
    {
        A[k] = L[i]; i++; k++;
    }
    while (j < n2)
    {
        A[k] = R[j]; j++; k++;
    }
}`),

  // ── one more example for each order ─────────────────────────────────────────────────────────────────────────────────
  t("gauss", G_CONST, "مجموع 1 … n بطريقة جاوس", "صيغة واحدة بدل حلقة: تحسين من `O(n)` إلى `O(1)`", `
public static int SumGauss(int n)
{
    return n * (n + 1) / 2;
}`),
  t("middle", G_CONST, "أوّل خلية وآخر خلية والوسطى", "عدد ثابت من العمليات مهما طالت المصفوفة", `
public static int Ends(int[] A)
{
    int n = A.Length;
    int s = A[0] + A[n - 1];
    s = s + A[n / 2];
    return s;
}`),
  t("binary-search", G_LOG, "البحث الثنائي `BinarySearch`", "في كل دورة نرمي نصف المجال", `
public static int BinarySearch(int[] A, int k)
{
    int low = 0, high = A.Length - 1;
    while (low <= high)
    {
        int mid = (low + high) / 2;
        if (A[mid] == k) return mid;
        if (A[mid] < k) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
}`),
  t("doubling", G_LOG, "عدّاد يتضاعف `i = i * 2`", "التضاعف مثل التنصيف: `log₂n` دورة", `
int count = 0;
for (int i = 1; i < n; i = i * 2)
    count++;
Console.WriteLine(count);`),
  t("digits", G_LOG, "عدد منازل العدد", "القسمة على 10 في كل دورة ⇐ `log₁₀n` دورة، أي `O(log n)`", `
public static int Digits(int n)
{
    int c = 0;
    while (n > 0)
    {
        n = n / 10;
        c++;
    }
    return c;
}`),
  t("binary-search-rec", G_LOG, "البحث الثنائي التراجعي", "`T(n) = T(n/2) + c` ⇐ `O(log n)`", `
public static int Search(int[] A, int k, int low, int high)
{
    if (low > high) return -1;
    int mid = (low + high) / 2;
    if (A[mid] == k) return mid;
    if (A[mid] < k) return Search(A, k, mid + 1, high);
    return Search(A, k, low, mid - 1);
}`),
  t("sqrt", G_LOG, "حتى `i * i <= n` — الجذر", "الشرط `i * i <= n` يوقف الحلقة عند `√n`", `
public static int IntSqrt(int n)
{
    int i = 1;
    while (i * i <= n)
        i++;
    return i - 1;
}`),
  t("max", G_LIN, "أكبر قيمة في مصفوفة", "مرور واحد على المصفوفة", `
public static int Max(int[] A)
{
    int max = A[0];
    for (int i = 1; i < A.Length; i++)
        if (A[i] > max)
            max = A[i];
    return max;
}`),
  t("reverse", G_LIN, "قلب مصفوفة حتى المنتصف", "`n/2` دورة — والثابت ½ يُحذف: `O(n)`", `
public static void Reverse(int[] A)
{
    int n = A.Length;
    for (int i = 0; i < n / 2; i++)
    {
        int t = A[i];
        A[i] = A[n - 1 - i];
        A[n - 1 - i] = t;
    }
}`),
  t("sum-rec", G_LIN, "مجموع تراجعي `Sum(n)`", "`T(n) = T(n − 1) + c` ⇐ `O(n)`", `
public static int Sum(int n)
{
    if (n == 0)
        return 0;
    return n + Sum(n - 1);
}`),
  t("fib-iter", G_LIN, "فيبوناتشي بحلقة (تحسين النجاعة)", "نحفظ آخر عددين بدل التراجعية المضاعفة", `
public static int Fib(int n)
{
    int a = 0, b = 1;
    for (int i = 0; i < n; i++)
    {
        int c = a + b;
        a = b;
        b = c;
    }
    return a;
}`),
  t("nlogn", G_NLOG, "حلقة خطية وداخلها حلقة تتضاعف", "`n` مرة × `log₂n` مرة", `
int s = 0;
for (int i = 0; i < n; i++)
    for (int j = 1; j < n; j = j * 2)
        s++;`),
  t("selection", G_POLY, "الترتيب بالاختيار `SelectionSort`", "في كل دورة نبحث عن الأصغر في الباقي", `
public static void SelectionSort(int[] A)
{
    for (int i = 0; i < A.Length - 1; i++)
    {
        int min = i;
        for (int j = i + 1; j < A.Length; j++)
            if (A[j] < A[min])
                min = j;
        int t = A[i];
        A[i] = A[min];
        A[min] = t;
    }
}`),
  t("pairs", G_POLY, "كل زوج مرة واحدة `j > i`", "`n(n − 1)/2` مقارنة ⇐ `O(n²)`", `
public static int CountEqualPairs(int[] A)
{
    int c = 0;
    for (int i = 0; i < A.Length; i++)
        for (int j = i + 1; j < A.Length; j++)
            if (A[i] == A[j])
                c++;
    return c;
}`),
  t("cubic", G_POLY, "ثلاث حلقات متداخلة", "`n × n × n` ⇐ `O(n³)`", `
int c = 0;
for (int i = 0; i < n; i++)
    for (int j = 0; j < n; j++)
        for (int k = 0; k < n; k++)
            c++;`),
  t("fib-rec", G_EXP, "فيبوناتشي التراجعي", "استدعاءان في كل استدعاء ⇐ نموّ أُسّي", `
public static int Fib(int n)
{
    if (n <= 1)
        return n;
    return Fib(n - 1) + Fib(n - 2);
}`),
  t("hanoi", G_EXP, "أبراج هانوي", "`T(n) = 2T(n − 1) + c` ⇐ `2ⁿ − 1` نقلة", `
public static void Hanoi(int n, char from, char to, char via)
{
    if (n == 0)
        return;
    Hanoi(n - 1, from, via, to);
    Console.WriteLine(from + " -> " + to);
    Hanoi(n - 1, via, to, from);
}`),

  // ── traps the chapter warns about ───────────────────────────────────────────────────────────────────────────────────
  t("sequential", G_TRAP, "حلقتان متتاليتان (ليستا متداخلتين)", "`n + n = 2n` ⇐ `O(n)` وليس `O(n²)`", `
int s = 0;
for (int i = 0; i < n; i++)
    s += i;
for (int j = 0; j < n; j++)
    s -= j;`),
  t("fixed-inner", G_TRAP, "حلقة داخلية تدور 10 مرات دائمًا", "`10n` ⇐ `O(n)`: الحلقة الثابتة لا ترفع الدرجة", `
int s = 0;
for (int i = 0; i < n; i++)
    for (int j = 0; j < 10; j++)
        s++;`),
  t("fixed-outer", G_TRAP, "حلقة تدور 1000 مرة مهما كان n", "لا تتعلّق بـ n ⇐ `O(1)` لا `O(1000)`", `
int s = 0;
for (int i = 0; i < 1000; i++)
    s = s + i;
Console.WriteLine(s + n);`),
  t("early-exit", G_TRAP, "خروج مبكر من حلقتين", "الحالة الأسوأ `O(n²)`، والأحسن `O(1)`", `
public static bool HasDuplicate(int[] A)
{
    for (int i = 0; i < A.Length; i++)
        for (int j = i + 1; j < A.Length; j++)
            if (A[i] == A[j])
                return true;
    return false;
}`),

  // ── the book's classes ──────────────────────────────────────────────────────────────────────────────────────────────
  t("chain-length", G_DS, "طول سلسلة خلايا `Node<int>`", "تمشيط السلسلة حتى `null` ⇐ `O(n)`", `
public static int Length(Node<int> lst)
{
    int c = 0;
    Node<int> p = lst;
    while (p != null)
    {
        c++;
        p = p.GetNext();
    }
    return c;
}`),
  t("stack-count", G_DS, "عدد عناصر راصّة `Stack<int>` (دون إتلافها)", "نفرّغها في راصّة مساعدة ثم نعيدها ⇐ `O(n)`", `
public static int Count(Stack<int> s)
{
    Stack<int> temp = new Stack<int>();
    int c = 0;
    while (!s.IsEmpty())
    {
        temp.Push(s.Pop());
        c++;
    }
    while (!temp.IsEmpty())
        s.Push(temp.Pop());
    return c;
}`),
  t("queue-sum", G_DS, "مجموع دور `Queue<int>` (دون إتلافه)", "نمرّ على كل عنصر مرّتين ⇐ `O(n)`", `
public static int Sum(Queue<int> q)
{
    Queue<int> temp = new Queue<int>();
    int s = 0;
    while (!q.IsEmpty())
    {
        int x = q.Remove();
        s += x;
        temp.Insert(x);
    }
    while (!temp.IsEmpty())
        q.Insert(temp.Remove());
    return s;
}`),
  t("tree-count", G_DS, "عدد عقد شجرة ثنائية `BinNode<int>`", "`T(n) = 2T(n/2) + c` ⇐ `O(n)`: كل عقدة مرة واحدة", `
public static int Count(BinNode<int> t)
{
    if (t == null)
        return 0;
    return 1 + Count(t.GetLeft()) + Count(t.GetRight());
}`),
  t("bst-search", G_DS, "البحث في شجرة بحث ثنائية", "متوازنة: `O(log n)`؛ اختر «منحازة» في الافتراضات لترى `O(n)`", `
public static bool Exists(BinNode<int> t, int x)
{
    while (t != null)
    {
        if (t.GetValue() == x)
            return true;
        if (x < t.GetValue())
            t = t.GetLeft();
        else
            t = t.GetRight();
    }
    return false;
}`),
];

/** The first program the editor shows (the book's first example). */
export const RUNTIME_FIRST = RUNTIME_TEMPLATES[0].text;
