// BGB-D1 — what every exam of «9899271 امتحانات بجروت مبنى المعطيات» shares: the «how to practise here» note of its first page, the
// invitation above every worked program, and the two chain helpers (build a chain from values, show it) its programs use in `Main`.
import { NOTE } from "../dsl.mjs";

export const TRY = "اكتبوا حلّكم أولًا في «محرّر C#» (شريط أدوات الكتاب) وجرّبوه، ثم قارنوه بالبرنامج التالي. اضغطوا «افتح في محرر C#» لتشغيله وتغييره.";

/** The note of every exam's first page. */
export const ABOUT = [
  NOTE("كيف تتدرّب هنا؟", "في هذا الكتاب أسئلة **الفصل الأوّل** فقط (مبنى المعطيات)، كل سؤال في صفحة، والحلول بلغة **C#**. أجب عن أسئلة الفحص، فتظهر إجابتك **بالأخضر** إذا كانت صحيحة أو **بالأحمر** إذا كانت خاطئة، ومعها الإجابة الصحيحة والشرح. بعد أسئلة الفحص اكتب حلّك بنفسك. إذا احتجت إلى مساعدة اضغط «أعطني تلميحًا». ثم اضغط «الحل»: فيه الشرح و**برنامج كامل**، ويمكنك أن تفتحه في محرّر C# وتغييره. في آخر الصفحة **سؤال مشابه** من إعداد الكتاب، وهو ليس سؤال بجروت. الحلول **حل مقترح** أعدّه المعلم، وهناك حلول صحيحة أخرى. **كلمات مختلفة لنفس الشيء:** «الحلقة» أو «العقدة» في الامتحانات هي **الخلية** في كتاب مبنى المعطيات، و«تعقيد زمن التشغيل» هو **درجة النجاعة**."),
  NOTE("فئات الكتاب في المحرّر", "محرّر C# في هذا الكتاب يعرف فئات «مبنى المعطيات» كما في الكتاب، بدون أن تكتبها: `Node<T>` (الحلقة: `GetValue`، `GetNext`، `SetNext`، `HasNext`)، `Queue<T>` (الدَّوْر: `Insert`، `Remove`، `Head`، `IsEmpty`)، `Stack<T>` (الراصّة: `Push`، `Pop`، `Top`، `IsEmpty`)، و `BinNode<T>` (الشجرة الثنائيّة: `GetValue`، `GetLeft`، `GetRight`، `SetLeft`، `SetRight`، `HasLeft`، `HasRight`). طباعة دَوْر أو راصّة تعرض قيمها من الرأس: `[5,11,6]`."),
];

/** Two helpers for a `Main` that works on a chain of ints: Build (from values, in order) and Show («1 → 3 → null»). Indented to sit
 *  inside a SOLUTION template (12 spaces). */
export const CHAIN_HELPERS = `
            // بناء سلسلة حلقات من قيم بالترتيب، وعرضها
            static Node<int> Build(int[] values)
            {
                Node<int> first = null;
                for (int i = values.Length - 1; i >= 0; i--)
                    first = new Node<int>(values[i], first);
                return first;
            }

            static string Show(Node<int> lst)
            {
                string s = "";
                while (lst != null)
                {
                    s += lst.GetValue() + " → ";
                    lst = lst.GetNext();
                }
                return s + "null";
            }
`;
