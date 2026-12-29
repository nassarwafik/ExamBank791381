// CS4 (docs/enterprise-cs4-bagrut-899371b.md) — the PROOFS of the trace tables of extra/<exam>.mjs: for each table, the exam's own code with one more line that prints a
// row of the table (values separated by «|»). scripts/prove-bagrut-csharp.mjs runs it and compares every cell, the given ones and the keys. Never served.
const main = body => "using System;\nclass Program\n{\nstatic void Main()\n{\n" + body + "\n}\n}\n";
const row = (...cells) => "Console.WriteLine(" + cells.join(" + \"|\" + ") + ");";

export default {
  m01: { "l02-p01": main(`int[] arr = {30, 141, 324, 623, 8004};
for (int i = 0; i < arr.Length; i++)
{
    int num = arr[i] / 10;
    int digit = num % 10;
    ${row("i", "arr[i]", "num", "digit", "(digit == i)")}
}`) },
  m02: { "l02-p01": main(`int[] arr = {3, 4, -8, 10, -6};
int y = 0, x = arr[0];
for (int i = 0; i < arr.Length; i++)
{
    y += arr[i];
    int first = y;
    x = Math.Max(x, y);
    y = Math.Max(y, 0);
    ${row("i", "arr[i]", "first", "x")}
}`) },
  m03: { "l02-p01": main(`int[] arr = {3, 4, 9, 6, 8};
int sum = arr[0];
for (int i = 1; i < arr.Length; i++)
{
    int old = arr[i];
    arr[i] = arr[i] - sum;
    sum += arr[i];
    ${row("i", "old", "arr[i]", "sum")}
}`) },
  m04: { "l02-p01": main(`int[] arr = {4, 3, 0, 5}, flag = {1, 0, 1, 1};
int d = 1;
for (int i = 0; i < arr.Length; i++)
{
    ${row("i", "arr[i]", "flag[i]", "d", "(flag[i] == 1)")}
    d = d * 10;
}`) },
  m05: { "l02-p02": main(`int[] arr = {3, 1, 5, 12, 2, 11};
int num1 = arr[0], num2 = arr[0];
for (int i = 1; i < arr.Length; i++)
{
    bool more = arr[i] > num1, less = arr[i] < num2;
    if (arr[i] > num1)
        num1 = arr[i];
    if (arr[i] < num2)
        num2 = arr[i];
    ${row("i", "arr[i]", "more", "less", "num1", "num2")}
}`) },
  m06: { "l02-p01": main(`int[] a = {2, 8, 8, 8, 12, 24}, b = new int[8];
int count = 0;
for (int i = 0; i < a.Length - 1; i++)
{
    if (a[i] == a[i + 1])
    {
        b[count] = a[i];
        count++;
    }
    ${row("i", "a[i]", "a[i + 1]", "(a[i] == a[i + 1])", "count")}
}`) },
  m07: { "l02-p01": main(`int num = 19;
while (num > 7)
{
    Console.Write(num + "|" + (num > 7) + "|");
    num = num - 7;
    Console.WriteLine(num);
}
Console.WriteLine(num + "|" + (num > 7) + "|—");`) },
  m08: { "l02-p01": main(`int[] a = {2, 4, 3, 5, 6};
int p = 0, q = a.Length - 1, count = 0;
while (p < q)
{
    Console.Write(p + "|" + q + "|" + a[p] + "|" + a[q] + "|" + (a[p] % 2 == 0) + "|");
    if (a[p] % 2 == 0)
    {
        a[p] = a[p] + a[q];
        count++;
        p++;
    }
    else
    {
        a[q] = a[q] - a[p];
        q--;
    }
    Console.WriteLine(count);
}`) },
  m09: { "l02-p01": main(`int[] arr = {3, 8, 5, 5, 6};
int sum = 0, k = 0;
for (int i = 1; i < arr.Length; i++)
{
    if (arr[i] > arr[i - 1])
        sum = sum + arr[i];
    else
        sum = sum - arr[i - 1];
    if (sum % 2 == 0)
        k++;
    ${row("i", "arr[i - 1]", "arr[i]", "(arr[i] > arr[i - 1])", "sum", "k")}
}`), "l02-p03": main(`string s = "b7x19", t = "";
int count = 0;
for (int i = 0; i < s.Length; i++)
{
    char c = s[i];
    if (c >= '0' && c <= '9')
        count = count + (c - '0');
    else
    {
        if (count > 0)
        {
            t = t + count;
            count = 0;
        }
        t = t + c;
    }
    Console.WriteLine(i + "|" + c + "|" + count + "|\\"" + t + "\\"");
}`) },
  m10: { "l02-p01": main(`int[] a = {3, 2, 8, 5};
int k = 0, sum = 0;
for (int i = 0; i < a.Length; i++)
{
    int old = a[i];
    if (a[i] % 2 == 0)
    {
        k = k + a[i] / 2;
        a[i] = a[i] + k;
    }
    else
    {
        sum = sum + a[i];
        a[i] = sum - k;
    }
    ${row("i", "old", "k", "sum", "a[i]")}
}`), "l02-p03": main(`int[] arr = {4, 0, 6, 0, 1};
int pos = 0;
for (int i = 0; i < arr.Length; i++)
{
    int value = arr[i];
    string write = "-";
    if (arr[i] != 0)
    {
        arr[pos] = arr[i];
        write = "arr[" + pos + "] = " + arr[pos];
        pos++;
    }
    ${row("i", "value", "(value != 0)", "write", "pos")}
}`) },
};
