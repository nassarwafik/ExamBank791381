import type { EditorTemplate } from "./types";

// WL-T (docs/enterprise-883589-web-languages-plan.md §16) — the HTML + CSS editor's ready material, in two kinds:
//   • PAGES — simple HTML pages with NO styling (style.css is left empty), to practise on: each links style.css, so the learner's
//     own rules — or a ready theme — style it at once;
//   • THEMES — complete style sheets. Pressing one replaces style.css only: the learner's page stays, and the preview shows it
//     styled at once. Every theme styles the elements the pages use (header, nav, main, section, article, h1–h3, p, lists,
//     tables, forms, img, blockquote, figure, footer), so any page fits any theme.
// Only what the preview draws is used: images from the editor's own folder `images/`, no script, no web font, no external file.
// webLabTemplates.wl.test.tsx proves every page and every theme gives the preview and the CSS reader no note at all.

/** What style.css holds after a page is chosen: nothing but where to start. */
export const EMPTY_CSS = "/* اكتب تنسيق الصفحة هنا، أو اختر قالب تنسيق جاهزًا */\n";

const head = (title: string) => `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <link rel="stylesheet" href="style.css">
</head>`;

export const HTML_PAGES: readonly EditorTemplate[] = Object.freeze([
  { id: "skeleton", group: "صفحات بلا تنسيق", title: "هيكل صفحة", note: "رأس، قائمة تنقّل، محتوى وتذييل: الأقسام الأساسية لكل موقع.", text: `${head("هيكل صفحة")}
<body>
  <header>
    <h1>اسم الموقع</h1>
    <p>جملة قصيرة تعرّف بالموقع.</p>
  </header>
  <nav>
    <a href="#main">الرئيسية</a>
    <a href="#about">من نحن</a>
    <a href="#contact">اتصل بنا</a>
  </nav>
  <main id="main">
    <section id="about">
      <h2>من نحن</h2>
      <p>هنا يُكتب المحتوى الأساسي للصفحة. غيّر النص وأضف فقرات جديدة.</p>
    </section>
    <section id="contact">
      <h2>اتصل بنا</h2>
      <p>الهاتف: 04-6000000</p>
    </section>
  </main>
  <footer>
    <p>جميع الحقوق محفوظة 2025</p>
  </footer>
</body>
</html>` },
  { id: "about-me", group: "صفحات بلا تنسيق", title: "صفحة شخصية", note: "صورة، فقرة، قائمة هوايات، جدول ورابط.", text: `${head("صفحتي الشخصية")}
<body>
  <header>
    <h1>مرحبًا، أنا هالة</h1>
    <p>طالبة في الصفّ الحادي عشر، أحبّ البرمجة وتصميم المواقع.</p>
  </header>
  <main>
    <section>
      <img src="images/person.png" alt="صورتي">
      <h2>عنّي</h2>
      <p>أسكن في <strong>عرابة</strong>، وأتعلّم HTML و CSS و SQL في مشروع المواقع.</p>
    </section>
    <section>
      <h2>هواياتي</h2>
      <ul>
        <li>القراءة</li>
        <li>كرة السلّة</li>
        <li>الرسم على الحاسوب</li>
      </ul>
    </section>
    <section>
      <h2>برنامجي الأسبوعي</h2>
      <table>
        <thead>
          <tr><th>اليوم</th><th>النشاط</th><th>الساعة</th></tr>
        </thead>
        <tbody>
          <tr><td>الأحد</td><td>نادي البرمجة</td><td>16:00</td></tr>
          <tr><td>الثلاثاء</td><td>تدريب كرة سلّة</td><td>17:30</td></tr>
          <tr><td>الخميس</td><td>دورة تصميم</td><td>15:00</td></tr>
        </tbody>
      </table>
    </section>
    <p><a href="#top">ارجع إلى أعلى الصفحة</a></p>
  </main>
  <footer>
    <p>صُنعت هذه الصفحة بيدي</p>
  </footer>
</body>
</html>` },
  { id: "restaurant", group: "صفحات بلا تنسيق", title: "مطعم وقائمة طعام", note: "قائمة تنقّل، أقسام، جدول أسعار، اقتباس.", text: `${head("مطعم الزيتونة")}
<body>
  <header>
    <h1>مطعم الزيتونة</h1>
    <p>أكل بيتي طازج كل يوم</p>
  </header>
  <nav>
    <a href="#menu">القائمة</a>
    <a href="#hours">ساعات العمل</a>
    <a href="#reviews">آراء الزبائن</a>
  </nav>
  <main>
    <section id="menu">
      <h2>قائمة الطعام</h2>
      <table>
        <thead>
          <tr><th>الصنف</th><th>النوع</th><th>السعر (₪)</th></tr>
        </thead>
        <tbody>
          <tr><td>حمّص</td><td>مقبّلات</td><td>18</td></tr>
          <tr><td>فلافل</td><td>مقبّلات</td><td>15</td></tr>
          <tr><td>مقلوبة</td><td>رئيسي</td><td>55</td></tr>
          <tr><td>مسخّن</td><td>رئيسي</td><td>60</td></tr>
          <tr><td>كنافة</td><td>حلويات</td><td>25</td></tr>
        </tbody>
      </table>
    </section>
    <section id="hours">
      <h2>ساعات العمل</h2>
      <ul>
        <li>الأحد – الخميس: 11:00 – 23:00</li>
        <li>الجمعة: 12:00 – 00:00</li>
        <li>السبت: مغلق</li>
      </ul>
    </section>
    <section id="reviews">
      <h2>آراء الزبائن</h2>
      <blockquote>أطيب مقلوبة أكلتها في حياتي! — سامي</blockquote>
      <blockquote>خدمة سريعة وأسعار معقولة. — لينا</blockquote>
    </section>
  </main>
  <footer>
    <p>الناصرة، شارع بولس السادس · هاتف 04-6111111</p>
  </footer>
</body>
</html>` },
  { id: "bank", group: "صفحات بلا تنسيق", title: "صفحة بنوك (من ChequeDB)", note: "جدول بيانات من قاعدة البيانات، وصورة، وقائمة مرقّمة.", text: `${head("دليل البنوك")}
<body>
  <header>
    <img src="images/bank.png" alt="بنك">
    <h1>دليل البنوك</h1>
    <p>البنوك الموجودة في قاعدة البيانات ChequeDB</p>
  </header>
  <main>
    <section>
      <h2>البنوك وفروعها</h2>
      <table>
        <thead>
          <tr><th>رقم البنك</th><th>اسم البنك</th><th>المدينة</th></tr>
        </thead>
        <tbody>
          <tr><td>10</td><td>بنك لئومي</td><td>الناصرة</td></tr>
          <tr><td>11</td><td>بنك ديسكونت</td><td>سخنين</td></tr>
          <tr><td>12</td><td>بنك هبوعليم</td><td>عرابة</td></tr>
          <tr><td>17</td><td>بنك مركنتيل</td><td>طمرة</td></tr>
          <tr><td>20</td><td>بنك مزراحي طفحوت</td><td>حيفا</td></tr>
          <tr><td>46</td><td>بنك مساد</td><td>شفاعمرو</td></tr>
        </tbody>
      </table>
    </section>
    <section>
      <h2>كيف تكتب شيكًا؟</h2>
      <ol>
        <li>اكتب التاريخ.</li>
        <li>اكتب المبلغ بالأرقام وبالكلمات.</li>
        <li>اكتب اسم المستفيد.</li>
        <li>وقّع في المكان المخصّص.</li>
      </ol>
      <img src="images/cheque.png" alt="شيك">
    </section>
  </main>
  <footer>
    <p>المعطيات للتدريب فقط</p>
  </footer>
</body>
</html>` },
  { id: "form", group: "صفحات بلا تنسيق", title: "نموذج تسجيل", note: "حقول نصّ، بريد، تاريخ، قائمة اختيار، مربّع نصّ وزرّ.", text: `${head("التسجيل للدورة")}
<body>
  <header>
    <h1>التسجيل لدورة تصميم المواقع</h1>
    <p>املأ النموذج. (في هذا المحرّر لا يُرسل النموذج إلى أيّ مكان.)</p>
  </header>
  <main>
    <form>
      <p>
        <label for="name">الاسم الكامل</label>
        <input id="name" type="text" placeholder="مثلًا: هالة نصّار">
      </p>
      <p>
        <label for="email">البريد الإلكتروني</label>
        <input id="email" type="email" placeholder="name@example.com">
      </p>
      <p>
        <label for="birth">تاريخ الميلاد</label>
        <input id="birth" type="date">
      </p>
      <p>
        <label for="level">المستوى</label>
        <select id="level">
          <option>مبتدئ</option>
          <option>متوسّط</option>
          <option>متقدّم</option>
        </select>
      </p>
      <p>
        <label for="why">لماذا تريد الدورة؟</label>
        <textarea id="why" rows="4"></textarea>
      </p>
      <p>
        <label><input type="checkbox"> أوافق على شروط الدورة</label>
      </p>
      <button type="submit">سجّلني</button>
    </form>
  </main>
  <footer>
    <p>للاستفسار: 04-6222222</p>
  </footer>
</body>
</html>` },
  { id: "article", group: "صفحات بلا تنسيق", title: "مقالة", note: "عناوين بمستويات، فقرات، صورة مع شرح، اقتباس.", text: `${head("ما هي قاعدة البيانات؟")}
<body>
  <header>
    <h1>ما هي قاعدة البيانات؟</h1>
    <p>كتبتها: سعاد حدّاد · 3 دقائق قراءة</p>
  </header>
  <main>
    <article>
      <h2>البيانات في جداول</h2>
      <p>قاعدة البيانات العلائقية تحفظ المعلومات في <strong>جداول</strong>. لكل جدول أعمدة، ولكل سجلّ صفّ.</p>
      <figure>
        <img src="images/cheque.png" alt="شيك">
        <figcaption>كل شيك سجلّ في الجدول cheque.</figcaption>
      </figure>
      <h2>المفتاح الأساسي</h2>
      <p>المفتاح الأساسي عمود لا تتكرّر قيمه، مثل رقم الهوية، فيميّز كل سجلّ عن غيره.</p>
      <h3>والمفتاح الأجنبي؟</h3>
      <p>هو عمود يشير إلى المفتاح الأساسي في جدول آخر، فيربط بين الجدولين.</p>
      <blockquote>البيانات المرتّبة اليوم توفّر ساعات من البحث غدًا.</blockquote>
    </article>
  </main>
  <footer>
    <p><a href="#top">إلى أعلى المقالة</a></p>
  </footer>
</body>
</html>` },
  { id: "shop", group: "صفحات بلا تنسيق", title: "متجر: بطاقات منتجات", note: "أقسام متشابهة بصورة وسعر وزرّ: تصلح لتجربة flex.", text: `${head("متجر الحيّ")}
<body>
  <header>
    <h1>متجر الحيّ</h1>
    <nav>
      <a href="#products">المنتجات</a>
      <a href="#offers">العروض</a>
    </nav>
  </header>
  <main id="products">
    <section class="product">
      <img src="images/shop.png" alt="دفتر">
      <h3>دفتر 100 ورقة</h3>
      <p>غلاف مقوّى وورق مسطّر.</p>
      <p class="price">12 ₪</p>
      <button type="button">أضف إلى السلّة</button>
    </section>
    <section class="product">
      <img src="images/shop.png" alt="قلم">
      <h3>علبة أقلام ملوّنة</h3>
      <p>24 لونًا للرسم والكتابة.</p>
      <p class="price">30 ₪</p>
      <button type="button">أضف إلى السلّة</button>
    </section>
    <section class="product">
      <img src="images/shop.png" alt="حقيبة">
      <h3>حقيبة مدرسية</h3>
      <p>خفيفة ولها جيوب كثيرة.</p>
      <p class="price">120 ₪</p>
      <button type="button">أضف إلى السلّة</button>
    </section>
  </main>
  <section id="offers">
    <h2>عرض الأسبوع</h2>
    <p>اشترِ دفترين واحصل على الثالث <em>مجانًا</em>.</p>
  </section>
  <footer>
    <p>متجر الحيّ · مفتوح كل يوم من 8:00 إلى 20:00</p>
  </footer>
</body>
</html>` },
] as EditorTemplate[]);

export const CSS_THEMES: readonly EditorTemplate[] = Object.freeze([
  { id: "classic", group: "قوالب تنسيق جاهزة", title: "كلاسيكي هادئ", note: "خلفية فاتحة، عناوين كحلية، جداول بحدود.", text: `/* كلاسيكي هادئ */
body {
  font-family: Tahoma, Arial, sans-serif;
  background-color: #f7f7f2;
  color: #222222;
  line-height: 1.7;
  margin: 0;
  padding: 0 24px;
}
header, footer {
  text-align: center;
  padding: 16px;
}
h1, h2, h3 {
  color: navy;
}
h2 {
  border-bottom: 2px solid navy;
  padding-bottom: 4px;
}
nav {
  text-align: center;
  margin-bottom: 16px;
}
nav a {
  margin: 0 8px;
}
a {
  color: #0b5394;
}
img {
  max-width: 160px;
}
table {
  border-collapse: collapse;
  width: 100%;
}
th, td {
  border: 1px solid #999999;
  padding: 6px 10px;
}
th {
  background-color: #dde4ee;
}
blockquote {
  border-right: 4px solid navy;
  margin: 12px 0;
  padding: 4px 12px;
  font-style: italic;
}
footer {
  color: #555555;
  font-size: 14px;
}` },
  { id: "dark", group: "قوالب تنسيق جاهزة", title: "ليلي داكن", note: "خلفية داكنة ونصّ فاتح وروابط ملوّنة.", text: `/* ليلي داكن */
body {
  font-family: "Segoe UI", Tahoma, Arial, sans-serif;
  background-color: #121826;
  color: #e6e9ef;
  line-height: 1.7;
  margin: 0;
  padding: 0 24px;
}
header {
  border-bottom: 1px solid #2c3650;
  padding: 16px 0;
}
h1 {
  color: #7cc4ff;
}
h2, h3 {
  color: #ffd479;
}
nav a, a {
  color: #8be9fd;
  text-decoration: none;
  margin-left: 12px;
}
a:hover {
  text-decoration: underline;
}
section, article, form {
  background-color: #1b2335;
  border-radius: 8px;
  padding: 12px 16px;
  margin: 16px 0;
}
img {
  max-width: 140px;
  border-radius: 8px;
}
table {
  border-collapse: collapse;
  width: 100%;
}
th, td {
  border-bottom: 1px solid #2c3650;
  padding: 8px;
  text-align: right;
}
th {
  color: #7cc4ff;
}
input, select, textarea {
  background-color: #0e1420;
  color: #e6e9ef;
  border: 1px solid #3a4766;
  border-radius: 6px;
  padding: 6px;
}
button {
  background-color: #7cc4ff;
  color: #121826;
  border: 0;
  border-radius: 6px;
  padding: 8px 16px;
  font-weight: bold;
  cursor: pointer;
}
blockquote {
  color: #b8c0d4;
  border-right: 3px solid #ffd479;
  margin: 8px 0;
  padding-right: 12px;
}
footer {
  color: #8a93a8;
  text-align: center;
}` },
  { id: "cards", group: "قوالب تنسيق جاهزة", title: "بطاقات", note: "كل قسم بطاقة بيضاء بظلّ على خلفية رمادية؛ المنتجات صفّ مرن.", text: `/* بطاقات */
body {
  font-family: Arial, sans-serif;
  background-color: #eef1f5;
  color: #1f2937;
  margin: 0;
  padding: 16px;
}
header, nav, footer {
  text-align: center;
}
nav a {
  display: inline-block;
  margin: 4px;
  padding: 6px 14px;
  background-color: white;
  border-radius: 20px;
  color: #2563eb;
  text-decoration: none;
}
main {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  justify-content: center;
}
section, article, form {
  background-color: white;
  border-radius: 12px;
  box-shadow: 0 2px 8px #c9d1dc;
  padding: 16px;
  flex: 1 1 260px;
  max-width: 520px;
}
h1 {
  color: #2563eb;
}
img {
  max-width: 100%;
  height: 120px;
  object-fit: contain;
}
.price {
  font-size: 22px;
  font-weight: bold;
  color: #16a34a;
}
button {
  background-color: #2563eb;
  color: white;
  border: 0;
  border-radius: 8px;
  padding: 8px 16px;
  cursor: pointer;
}
table {
  border-collapse: collapse;
  width: 100%;
}
th, td {
  padding: 6px;
  border-bottom: 1px solid #e5e7eb;
}
footer {
  color: #6b7280;
  margin-top: 16px;
}` },
  { id: "corporate", group: "قوالب تنسيق جاهزة", title: "رسمي بشريط علوي", note: "رأس ملوّن، قائمة تنقّل أفقية، ومحتوى في الوسط.", text: `/* رسمي بشريط علوي */
body {
  font-family: Tahoma, Arial, sans-serif;
  margin: 0;
  color: #1e293b;
  background-color: white;
}
header {
  background-color: #0f4c81;
  color: white;
  padding: 20px 32px;
}
header h1 {
  color: white;
  margin: 0;
}
nav {
  background-color: #0b3a63;
  display: flex;
  gap: 4px;
  padding: 0 32px;
}
nav a {
  color: white;
  text-decoration: none;
  padding: 12px 16px;
}
nav a:hover {
  background-color: #1565a8;
}
main {
  max-width: 900px;
  margin: 0 auto;
  padding: 16px 32px;
}
h2 {
  color: #0f4c81;
}
table {
  border-collapse: collapse;
  width: 100%;
}
th {
  background-color: #0f4c81;
  color: white;
  padding: 8px;
}
td {
  padding: 8px;
  border-bottom: 1px solid #cbd5e1;
}
tr:nth-child(even) td {
  background-color: #f1f5f9;
}
img {
  max-width: 120px;
}
button {
  background-color: #0f4c81;
  color: white;
  border: 0;
  padding: 10px 20px;
  cursor: pointer;
}
footer {
  background-color: #e2e8f0;
  text-align: center;
  padding: 12px;
  margin-top: 24px;
}
@media (max-width: 600px) {
  nav {
    flex-direction: column;
  }
  header, main {
    padding: 12px;
  }
}` },
  { id: "playful", group: "قوالب تنسيق جاهزة", title: "ملوّن مرح", note: "ألوان زاهية، زوايا دائرية، وخطّ كبير.", text: `/* ملوّن مرح */
body {
  font-family: "Comic Sans MS", Tahoma, Arial, sans-serif;
  background-color: #fff8e7;
  color: #3b2f2f;
  font-size: 18px;
  margin: 0;
  padding: 16px;
}
header {
  background-color: #ff7eb6;
  color: white;
  border-radius: 24px;
  padding: 16px;
  text-align: center;
}
h1 {
  font-size: 36px;
  margin: 0;
}
h2 {
  color: #7c3aed;
}
h3 {
  color: #ea580c;
}
nav {
  text-align: center;
  margin: 12px 0;
}
nav a {
  background-color: #ffd23f;
  color: #3b2f2f;
  border-radius: 16px;
  padding: 6px 14px;
  margin: 4px;
  text-decoration: none;
  display: inline-block;
}
section, article {
  border: 3px dashed #3ec1d3;
  border-radius: 20px;
  padding: 12px 16px;
  margin: 16px 0;
}
li {
  margin: 4px 0;
}
img {
  max-width: 120px;
  border-radius: 50%;
  border: 4px solid #ffd23f;
}
table {
  border-collapse: separate;
  border-spacing: 4px;
}
th {
  background-color: #7c3aed;
  color: white;
  border-radius: 8px;
  padding: 6px 12px;
}
td {
  background-color: #e0f7fa;
  border-radius: 8px;
  padding: 6px 12px;
}
button {
  background-color: #ff7eb6;
  color: white;
  border: 0;
  border-radius: 20px;
  padding: 10px 20px;
  font-size: 18px;
  cursor: pointer;
}
footer {
  text-align: center;
  color: #7c3aed;
}` },
  { id: "minimal", group: "قوالب تنسيق جاهزة", title: "بسيط ومقروء", note: "عمود واحد في الوسط، مسافات واسعة، بلا زخرفة.", text: `/* بسيط ومقروء */
body {
  font-family: Arial, sans-serif;
  max-width: 680px;
  margin: 0 auto;
  padding: 24px 16px;
  line-height: 1.9;
  color: #333333;
  background-color: white;
}
h1 {
  font-size: 32px;
  margin-bottom: 4px;
}
h2 {
  font-size: 22px;
  margin-top: 32px;
}
nav a {
  color: #333333;
  margin-left: 16px;
}
a {
  color: #0066cc;
}
img {
  max-width: 100%;
  height: auto;
}
table {
  border-collapse: collapse;
  width: 100%;
}
th, td {
  text-align: right;
  padding: 8px 4px;
  border-bottom: 1px solid #dddddd;
}
label {
  display: block;
  font-weight: bold;
}
input, select, textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 8px;
  border: 1px solid #bbbbbb;
}
blockquote {
  color: #666666;
  margin: 16px 0;
  font-style: italic;
}
footer {
  margin-top: 48px;
  color: #888888;
  font-size: 14px;
}` },
  { id: "nature", group: "قوالب تنسيق جاهزة", title: "أخضر طبيعي", note: "درجات الأخضر، حدود ناعمة، وجداول مخطّطة.", text: `/* أخضر طبيعي */
body {
  font-family: Tahoma, Arial, sans-serif;
  background-color: #f1f8f1;
  color: #1b3a1b;
  margin: 0;
  padding: 0 20px 20px;
}
header {
  background-color: #2e7d32;
  color: white;
  padding: 16px 20px;
  border-radius: 0 0 16px 16px;
}
h1 {
  margin: 0;
}
h2 {
  color: #2e7d32;
  border-right: 6px solid #81c784;
  padding-right: 8px;
}
nav {
  margin: 12px 0;
}
nav a {
  color: #2e7d32;
  font-weight: bold;
  margin-left: 16px;
}
section, article, form {
  background-color: white;
  border: 1px solid #c8e6c9;
  border-radius: 12px;
  padding: 12px 16px;
  margin: 12px 0;
}
table {
  border-collapse: collapse;
  width: 100%;
}
th {
  background-color: #81c784;
  padding: 6px;
}
td {
  padding: 6px;
}
tr:nth-child(even) td {
  background-color: #e8f5e9;
}
img {
  max-width: 120px;
}
button {
  background-color: #2e7d32;
  color: white;
  border: 0;
  border-radius: 8px;
  padding: 8px 18px;
  cursor: pointer;
}
blockquote {
  background-color: #e8f5e9;
  border-radius: 8px;
  margin: 8px 0;
  padding: 8px 12px;
}
footer {
  text-align: center;
  color: #4b6b4b;
}` },
  { id: "newspaper", group: "قوالب تنسيق جاهزة", title: "صحيفة", note: "خطّ بنهايات (serif)، خطوط فاصلة وعناوين كبيرة.", text: `/* صحيفة */
body {
  font-family: "Times New Roman", serif;
  background-color: #fbfaf6;
  color: #111111;
  max-width: 820px;
  margin: 0 auto;
  padding: 16px 24px;
}
header {
  text-align: center;
  border-top: 4px double #111111;
  border-bottom: 4px double #111111;
  padding: 8px 0;
}
h1 {
  font-size: 40px;
  letter-spacing: 1px;
  margin: 8px 0;
}
h2 {
  font-size: 26px;
  border-bottom: 1px solid #111111;
}
nav {
  text-align: center;
  padding: 6px 0;
  border-bottom: 1px solid #111111;
}
nav a {
  color: #111111;
  margin: 0 10px;
  text-transform: uppercase;
}
p {
  text-align: justify;
}
img {
  max-width: 200px;
  float: left;
  margin: 0 16px 8px 0;
}
figcaption {
  font-size: 13px;
  font-style: italic;
}
blockquote {
  font-size: 22px;
  text-align: center;
  border-top: 1px solid #111111;
  border-bottom: 1px solid #111111;
  margin: 16px 40px;
  padding: 8px;
}
table {
  border-collapse: collapse;
  width: 100%;
}
th, td {
  border: 1px solid #111111;
  padding: 4px 8px;
}
footer {
  clear: both;
  text-align: center;
  font-size: 13px;
  border-top: 1px solid #111111;
  margin-top: 24px;
}` },
] as EditorTemplate[]);
