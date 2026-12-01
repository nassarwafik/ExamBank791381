import { iso, type EditorTemplate } from "./types";

// WL-T (docs/enterprise-883589-web-languages-plan.md §16) — ready XML documents of different shapes: a list of records (shown as a
// table too), attributes, deep nesting, comments, CDATA, the five entities — and one document with mistakes to fix. Every document
// but the one marked `mistake` is proven well-formed by the editor's own parser (webLabTemplates.wl.test.tsx).
const G = {
  records: "قوائم سجلّات (تظهر جدولًا أيضًا)",
  shapes: "أشكال مختلفة",
  fix: "للتصحيح",
} as const;

export const XML_TEMPLATES: readonly EditorTemplate[] = Object.freeze([
  { id: "banks", group: G.records, title: "البنوك", note: "قائمة سجلّات بسيطة من قاعدة البيانات ChequeDB.", text: `<?xml version="1.0" encoding="utf-8"?>
<Banks>
  <Bank>
    <bankCode>10</bankCode>
    <bankName>بنك لئومي</bankName>
    <bankCity>الناصرة</bankCity>
  </Bank>
  <Bank>
    <bankCode>11</bankCode>
    <bankName>بنك ديسكونت</bankName>
    <bankCity>سخنين</bankCity>
  </Bank>
  <Bank>
    <bankCode>12</bankCode>
    <bankName>بنك هبوعليم</bankName>
    <bankCity>عرابة</bankCity>
  </Bank>
</Banks>` },
  { id: "persons", group: G.records, title: "الأشخاص", note: "سجلّات أشخاص، أحدها بلا عمر (عنصر فارغ).", text: `<?xml version="1.0" encoding="utf-8"?>
<Persons>
  <Person>
    <PersonID>066214454</PersonID>
    <FirstName>ماهر</FirstName>
    <LastName>زعبي</LastName>
    <Age>34</Age>
    <Village>عرابة</Village>
  </Person>
  <Person>
    <PersonID>093848365</PersonID>
    <FirstName>لينا</FirstName>
    <LastName>خوري</LastName>
    <Age>41</Age>
    <Village>سخنين</Village>
  </Person>
  <Person>
    <PersonID>114077102</PersonID>
    <FirstName>سامي</FirstName>
    <LastName>شحادة</LastName>
    <Age/>
    <Village>المغار</Village>
  </Person>
</Persons>` },
  { id: "cheques-attributes", group: G.records, title: "شيكات بخصائص", note: "الرقم والحالة والعملة خصائص (attributes)، والباقي عناصر.", text: `<?xml version="1.0" encoding="utf-8"?>
<!-- الخاصية تُكتب داخل وسم الفتح: اسم="قيمة" -->
<Cheques bank="10">
  <Cheque code="1333072" repaid="true">
    <Date>2023-01-01</Date>
    <Amount currency="ILS">1500.00</Amount>
  </Cheque>
  <Cheque code="1333084" repaid="true">
    <Date>2023-01-01</Date>
    <Amount currency="ILS">2500.00</Amount>
  </Cheque>
  <Cheque code="1345350" repaid="false">
    <Date>2023-02-05</Date>
    <Amount currency="ILS">15000.00</Amount>
  </Cheque>
</Cheques>` },
  { id: "menu", group: G.records, title: "قائمة طعام", note: "أصناف بأسعار، وخاصية للنوع.", text: `<?xml version="1.0" encoding="utf-8"?>
<Menu restaurant="مطعم الزيتونة">
  <Dish type="مقبّلات">
    <Name>حمّص</Name>
    <Price>18</Price>
    <Vegetarian>نعم</Vegetarian>
  </Dish>
  <Dish type="رئيسي">
    <Name>مقلوبة</Name>
    <Price>55</Price>
    <Vegetarian>لا</Vegetarian>
  </Dish>
  <Dish type="حلويات">
    <Name>كنافة</Name>
    <Price>25</Price>
    <Vegetarian>نعم</Vegetarian>
  </Dish>
</Menu>` },

  { id: "library", group: G.shapes, title: "مكتبة: كتب ومؤلّفون", note: "تداخل: كتاب فيه قائمة مؤلّفين، وخصائص للّغة والرقم.", text: `<?xml version="1.0" encoding="utf-8"?>
<Library name="مكتبة المدرسة">
  <Book id="B1" lang="ar">
    <Title>أساسيات قواعد البيانات</Title>
    <Authors>
      <Author>سعاد حدّاد</Author>
      <Author>وليد عمر</Author>
    </Authors>
    <Year>2021</Year>
    <Copies available="3">5</Copies>
  </Book>
  <Book id="B2" lang="en">
    <Title>Learning XML</Title>
    <Authors>
      <Author>Erik Ray</Author>
    </Authors>
    <Year>2003</Year>
    <Copies available="0">2</Copies>
  </Book>
</Library>` },
  { id: "school", group: G.shapes, title: "صفّ دراسي وعلامات", note: "تداخل أعمق: صفّ ← طلّاب ← طالب ← علامات ← علامة.", text: `<?xml version="1.0" encoding="utf-8"?>
<School name="ثانوية الأمل">
  <Class grade="11" section="2">
    <Teacher>أ. منى خليل</Teacher>
    <Students>
      <Student id="S01">
        <Name>آدم</Name>
        <Grades>
          <Grade subject="رياضيات">92</Grade>
          <Grade subject="حاسوب">98</Grade>
        </Grades>
      </Student>
      <Student id="S02">
        <Name>جنى</Name>
        <Grades>
          <Grade subject="رياضيات">87</Grade>
          <Grade subject="حاسوب">95</Grade>
        </Grades>
      </Student>
    </Students>
  </Class>
</School>` },
  { id: "contacts", group: G.shapes, title: "دفتر عناوين", note: "تعليقات، وعنصر يتكرّر عددًا مختلفًا من المرّات.", text: `<?xml version="1.0" encoding="utf-8"?>
<!-- دفتر عناوين: لكل شخص هاتف واحد أو أكثر -->
<Contacts>
  <Contact>
    <Name>رنا دراوشة</Name>
    <Phone kind="نقّال">050-1234567</Phone>
    <Phone kind="بيت">04-6543210</Phone>
    <Email>rana@example.com</Email>
  </Contact>
  <Contact>
    <Name>باسل حلبي</Name>
    <Phone kind="نقّال">052-7654321</Phone>
    <!-- لا بريد إلكتروني لباسل -->
  </Contact>
</Contacts>` },
  { id: "news", group: G.shapes, title: "أخبار مع CDATA", note: iso("CDATA تحفظ نصًّا فيه `<` و `&` كما هو."), text: `<?xml version="1.0" encoding="utf-8"?>
<News>
  <Item date="2025-11-30">
    <Headline>افتتاح مختبر الحاسوب</Headline>
    <Body><![CDATA[المختبر الجديد فيه 30 حاسوبًا & شاشة كبيرة. شرط الدخول: العمر < 18 مع مرافق.]]></Body>
  </Item>
  <Item date="2025-12-01">
    <Headline>مسابقة البرمجة</Headline>
    <Body><![CDATA[سجّل قبل <الأحد> القادم.]]></Body>
  </Item>
</News>` },
  { id: "entities", group: G.shapes, title: "رموز خاصّة (entities)", note: iso("`&lt;` و `&gt;` و `&amp;` و `&quot;` و `&apos;` بدل الرموز نفسها."), text: `<?xml version="1.0" encoding="utf-8"?>
<!-- داخل النص لا يُكتب < ولا & مباشرة: تُكتب &lt; و &amp; -->
<Rules>
  <Rule>المبلغ &lt; 1000 يُدفع نقدًا</Rule>
  <Rule>المبلغ &gt;= 1000 يُدفع بشيك</Rule>
  <Rule>شركة «خوري &amp; أولاده»</Rule>
  <Rule note="قال: &quot;مرحبًا&quot; و &apos;أهلًا&apos;">علامات الاقتباس داخل الخاصية</Rule>
</Rules>` },

  { id: "broken", group: G.fix, title: "وثيقة فيها أخطاء — أصلحها", note: "ستة أخطاء شائعة. المحرّر يقول أوّلها وسطره؛ أصلح واحدًا بعد واحد.", mistake: true, text: `<?xml version="1.0" encoding="utf-8"?>
<!-- في هذه الوثيقة ستة أخطاء. أصلحها حتى تصبح سليمة -->
<Students>
  <Student id=S01>
    <Name>آدم</name>
    <Age>16</Age>
  </Student>
  <Student id="S02">
    <Name>جنى & ريم</Name>
    <Age>17
  </Student>
  <2Student id="S03">
    <Name>يوسف</Name>
  </2Student>
</Students>
<Teachers/>` },
] as EditorTemplate[]);
