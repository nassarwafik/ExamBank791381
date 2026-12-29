// BGB-D1 — «9899271 امتحانات بجروت مبنى المعطيات»: امتحان موعد بديل صيف 2026 (علم الحاسوب، نموذج 899271، الترجمة إلى العربية)،
// الفصل الأوّل.
//
// The exam's words and listings are transcribed from the owner's PDF «899271-2026.pdf» (origin "book"); the exam lets a student write in
// Java or C#, this book is C# only (the C# names of the methods, the C# half of every listing). The drawings of a chain / a queue are
// written as the order of their values (head first), the drawing of the binary tree as a table (node, left child, right child). Every
// check, worked solution and worked program was written for this book (origin "teacher-enrichment"); every program was compiled and run
// WITH the classes of مبنى المعطيات (scripts/prove-bagrut-csharp.mjs 9899271) and prints what its `expect` says.
import { STEM, TABLE, CS, MC, TF, INPUT, NOTE, HEAD, SOLUTION, Q } from "../dsl.mjs";
import { ABOUT, TRY } from "./common.mjs";

export default {
  n: 3,
  title: "بجروت موعد بديل صيف 2026",
  short: "موعد بديل 2026",
  description: "امتحان البجروت، موعد بديل صيف 2026 (نموذج 899271)، الفصل الأوّل — مبنى المعطيات: الأسئلة 1–3. لكل سؤال أسئلة فحص فورية وبرنامج حلّ كامل تجرّبه في محرّر `C#`.",
  pdf: "899271-2026.pdf",
  lessons: [
    {
      title: "عن الامتحان",
      pages: [
        Q("مبنى الامتحان وطريقة العمل", 1, [
          STEM("**بجروت، موعد بديل صيف 2026 · علم الحاسوب · نموذج 899271.** مدّة الامتحان: ثلاث ساعات ونصف. في الامتحان فصلان، ويجب اختيار ما مجموعه **أربعة أسئلة** من ستّة أسئلة (لكل سؤال 27 درجة؛ الطالب الذي جمع أكثر من 100 درجة يحصل على 100):"),
          TABLE(["الفصل", "الأسئلة", "ما فيه"], [
            ["الفصل الأوّل", "1–3", "مبنى المعطيات: سلسلة الحلقات (القائمة المرتبطة)، الفئات والدَّوْر، الشجرة الثنائيّة"],
            ["الفصل الثاني", "4–12", "ثلاثة مسارات: ألغوريثمات (4–6)، موديلات حسابيّة (7–9)، برمجة موجّهة كائنات بلغة Java وبلغة `C#` (10–12)؛ يُجاب عن أسئلة من مسار واحد فقط"],
          ]),
          STEM("البرامج تُكتب بلغة واحدة فقط: Java أو C#. في كل سؤال يُطلب فيه تطبيق، يمكن استعمال عمليّات الفئات: دَوْر وراصّة وشجرة بيناريّة وحلقة، بدون تطبيقها. إذا استُعملت عمليّات إضافيّة، يجب تطبيقها."),
          ...ABOUT,
        ]),
      ],
    },
    {
      title: "الفصل الأوّل",
      pages: [
        Q("السؤال 1 — قائمة الأرقام وأكبر عدد", 2, [
          STEM("معطاة الفئة `DigitCount`، ولها صفتان:"),
          TABLE(["الصفة", "الشرح"], [
            ["`private int digit;`", "قيمة الرقم `(0-9)`"],
            ["`private int count;`", "عدد مرّات ظهور الرقم"],
          ], { ltr: [0] }),
          STEM("افترِضوا أنّه توجد عمليّات `Get` و `Set` لصفتَي الفئة. كما توجد في الفئة العمليّة البنائيّة التالية:"),
          CS(`
            public DigitCount (int digit, int count) {
                this.digit = digit;
                this.count = count;
            }`),
          STEM("**أ.** طبِّقوا العمليّة التي أمامكم: `public static Node<DigitCount> BuildList (int num)`"),
          STEM("تتلقّى العمليّة عددًا صحيحًا موجبًا `num` أكبر من 0، وتُعيد قائمة مرتبطة من نوع `DigitCount`. بالنسبة لكلّ رقم `(0-9)` في العدد `num`، يُحفَظ في القائمة كائن من الفئة `DigitCount` الذي قيمه الرقم نفسه وعدد مرّات ظهوره في العدد `num`. تُركَّب القائمة حسب القواعد التالية: (1) تكون القائمة مرتّبة حسب قيمة الأرقام بترتيب تنازليّ (من الرقم ذي القيمة الأعلى إلى الرقم ذي القيمة الأقلّ). (2) كلّ رقم يظهر مرّة واحدة فقط في القائمة. (3) فقط الأرقام التي تظهر في العدد `num` تظهر في القائمة."),
          STEM("**مثال:** بالنسبة لاستدعاء العمليّة مع `num = 3389920`، وأيضًا بالنسبة لـ `num = 9389302`، تُعاد القائمة (كل حلقة: `digit` ثم `count`):"),
          TABLE(["", "الحلقة 1 (الرأس `head`)", "2", "3", "4", "5 (بعدها null)"], [
            ["digit", "9", "8", "3", "2", "0"],
            ["count", "2", "1", "2", "1", "1"],
          ], { ltr: [1, 2, 3, 4, 5] }),
          STEM("الشرح: توجد في القائمة حلقة بالنسبة لكلّ رقم يظهر في العدد `num`. الحلقة تُمثِّل الرقم وعدد مرّات ظهور الرقم في `num`. القائمة تحوي فقط الأرقام الموجودة في `num`، وهي مرتّبة حسب قيمة الأرقام من أكبر قيمة إلى أصغر قيمة."),
          STEM("**ب.** طبِّقوا العمليّة التي أمامكم: `public static int BuildMaxNum (int num)`. تتلقّى العمليّة عددًا صحيحًا `num` أكبر من 0، وتُعيد أكبر عدد يمكن تكوينه بواسطة الأرقام في العدد `num`، حسب عدد مرّات ظهور كلّ رقم. ملاحظة: يمكن استعمال العمليّة التي كتبتموها في البند «أ»."),
          STEM("**مثال:** بالنسبة لـ `num = 3389920` وأيضًا بالنسبة لـ `num = 9389302`، تُعيد العمليّة العدد: 9983320. الشرح: هذا العدد هو العدد الأكبر الذي يمكن تكوينه بواسطة تغيير ترتيب الأرقام في العدد `num`."),
          INPUT("كم حلقة في القائمة التي تُعيدها `BuildList(5050)`؟", "2", `
            في العدد 5050 يظهر رقمان مختلفان فقط: 5 (مرّتين) و 0 (مرّتين).
            كل رقم يظهر مرّة واحدة في القائمة، إذن حلقتان: أوّلًا \`(digit = 5, count = 2)\` ثم \`(digit = 0, count = 2)\`.`),
          MC("ما الكائن في الحلقة الأولى من القائمة التي تُعيدها `BuildList(120211)`؟", ["`digit = 1, count = 3`", "`digit = 0, count = 1`", "`digit = 2, count = 2`", "`digit = 1, count = 1`"], 2, `
            أرقام العدد 120211: الرقم 1 ثلاث مرّات، الرقم 2 مرّتين، الرقم 0 مرّة واحدة.
            القائمة مرتّبة تنازليًّا حسب قيمة الرقم (وليس حسب عدد المرّات)، فالحلقة الأولى للرقم الأكبر 2: \`digit = 2, count = 2\`.
            القائمة كلّها: \`(2, 2) → (1, 3) → (0, 1) → null\`.`),
          INPUT("ماذا تُعيد `BuildMaxNum(120211)`؟", "221110", `
            نمرّ على القائمة \`(2, 2) → (1, 3) → (0, 1)\` من الرقم الأكبر إلى الأصغر، ونكتب كل رقم بعدد مرّات ظهوره:
            2 مرّتين، ثم 1 ثلاث مرّات، ثم 0 مرّة واحدة: 221110.`),
          TF("`BuildMaxNum(1000)` تُعيد 1000.", true, `
            أرقام 1000: الرقم 1 مرّة واحدة والرقم 0 ثلاث مرّات. القائمة: \`(1, 1) → (0, 3)\`.
            العدد الأكبر: 1 ثم ثلاثة أصفار، أي 1000 — نفس العدد. الأصفار تأتي في النهاية لأنّ 0 هو الرقم الأصغر.`),
          MC("في `BuildList` نمرّ على الأرقام `d` من 0 حتى 9، ولكل رقم يظهر في `num` نبني حلقة جديدة. أين نضع الحلقة الجديدة لكي تكون القائمة مرتّبة تنازليًّا؟", [
            "في نهاية القائمة",
            "في بداية القائمة: الرقم الأكبر يُضاف أخيرًا فيكون أوّلًا",
            "بعد الحلقة الأولى",
            "لا يهمّ المكان",
          ], 1, `
            نمرّ على الأرقام بترتيب تصاعديّ (0، 1، …، 9). إذا أضفنا كل حلقة جديدة في بداية القائمة، فالحلقة التي أُضيفت أخيرًا (الرقم الأكبر) تكون الأولى.
            هكذا نحصل على ترتيب تنازليّ بدون أن نبحث عن مكان في القائمة: \`first = new Node<DigitCount>(new DigitCount(d, c), first)\`.`),
          NOTE("انتبه: ما اعتمدناه في الحل", "العمليّة `BuildMaxNum` تُعيد `int`. اعتمدنا أنّ العدد الأكبر الذي يُكوَّن من أرقام `num` ما زال عددًا من نمط `int` (مثلًا للعدد `1000000009` يكون الناتج `9100000000`، وهو أكبر من أكبر قيمة لـ `int`). الامتحان لا يذكر هذه الحالة."),
          HEAD("الحل المقترح: برنامج كامل"),
          NOTE("فكرة الحل", "**أ.** لكل رقم `d` من 0 حتى 9 نعدّ كم مرّة يظهر في `num` (نأخذ الرقم الأخير بـ `% 10` ونحذفه بـ `/ 10`). إذا ظهر الرقم، نضيف حلقة جديدة **في بداية** القائمة؛ لأنّنا نمرّ من 0 إلى 9، تكون القائمة في النهاية تنازليّة. **ب.** نبني القائمة بـ `BuildList`، ونمرّ عليها من البداية: كل رقم نكتبه `count` مرّات في نهاية العدد: `result = result * 10 + digit`. " + TRY),
          SOLUTION(`
            public class DigitCount
            {
                private int digit;
                private int count;
                public DigitCount(int digit, int count) { this.digit = digit; this.count = count; }
                public int GetDigit() { return digit; }
                public int GetCount() { return count; }
                public void SetDigit(int digit) { this.digit = digit; }
                public void SetCount(int count) { this.count = count; }
                public override string ToString() { return "(" + digit + ", " + count + ")"; }
            }

            public class Program
            {
                // كم مرّة يظهر الرقم d في العدد num؟
                public static int CountDigit(int num, int d)
                {
                    int c = 0;
                    while (num > 0)
                    {
                        if (num % 10 == d)
                            c++;
                        num /= 10;
                    }
                    return c;
                }

                // أ: قائمة الأرقام التي في num، من الرقم الأكبر إلى الأصغر
                public static Node<DigitCount> BuildList(int num)
                {
                    Node<DigitCount> first = null;
                    for (int d = 0; d <= 9; d++)
                    {
                        int c = CountDigit(num, d);
                        if (c > 0)
                            first = new Node<DigitCount>(new DigitCount(d, c), first);   // في البداية: الأكبر يكون أوّلًا
                    }
                    return first;
                }

                // ب: أكبر عدد من أرقام num
                public static int BuildMaxNum(int num)
                {
                    int result = 0;
                    Node<DigitCount> p = BuildList(num);
                    while (p != null)
                    {
                        for (int i = 0; i < p.GetValue().GetCount(); i++)
                            result = result * 10 + p.GetValue().GetDigit();
                        p = p.GetNext();
                    }
                    return result;
                }

                static string Show(Node<DigitCount> lst)
                {
                    string s = "";
                    while (lst != null)
                    {
                        s += lst.GetValue() + " → ";
                        lst = lst.GetNext();
                    }
                    return s + "null";
                }

                static void Main()
                {
                    Console.WriteLine("BuildList(3389920): " + Show(BuildList(3389920)));
                    Console.WriteLine("BuildList(9389302): " + Show(BuildList(9389302)));
                    Console.WriteLine("BuildList(5050):    " + Show(BuildList(5050)));
                    Console.WriteLine("BuildList(120211):  " + Show(BuildList(120211)));
                    Console.WriteLine("BuildMaxNum(3389920) = " + BuildMaxNum(3389920));
                    Console.WriteLine("BuildMaxNum(9389302) = " + BuildMaxNum(9389302));
                    Console.WriteLine("BuildMaxNum(120211)  = " + BuildMaxNum(120211));
                    Console.WriteLine("BuildMaxNum(1000)    = " + BuildMaxNum(1000));
                }
            }`, "BuildList(3389920): (9, 2) → (8, 1) → (3, 2) → (2, 1) → (0, 1) → null\nBuildList(9389302): (9, 2) → (8, 1) → (3, 2) → (2, 1) → (0, 1) → null\nBuildList(5050):    (5, 2) → (0, 2) → null\nBuildList(120211):  (2, 2) → (1, 3) → (0, 1) → null\nBuildMaxNum(3389920) = 9983320\nBuildMaxNum(9389302) = 9983320\nBuildMaxNum(120211)  = 221110\nBuildMaxNum(1000)    = 1000"),
        ]),
        Q("السؤال 2 — تعبئة المكعّبات في العُلَب", 4, [
          STEM("معطاة الفئة `Cube` – مكعّب، ولها صفتان: `size` – كِبَر المكعّب بالسنتمترات المربّعة، من نمط صحيح؛ `type` – نوع المكعّب، من نمط رمز. افترِضوا أنّه توجد عمليّة `Get` لصفتَي الفئة."),
          STEM("معطاة الفئة `Box` – علبة، ولها صفتان: `cubes` – مصفوفة بكِبَر 3 من نمط `Cube`، تُحفَظ فيها المكعّبات. يمكن إدخال مكعّبات إلى المصفوفة، بحيث تكون كلّ المكعّبات من نفس النوع أو من نفس الكِبَر. `count` – كمّيّة المكعّبات في المصفوفة."),
          STEM("أمامكم عمليّتا الفئة `Box`. بإمكانكم استعمال العمليّتين بدون حاجة للتطبيق:"),
          TABLE(["العمليّة", "الشرح"], [
            ["`public Box() { cubes = new Cube[3]; count = 0; }`", "عمليّة بنائيّة"],
            ["`public bool Add(Cube c)`", "تتلقّى العمليّة كائنًا من نوع `Cube`. إذا كان يمكن إدخال الكائن إلى المصفوفة (وفق المتطلّبات أعلاه)، تدخله العمليّة إلى المكان الأوّل الفارغ في المصفوفة (وتُحدِّث قيمة المتغيّر `count`) وتُعيد `true`. خلاف ذلك (إذا كانت المصفوفة مملوءة أو إذا كان الكائن لا يفي بالمتطلّبات أعلاه)، تُعيد العمليّة `false` بدون تغيير قيَم المصفوفة."],
          ], { ltr: [0] }),
          STEM("**أ.** تُسمّى العلبة «مثاليّة» إذا كان فيها 3 مكعّبات من نفس النوع **وأيضًا** من نفس الكِبَر. طبِّقوا العمليّة الداخليّة التي أمامكم في الفئة `Box`: `public bool IsPerfect()`. تُعيد العمليّة `true` إذا كانت العلبة مثاليّة. خلاف ذلك تُعيد `false`."),
          STEM("**ب.** في مصنع ألعاب، يعبّئون مكعّبات في العُلَب حسب ترتيب وصولها. **(1)** طبِّقوا العمليّة الخارجيّة التي أمامكم: `public static Box PackBox(Queue<Cube> q)`. تتلقّى العمليّة دَوْرًا لمكعّبات، وتُعيد كائنًا من نوع `Box`. تُدخل العمليّة مكعّبات من الدَّوْر (حسب ترتيب ظهورها) إلى العلبة، طالما كانت عمليّة الإدخال ممكنة. إذا لم يكن من الممكن إدخال المكعّب التالي إلى الدَّوْر، تتوقّف العمليّة، وتُعيد العلبة التي تكوّنت. ملاحظة: في نهاية العمليّة، ترتيب المكعّبات في الدَّوْر الأصليّ يُحفَظ، بدون المكعّبات التي أُدخلت إلى العلبة."),
          STEM("**مثال:** بالنسبة للدَّوْر الذي أمامكم (كل مكعّب: `size` ثم `type`):"),
          TABLE(["", "1 (رأس الدَّوْر)", "2", "3", "4", "5", "6", "7", "8 (نهاية الدَّوْر)"], [
            ["size", "1", "2", "2", "1", "1", "1", "3", "3"],
            ["type", "`'a'`", "`'a'`", "`'b'`", "`'a'`", "`'a'`", "`'a'`", "`'b'`", "`'a'`"],
          ], { ltr: [1, 2, 3, 4, 5, 6, 7, 8] }),
          STEM("تُعيد العمليّة كائنًا من نوع `Box`، فيه قيمة `count` هي 2 والمصفوفة `cubes` هي: `[Cube(size = 1, type = 'a'), Cube(size = 2, type = 'a'), null]`. حالة الدَّوْر في نهاية العمليّة هي (من الرأس): `(2, 'b'), (1, 'a'), (1, 'a'), (1, 'a'), (3, 'b'), (3, 'a')`."),
          STEM("الشرح: نوع المكعّبين الأوّلين متطابق، لذلك يمكن إدخالهما إلى العلبة. المكعّب الثالث من نوع مختلف، لذلك لا يدخل إلى العلبة."),
          STEM("**(2)** اكتبوا عمليّة خارجيّة باسم `PackAll` بلغة C#، تتلقّى دَوْرًا `q` لكائنات من نوع `Cube`. العمليّة: تُعيد دَوْرًا من نوع `Box`، بعد إدخال جميع المكعّبات إلى العُلَب، حسب القواعد المعطاة أعلاه؛ وتطبع `perfect` بعد إدخال جميع المكعّبات إلى العُلَب، إذا كانت توجد، على الأقلّ، علبة واحدة «مثاليّة»، خلاف ذلك تطبع العمليّة `not perfect`."),
          STEM("**مثال:** بالنسبة للدَّوْر من البند «أ»، تُعيد العمليّة الدَّوْر الذي أمامكم وتطبع `perfect`:"),
          TABLE(["العلبة في الدَّوْر", "cubes", "count"], [
            ["1 (رأس الدَّوْر)", "`(1, 'a'), (2, 'a'), null`", "2"],
            ["2", "`(2, 'b'), null, null`", "1"],
            ["3", "`(1, 'a'), (1, 'a'), (1, 'a')`", "3"],
            ["4 (نهاية الدَّوْر)", "`(3, 'b'), (3, 'a'), null`", "2"],
          ], { ltr: [1, 2] }),
          STEM("الشرح: وفق المتطلّبات الواردة أعلاه، توجد حاجة إلى أربع عُلَب، العلبة الثالثة في الدَّوْر هي علبة مثاليّة."),
          TF("علبة فيها المكعّبان `(1, 'a')` و `(2, 'a')` يمكن أن يدخل إليها المكعّب `(1, 'b')`.", false, `
            بعد الإدخال يجب أن تكون كل المكعّبات من نفس النوع أو كلّها من نفس الكِبَر.
            الأنواع ستكون a، a، b — ليست كلّها متساوية. قيم الكِبَر ستكون 1، 2، 1 — ليست كلّها متساوية. إذن Add تُعيد false.`),
          MC("متى تُعيد `IsPerfect()` القيمة `true`؟", [
            "عندما تكون العلبة مملوءة (`count == 3`)",
            "عندما تكون كل المكعّبات في العلبة من نفس النوع",
            "عندما يكون `count == 3`، وكل المكعّبات الثلاثة من نفس النوع **وأيضًا** من نفس الكِبَر",
            "عندما يكون في العلبة مكعّبان متطابقان على الأقلّ",
          ], 2, `
            علبة مملوءة ليست بالضرورة مثاليّة: Add تسمح بثلاثة مكعّبات من نفس النوع وكِبَرها مختلف، أو من نفس الكِبَر وأنواعها مختلفة.
            لذلك نفحص ثلاثة أمور: \`count == 3\`، النوع متساوٍ في المكعّبات الثلاثة، والكِبَر متساوٍ فيها.
            في المثال: العلبة الأولى \`(1, 'a'), (2, 'a')\` ليست مثاليّة، والعلبة الثالثة (ثلاثة \`(1, 'a')\`) مثاليّة.`),
          MC("في `PackBox`، كيف نتأكّد أنّ المكعّب الذي لم يدخل إلى العلبة يبقى في الدَّوْر في مكانه؟", [
            "نُخرج المكعّب بـ `q.Remove()` ثم نُدخله إلى نهاية الدَّوْر إذا لم يدخل إلى العلبة",
            "نحاول إدخال `q.Head()` بـ `Add`، ونُخرجه بـ `q.Remove()` فقط إذا أعادت Add القيمة true",
            "ننسخ الدَّوْر كلّه إلى مصفوفة",
            "لا حاجة: الدَّوْر يبقى كما هو دائمًا",
          ], 1, `
            إذا أخرجنا المكعّب ثم أدخلناه إلى نهاية الدَّوْر، يتغيّر ترتيب الدَّوْر — وهذا ممنوع (الترتيب الأصليّ يُحفَظ).
            Head تسمح لنا بأن نرى رأس الدَّوْر بدون أن نُخرجه. Add لا تغيّر العلبة إذا أعادت false، فلا ضرر في المحاولة.
            هكذا: \`while (!q.IsEmpty() && b.Add(q.Head())) q.Remove();\``),
          INPUT("كم علبة في الدَّوْر الذي تُعيده `PackAll` للدَّوْر (من الرأس) `(2, 'a'), (2, 'b'), (2, 'c'), (2, 'a'), (1, 'a'), (3, 'b')`؟", "3", `
            العلبة 1: \`(2, 'a'), (2, 'b'), (2, 'c')\` — نفس الكِبَر 2، وهي مملوءة.
            العلبة 2: \`(2, 'a')\` ثم \`(1, 'a')\` (نفس النوع a). المكعّب \`(3, 'b')\` لا يناسب: الأنواع a، a، b وقيم الكِبَر 2، 1، 3.
            العلبة 3: \`(3, 'b')\` وحده. إذن ثلاث عُلَب.`),
          TF("بالنسبة لنفس الدَّوْر (من الرأس) `(2, 'a'), (2, 'b'), (2, 'c'), (2, 'a'), (1, 'a'), (3, 'b')`، تطبع `PackAll` الكلمة `perfect`.", false, `
            العلبة الوحيدة المملوءة هي الأولى، وفيها ثلاثة مكعّبات من نفس الكِبَر لكن من أنواع مختلفة (a، b، c)، فهي ليست مثاليّة.
            العلبتان الأخريان فيهما أقلّ من 3 مكعّبات. إذن تطبع العمليّة \`not perfect\`.`),
          NOTE("انتبه: ما اعتمدناه في الحل", "(1) في نصّ البند ب(1) كُتب «إذا لم يكن من الممكن إدخال المكعّب التالي **إلى الدَّوْر**»؛ المقصود حسب المثال: إلى **العلبة**. (2) العمليّتان `Box()` و `Add` معطاتان في الامتحان بدون تطبيق؛ لكي يعمل البرنامج طبّقناهما حسب وصفهما: `Add` تُدخل المكعّب فقط إذا بقيت كل المكعّبات في العلبة من نفس النوع أو كلّها من نفس الكِبَر، وإذا لم تكن العلبة مملوءة. (3) الصفة `type` تحتاج عمليّة `GetType`، وفي C# يوجد لكل كائن عمليّة بهذا الاسم؛ لذلك كتبنا `public new char GetType()` (الكلمة `new` تقول إنّنا نُخفي العمليّة الموروثة)."),
          HEAD("الحل المقترح: برنامج كامل"),
          NOTE("فكرة الحل", "**أ.** العلبة مثاليّة إذا كان `count == 3` والمكعّبان الثاني والثالث من نوع المكعّب الأوّل ومن كِبَره. **ب(1).** علبة جديدة؛ طالما الدَّوْر ليس فارغًا و `Add(q.Head())` نجحت، نُخرج المكعّب من الدَّوْر. أوّل مكعّب لا يدخل يبقى في رأس الدَّوْر. **ب(2).** طالما الدَّوْر ليس فارغًا: نبني علبة بـ `PackBox`، نُدخلها إلى دَوْر العُلَب، ونذكر هل كانت مثاليّة. علبة جديدة تقبل دائمًا المكعّب الأوّل، لذلك ينتهي الدَّوْر. بعد العمليّة يكون الدَّوْر `q` فارغًا، والسؤال لا يطلب الحفاظ عليه في هذا البند. في النهاية نطبع `perfect` أو `not perfect`. " + TRY),
          SOLUTION(`
            public class Cube
            {
                private int size;
                private char type;
                public Cube(int size, char type) { this.size = size; this.type = type; }
                public int GetSize() { return size; }
                public new char GetType() { return type; }     // new: تُخفي GetType الموروثة من object
                public override string ToString() { return "(" + size + "," + type + ")"; }
            }

            public class Box
            {
                private Cube[] cubes;
                private int count;

                public Box()
                {
                    cubes = new Cube[3];
                    count = 0;
                }

                // معطاة في الامتحان: نطبّقها حسب وصفها لكي يعمل البرنامج
                public bool Add(Cube c)
                {
                    if (count == 3)
                        return false;
                    bool sameType = true, sameSize = true;
                    for (int i = 0; i < count; i++)
                    {
                        if (cubes[i].GetType() != c.GetType()) sameType = false;
                        if (cubes[i].GetSize() != c.GetSize()) sameSize = false;
                    }
                    if (!sameType && !sameSize)
                        return false;
                    cubes[count] = c;
                    count++;
                    return true;
                }

                // أ: ثلاثة مكعّبات من نفس النوع ومن نفس الكِبَر
                public bool IsPerfect()
                {
                    if (count < 3)
                        return false;
                    for (int i = 1; i < 3; i++)
                    {
                        if (cubes[i].GetType() != cubes[0].GetType() || cubes[i].GetSize() != cubes[0].GetSize())
                            return false;
                    }
                    return true;
                }

                public int GetCount() { return count; }

                public override string ToString()
                {
                    string s = "{";
                    for (int i = 0; i < 3; i++)
                        s += (cubes[i] == null ? "null" : cubes[i].ToString()) + (i < 2 ? " " : "");
                    return s + " count=" + count + "}";
                }
            }

            public class Program
            {
                // ب(1): علبة واحدة من رأس الدَّوْر، والمكعّبات الباقية تبقى بترتيبها
                public static Box PackBox(Queue<Cube> q)
                {
                    Box b = new Box();
                    while (!q.IsEmpty() && b.Add(q.Head()))   // نُخرج المكعّب فقط إذا دخل إلى العلبة
                        q.Remove();
                    return b;
                }

                // ب(2): كل المكعّبات في عُلَب، وطباعة perfect / not perfect
                public static Queue<Box> PackAll(Queue<Cube> q)
                {
                    Queue<Box> boxes = new Queue<Box>();
                    bool perfect = false;
                    while (!q.IsEmpty())
                    {
                        Box b = PackBox(q);
                        if (b.IsPerfect())
                            perfect = true;
                        boxes.Insert(b);
                    }
                    if (perfect)
                        Console.WriteLine("perfect");
                    else
                        Console.WriteLine("not perfect");
                    return boxes;
                }

                static Queue<Cube> Make(int[] sizes, string types)
                {
                    Queue<Cube> q = new Queue<Cube>();
                    for (int i = 0; i < sizes.Length; i++)
                        q.Insert(new Cube(sizes[i], types[i]));
                    return q;
                }

                static void Main()
                {
                    int[] sizes = { 1, 2, 2, 1, 1, 1, 3, 3 };
                    string types = "aabaaaba";

                    Queue<Cube> q = Make(sizes, types);
                    Box b = PackBox(q);
                    Console.WriteLine("PackBox: " + b + "  IsPerfect = " + b.IsPerfect());
                    Console.WriteLine("الدَّوْر بعد PackBox: " + q);

                    Queue<Box> boxes = PackAll(Make(sizes, types));
                    Console.WriteLine(boxes);

                    Queue<Box> other = PackAll(Make(new int[] { 2, 2, 2, 2, 1, 3 }, "abcaab"));
                    Console.WriteLine(other);
                }
            }`, "PackBox: {(1,a) (2,a) null count=2}  IsPerfect = False\nالدَّوْر بعد PackBox: [(2,b),(1,a),(1,a),(1,a),(3,b),(3,a)]\nperfect\n[{(1,a) (2,a) null count=2},{(2,b) null null count=1},{(1,a) (1,a) (1,a) count=3},{(3,b) (3,a) null count=2}]\nnot perfect\n[{(2,a) (2,b) (2,c) count=3},{(2,a) (1,a) null count=2},{(3,b) null null count=1}]"),
        ]),
        Q("السؤال 3 — تتبّع Something و Sod على شجرة ثنائيّة", 6, [
          STEM("أمامكم شجرة بيناريّة، جذرها `root` يحوي أعدادًا صحيحة. (في الامتحان مرسومة؛ هنا كل حلقة فيها أبناء، مع ابنها الأيسر وابنها الأيمن.)"),
          TABLE(["الحلقة", "الابن الأيسر", "الابن الأيمن"], [
            ["الجذر `-10`", "7", "10"],
            ["7", "6 (ورقة)", "`-3`"],
            ["`-3`", "`-5` (ورقة)", "20 (ورقة)"],
            ["10", "لا يوجد", "12 (ورقة)"],
          ]),
          STEM("في الشجرة 8 حلقات. الأوراق (حلقات بلا أبناء): 6، `-5`، 20، 12."),
          STEM("**أ.** معطاة العمليّة `Something` بلغة C#:"),
          CS(`
            public static int Something (BinNode<int> root) {
                if (root == null)
                    return 0;
                if (root.GetLeft() == null && root.GetRight ()== null)
                    return root.GetValue();
                int ans1 = Something(root.GetLeft());
                int ans2 = Something(root.GetRight());
                if (ans1 > ans2)
                    return ans1 + root.GetValue();
                return ans2 + root. GetValue();
            }`),
          STEM("(1) ما هي القيمة التي تُعيدها العمليّة بالنسبة للاستدعاء: `Something(root)` بلغة C# مع الشجرة المعطاة؟ يجب عرض متابعة لتنفيذ العمليّة. (2) اشرحوا ماذا تُنفِّذ العمليّة بالنسبة لكلّ شجرة لأعداد صحيحة."),
          INPUT("في التتبّع: ما القيمة التي تُعيدها `Something` للحلقة `-3` (الشجرة الجزئيّة التي جذرها `-3`)؟", "17", `
            الحلقة \`-3\` لها ابنان، وكلاهما ورقة: \`Something(-5) = -5\` و \`Something(20) = 20\`.
            \`ans1 = -5\` ليس أكبر من \`ans2 = 20\`، فتُعاد \`20 + (-3) = 17\`.`),
          INPUT("(1) ما القيمة التي تُعيدها `Something(root)`؟", "14", `
            من الأسفل إلى الأعلى:
            الحلقة 7: \`ans1 = Something(6) = 6\`، \`ans2 = Something(-3) = 17\` ← تُعاد \`17 + 7 = 24\`.
            الحلقة 10: \`ans1 = Something(null) = 0\`، \`ans2 = Something(12) = 12\` ← تُعاد \`12 + 10 = 22\`.
            الجذر \`-10\`: \`ans1 = 24\` أكبر من \`ans2 = 22\` ← تُعاد \`24 + (-10) = 14\`.
            المسار: \`-10 → 7 → -3 → 20\`، ومجموعه 14.`),
          MC("(2) ماذا تُنفِّذ العمليّة `Something(root)`؟", [
            "تُعيد مجموع كل قيم الشجرة",
            "تُعيد القيمة الأكبر في الشجرة",
            "تُعيد عدد الأوراق في الشجرة",
            "تُعيد أكبر مجموع لقيم مسار يبدأ من الجذر وينزل حتى ورقة (الابن الناقص والشجرة الفارغة يُحسبان 0)",
          ], 3, `
            الورقة تُعيد قيمتها (مسار فيه حلقة واحدة). حلقة أخرى تأخذ الأكبر من نتيجتَي ابنيها وتضيف إليه قيمتها، أي تختار المسار الأكبر إلى الأسفل.
            في المثال: المسارات من الجذر إلى الأوراق مجاميعها: \`-10 + 7 + 6 = 3\`، \`-10 + 7 - 3 - 5 = -11\`، \`-10 + 7 - 3 + 20 = 14\`، \`-10 + 10 + 12 = 12\`. الأكبر 14.
            دقّة: لحلقة لها ابن واحد فقط، الابن الناقص يُعيد 0؛ فإذا كان مجموع المسار في الابن الموجود سالبًا، يتوقّف «المسار» عند هذه الحلقة (انظروا السؤال التالي).`),
          TF("لشجرة جذرها 5 وفيها ابن أيسر واحد فقط قيمته `-3` (ورقة)، تُعيد `Something` القيمة 2 (مجموع المسار الوحيد من الجذر إلى ورقة).", false, `
            \`ans1 = Something(-3) = -3\`، و \`ans2 = Something(null) = 0\`. الشرط \`ans1 > ans2\` غير صحيح، فتُعاد \`0 + 5 = 5\`.
            أي أنّ الابن الناقص يُحسب كمسار مجموعه 0. لذلك الوصف «أكبر مجموع لمسار من الجذر إلى ورقة» دقيق فقط عندما لا يوجد ابن ناقص (0) يغلب مسارًا مجموعه سالب.`),
          STEM("**ب.** معطاة العمليّة `Sod` بلغة C#، تتلقّى شجرة بيناريّة لأعداد صحيحة، في مجال القيَم `-100` حتّى 100:"),
          CS(`
            public static int Sod (BinNode<int> root) {
                if (root == null)
                    return -101;
                int x = Something (root);
                int left = Sod (root.GetLeft());
                int right = Sod (root.GetRight());
                return Math.Max (x, Math.Max (left, right));
            }`),
          STEM("ما هي القيمة التي تُعيدها العمليّة بالنسبة للاستدعاء: `Sod(root)` بلغة C# مع الشجرة المعطاة أعلاه؟ يجب عرض متابعة لتنفيذ العمليّة. لا حاجة لتنفيذ متابعة للعمليّة `Something`، وإنّما فقط ذِكر القيمة التي أُعيدت من العمليّة."),
          INPUT("ما القيمة التي تُعيدها `Sod(root)`؟", "24", `
            Sod تحسب Something لكل حلقة في الشجرة وتُعيد الأكبر (والشجرة الفارغة تُعيد \`-101\`).
            قيم Something: الجذر \`-10\`: 14؛ 7: 24؛ 6: 6؛ \`-3\`: 17؛ \`-5\`: \`-5\`؛ 20: 20؛ 10: 22؛ 12: 12.
            الأكبر هو 24، للحلقة 7 (المسار \`7 → -3 → 20\`).`),
          MC("لماذا تُعيد `Sod` القيمة `-101` لشجرة فارغة؟", [
            "لأنّ `-101` هو مجموع كل القيم في الشجرة",
            "لأنّ كل القيم في الشجرة بين `-100` و 100، فكل شجرة غير فارغة فيها ورقة تُعطي قيمة أكبر من `-101`؛ إذن `-101` لا يؤثّر على الأكبر",
            "لأنّ التراجعيّة لا تتوقّف إلّا إذا أُعيد عدد سالب",
            "لأنّ Something تُعيد `-101` لورقة",
          ], 1, `
            في \`Math.Max\` نريد أن لا «تفوز» الشجرة الفارغة أبدًا. كل ورقة تُعطي في Something قيمتها، وهي على الأقلّ \`-100\`.
            لذلك \`-101\` أصغر من نتيجة أيّ شجرة جزئيّة غير فارغة. لو أعادت الشجرة الفارغة 0، لكانت النتيجة خاطئة لشجرة كل قيمها سالبة.
            التراجعيّة تتوقّف هنا مع أيّ عدد نُعيده. السؤال هو لماذا اختير هذا العدد بالذات.`),
          NOTE("انتبه: ما اعتمدناه في الحل", "في نصّ البند أ(1) كُتب اسم العمليّة `Somthing (root)` (بدون الحرف e)؛ هذا خطأ طباعة في الامتحان، والمقصود العمليّة `Something` المعطاة."),
          HEAD("الحل المقترح: برنامج كامل"),
          NOTE("جرّبوا بأنفسكم", "البرنامج التالي يبني الشجرة التي في الامتحان، ويطبع `Something` لكل حلقة (من الأعلى إلى الأسفل)، ثم `Sod(root)`، ثم مثال الشجرة 5 مع الابن `-3`. في المحرّر جرّبوا «تشغيل مرئي» لتروا الاستدعاءات التراجعيّة."),
          SOLUTION(`
            public static int Something(BinNode<int> root)
            {
                if (root == null)
                    return 0;
                if (root.GetLeft() == null && root.GetRight() == null)
                    return root.GetValue();                     // ورقة
                int ans1 = Something(root.GetLeft());
                int ans2 = Something(root.GetRight());
                if (ans1 > ans2)
                    return ans1 + root.GetValue();
                return ans2 + root.GetValue();
            }

            public static int Sod(BinNode<int> root)
            {
                if (root == null)
                    return -101;                                // أصغر من كل قيمة في المجال -100 حتّى 100
                int x = Something(root);
                int left = Sod(root.GetLeft());
                int right = Sod(root.GetRight());
                return Math.Max(x, Math.Max(left, right));
            }

            // طباعة Something لكل حلقة (الحلقة، ثم الشجرة اليسرى، ثم اليمنى)
            static void ShowAll(BinNode<int> t)
            {
                if (t == null)
                    return;
                Console.WriteLine("Something(" + t.GetValue() + ") = " + Something(t));
                ShowAll(t.GetLeft());
                ShowAll(t.GetRight());
            }

            static void Main()
            {
                BinNode<int> m3 = new BinNode<int>(new BinNode<int>(-5), -3, new BinNode<int>(20));
                BinNode<int> n7 = new BinNode<int>(new BinNode<int>(6), 7, m3);
                BinNode<int> n10 = new BinNode<int>(null, 10, new BinNode<int>(12));
                BinNode<int> root = new BinNode<int>(n7, -10, n10);

                ShowAll(root);
                Console.WriteLine("Sod(root) = " + Sod(root));

                BinNode<int> small = new BinNode<int>(new BinNode<int>(-3), 5, null);
                Console.WriteLine("Something(5 مع ابن أيسر -3) = " + Something(small));
            }`, "Something(-10) = 14\nSomething(7) = 24\nSomething(6) = 6\nSomething(-3) = 17\nSomething(-5) = -5\nSomething(20) = 20\nSomething(10) = 22\nSomething(12) = 12\nSod(root) = 24\nSomething(5 مع ابن أيسر -3) = 5"),
        ]),
      ],
    },
  ],
};
