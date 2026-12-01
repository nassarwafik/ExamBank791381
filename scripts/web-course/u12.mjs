// Unit 12 — XML 2.3: XML للمعطيات
import { P, H, DEF, TIP, REM, NOTE, SUM, LIST, TABLE, CODE, XML, XMLTASK, X, MC, TF, MATCH, CLASSIFY, QUESTIONS } from "./dsl.mjs";

export default {
  n: 12,
  title: "2.3 XML للمعطيات",
  short: "XML للمعطيات",
  description: "كتابة سجلّ من جدول بصيغة XML، وجدول كامل كقائمة سجلّات، ومتى نختار عنصرًا ومتى خاصية. ثم قراءة XML كما يظهر في المشروع: رسالة SOAP، الملف web.config، وفكرة المخطّط XSD.",
  lessons: [
    {
      title: "من الجدول إلى XML",
      pages: [
        {
          title: "سجلّ واحد بصيغة XML",
          objective: "أن يكتب الطالب سجلًّا من جدول بصيغة XML: عنصر للسجلّ، وفي داخله عنصر لكل حقل.",
          keywords: ["سجلّ", "حقل", "عنصر", "جدول"],
          blocks: [
            H("كيف نكتب سجلًّا بصيغة XML؟", 2),
            P("في فصل `SQL` رأينا جدول البنوك. هذا سجلّ واحد منه:"),
            TABLE(["bankCode", "bankName", "bankCity"], [
              ["10", "بنك لئومي", "الناصرة"],
            ], { caption: "سجلّ من الجدول Banks", ltr: [0] }),
            P("لنكتبه بصيغة `XML` نتبع قاعدة بسيطة: **عنصر واحد للسجلّ** كله، وفي داخله **عنصر لكل حقل**. اسم العنصر هو اسم الحقل، ومحتواه هو القيمة."),
            XML("السجلّ نفسه بصيغة XML", `
              <Bank>
                <bankCode>10</bankCode>
                <bankName>بنك لئومي</bankName>
                <bankCity>الناصرة</bankCity>
              </Bank>
            `, { ask: "قارن بين الجدول والوثيقة: كل عمود صار عنصرًا. غيّر المدينة إلى سخنين." }),
            TABLE(["في الجدول", "في XML"], [
              ["السجلّ (الصف)", "عنصر يحوي كل شيء، مثل Bank"],
              ["اسم الحقل (العمود)", "اسم عنصر في داخله، مثل bankName"],
              ["القيمة", "محتوى ذلك العنصر، مثل بنك لئومي"],
            ], { caption: "من الجدول إلى XML" }),
            REM("الأسماء نفسها", "اكتب أسماء العناصر **مثل أسماء الحقول في الجدول تمامًا** (والأحرف الكبيرة والصغيرة مهمّة). هكذا يعرف البرنامج أي عنصر يذهب إلى أي حقل."),
            XMLTASK("مهمة: حوّل هذا الصف إلى XML", {
              ask: "هذا سجلّ من الجدول Persons: PersonID = 066214454، PersonFirstName = ماهر، PersonLastName = زعبي، PersonAge = 34، PersonVillage = عرابة. أكمل الوثيقة: عنصر لكل حقل.",
              start: `
                <Person>
                  <PersonID>066214454</PersonID>
                </Person>
              `,
              answer: `
                <Person>
                  <PersonID>066214454</PersonID>
                  <PersonFirstName>ماهر</PersonFirstName>
                  <PersonLastName>زعبي</PersonLastName>
                  <PersonAge>34</PersonAge>
                  <PersonVillage>عرابة</PersonVillage>
                </Person>
              `,
              goals: [
                X.well(),
                X.text("Person/PersonID", "PersonID فيه 066214454", "066214454"),
                X.text("Person/PersonFirstName", "PersonFirstName فيه ماهر", "ماهر"),
                X.text("Person/PersonLastName", "PersonLastName فيه زعبي", "زعبي"),
                X.text("Person/PersonAge", "PersonAge فيه 34", "34"),
                X.text("Person/PersonVillage", "PersonVillage فيه عرابة", "عرابة"),
              ],
              hints: ["كل حقل سطر واحد، مثل السطر الموجود: `<PersonID>066214454</PersonID>`", "السطر التالي: `<PersonFirstName>ماهر</PersonFirstName>`", "انسخ أسماء الحقول من نص المهمة حتى لا تخطئ في حرف."],
            }),
          ],
        },
        {
          title: "جدول كامل: قائمة سجلّات",
          objective: "أن يكتب الطالب جدولًا كاملًا بصيغة XML: جذر يحوي عنصرًا لكل سجلّ، ويعرضه في المحرّر كجدول.",
          keywords: ["قائمة سجلّات", "جذر", "جدول"],
          blocks: [
            H("من سجلّ واحد إلى جدول كامل", 2),
            P("في الجدول سجلّات كثيرة، وللوثيقة جذر واحد. الحل: **الجذر هو الجدول**، وفي داخله **عنصر لكل سجلّ**، وكل العناصر بالاسم نفسه."),
            XML("الجدول Banks بصيغة XML", `
              <?xml version="1.0" encoding="utf-8"?>
              <Banks>
                <Bank>
                  <bankCode>10</bankCode>
                  <bankName>بنك لئومي</bankName>
                  <bankCity>الناصرة</bankCity>
                </Bank>
                <Bank>
                  <bankCode>12</bankCode>
                  <bankName>بنك هبوعليم</bankName>
                  <bankCity>عرابة</bankCity>
                </Bank>
                <Bank>
                  <bankCode>46</bankCode>
                  <bankName>بنك مساد</bankName>
                  <bankCity>شفاعمرو</bankCity>
                </Bank>
              </Banks>
            `, { ask: "اضغط «جدول» فوق الشجرة: المحرّر يعرض الوثيقة كجدول، لأنها قائمة سجلّات بالشكل نفسه. هذا ما تفعله البرامج عندما تقرأ XML." }),
            NOTE("حقل بلا قيمة", "إن كان الحقل فارغًا في الجدول (`NULL`)، نكتب عنصرًا فارغًا: `<bankCity/>`، أو لا نكتب العنصر أصلًا."),
            XMLTASK("مهمة: أضف سجلًّا ثالثًا", {
              ask: "هذه قائمة أنواع العمل من الجدول WorkKinds. أضف سجلًّا ثالثًا: kindCode = 3 و kindName = محاماة. ثم اضغط «جدول» وتأكّد.",
              start: `
                <WorkKinds>
                  <WorkKind>
                    <kindCode>1</kindCode>
                    <kindName>مواد بناء</kindName>
                  </WorkKind>
                  <WorkKind>
                    <kindCode>2</kindCode>
                    <kindName>تصليح سيارات</kindName>
                  </WorkKind>
                </WorkKinds>
              `,
              answer: `
                <WorkKinds>
                  <WorkKind>
                    <kindCode>1</kindCode>
                    <kindName>مواد بناء</kindName>
                  </WorkKind>
                  <WorkKind>
                    <kindCode>2</kindCode>
                    <kindName>تصليح سيارات</kindName>
                  </WorkKind>
                  <WorkKind>
                    <kindCode>3</kindCode>
                    <kindName>محاماة</kindName>
                  </WorkKind>
                </WorkKinds>
              `,
              goals: [
                X.well(),
                X.records("الوثيقة قائمة من ثلاثة سجلّات، في كل واحد kindCode و kindName", { min: 3, columns: ["kindCode", "kindName"] }),
                X.text("WorkKinds/WorkKind/kindCode", "أحد السجلّات رمزه 3", "3"),
                X.text("WorkKinds/WorkKind/kindName", "أحد السجلّات اسمه محاماة", "محاماة"),
              ],
              hints: ["انسخ عنصر WorkKind كاملًا وألصقه قبل `</WorkKinds>`.", "غيّر الرمز إلى 3 والاسم إلى محاماة."],
            }),
          ],
        },
      ],
    },
    {
      title: "عنصر أم خاصية؟",
      pages: [
        {
          title: "طريقتان لكتابة المعلومة",
          objective: "أن يكتب الطالب المعلومة نفسها مرة عنصرًا ومرة خاصية، ويختار بينهما بحسب القاعدة.",
          keywords: ["عنصر", "خاصية", "Attribute", "Element"],
          blocks: [
            H("عنصر أم خاصية؟", 2),
            P("رمز البنك يمكن أن نكتبه بطريقتين. الاثنتان سليمتان:"),
            CODE(`
              عنصر:    <Bank>
                         <bankCode>10</bankCode>
                         <bankName>بنك لئومي</bankName>
                       </Bank>

              خاصية:   <Bank code="10">
                         <bankName>بنك لئومي</bankName>
                       </Bank>
            `),
            TABLE(["", "عنصر", "خاصية"], [
              ["أين تُكتب؟", "بين وسم فتح ووسم إغلاق", "داخل وسم الفتح"],
              ["كم مرة؟", "يمكن أن يتكرّر", "مرة واحدة في الوسم"],
              ["ماذا تحوي؟", "نصًّا أو عناصر أخرى", "قيمة قصيرة فقط"],
            ], { caption: "الفرق بين العنصر والخاصية" }),
            DEF("القاعدة العملية", "**المعطيات نكتبها عناصر**. الخاصية نتركها لمعلومة قصيرة **تعرّف** العنصر، مثل رمزه أو رقمه. وإن تردّدت: اكتب عنصرًا."),
            XML("بنوك رمزها خاصية", `
              <Banks>
                <Bank code="10">
                  <bankName>بنك لئومي</bankName>
                  <bankCity>الناصرة</bankCity>
                </Bank>
                <Bank code="12">
                  <bankName>بنك هبوعليم</bankName>
                  <bankCity>عرابة</bankCity>
                </Bank>
              </Banks>
            `, { ask: "اضغط «جدول»: الخاصية code صارت عمودًا مثل العناصر، ومكتوب بجانب اسمها «خاصية»." }),
            XMLTASK("مهمة: اجعل الرمز خاصية", {
              ask: "في هذه القائمة رمز البنك مكتوب عنصرًا (bankCode). اجعله خاصية اسمها code في وسم الفتح `<Bank>`، واحذف العنصر bankCode. الاسم bankName يبقى عنصرًا.",
              start: `
                <Banks>
                  <Bank>
                    <bankCode>10</bankCode>
                    <bankName>بنك لئومي</bankName>
                  </Bank>
                  <Bank>
                    <bankCode>12</bankCode>
                    <bankName>بنك هبوعليم</bankName>
                  </Bank>
                </Banks>
              `,
              answer: `
                <Banks>
                  <Bank code="10">
                    <bankName>بنك لئومي</bankName>
                  </Bank>
                  <Bank code="12">
                    <bankName>بنك هبوعليم</bankName>
                  </Bank>
                </Banks>
              `,
              goals: [
                X.well(),
                X.attr("Banks/Bank", "code", "لكل بنك خاصية code"),
                X.count("Banks/Bank/bankCode", "لم يبقَ عنصر bankCode", { min: 0, max: 0 }),
                X.count("Banks/Bank/bankName", "الاسم bankName بقي عنصرًا في البنكَين", { min: 2 }),
              ],
              hints: ["البنك الأول يصير: `<Bank code=\"10\">`", "لا تنسَ علامتَي الاقتباس حول القيمة.", "احذف السطرين اللذين فيهما `<bankCode>`."],
            }),
            CLASSIFY("في مشروع فيه جدول زبائن: ماذا تكتب عنصرًا، وماذا يمكن أن يكون خاصية؟", ["عنصر", "خاصية"], [
              ["اسم الزبون", 0], ["الرقم التعريفي للزبون (id)", 1], ["عنوان الزبون", 0], ["ملاحظة طويلة عن الزبون", 0],
            ], "المعطيات (الاسم، العنوان، الملاحظة) عناصر. الرقم الذي يعرّف السجلّ يمكن أن يكون خاصية."),
          ],
        },
      ],
    },
    {
      title: "XML في المشروع",
      pages: [
        {
          title: "رسالة SOAP",
          objective: "أن يقرأ الطالب جواب خدمة ويب مكتوبًا بـ XML، ويجد فيه المعطيات التي عادت.",
          keywords: ["SOAP", "Envelope", "Body", "خدمة ويب"],
          blocks: [
            H("ماذا تعيد خدمة الويب؟", 2),
            P("عندما تطلب الصفحة من خدمة الويب قائمة البنوك، يعود الجواب **وثيقة XML**. خدمات `SOAP` تضع الجواب داخل **ظرف** (`Envelope`)، وفي الظرف **جسم** (`Body`)، وفي الجسم المعطيات."),
            XML("جواب خدمة ويب (للقراءة)", `
              <?xml version="1.0" encoding="utf-8"?>
              <soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
                <soap:Body>
                  <GetBanksResponse>
                    <GetBanksResult>
                      <Bank>
                        <bankCode>10</bankCode>
                        <bankName>بنك لئومي</bankName>
                      </Bank>
                      <Bank>
                        <bankCode>12</bankCode>
                        <bankName>بنك هبوعليم</bankName>
                      </Bank>
                    </GetBanksResult>
                  </GetBanksResponse>
                </soap:Body>
              </soap:Envelope>
            `, { ask: "اقرأ الشجرة من الجذر إلى الداخل: الظرف، ثم الجسم، ثم جواب العملية GetBanks، ثم البنكان." }),
            LIST([
              ["soap:Envelope", "الظرف: الجذر الذي يحوي الرسالة كلها."],
              ["soap:Body", "الجسم: فيه الجواب."],
              ["GetBanksResponse", "جواب العملية `GetBanks` التي كتبناها في خدمة الويب."],
              ["Bank", "المعطيات نفسها: قائمة سجلّات، كما تعلّمنا."],
            ]),
            TIP("لا تكتبها بيدك", "رسالة `SOAP` **لا نكتبها نحن**: `Visual Studio` وخدمة الويب يبنيانها ويقرآنها. المهمّ أن تعرف **قراءتها** عندما تفحص خدمة الويب وترى الجواب."),
            REM("البادئة soap قبل اسم الوسم", "الجزء `soap:` قبل اسم الوسم يقول إن هذا الوسم من لغة `SOAP` وليس من معطياتنا. يكفي أن تعرف ذلك؛ التفاصيل خارج هذه المادة."),
            MC("في جواب SOAP أعلاه، في أي عنصر توجد معطيات البنوك؟", ["في الجذر مباشرة", "*داخل soap:Body", "في السطر `<?xml … ?>`", "في خاصية xmlns:soap"], "الظرف Envelope يحوي الجسم Body، والمعطيات داخل الجسم."),
          ],
        },
        {
          title: "الملف web.config والمخطّط XSD",
          objective: "أن يقرأ الطالب جزءًا من web.config، ويشرح بكلماته ما المخطّط (XSD) وما الفرق بين وثيقة سليمة ووثيقة صالحة.",
          keywords: ["web.config", "connectionString", "XSD", "Schema", "valid"],
          blocks: [
            H("الملف web.config", 2),
            P("في كل مشروع موقع في `Visual Studio` ملف اسمه `web.config`: **إعدادات الموقع**. هو وثيقة `XML`. من أهم ما فيه: **أين قاعدة البيانات** (سلسلة الاتصال، Connection String)."),
            XML("جزء من web.config (للقراءة)", `
              <?xml version="1.0" encoding="utf-8"?>
              <configuration>
                <connectionStrings>
                  <add name="ChequeDB" connectionString="Data Source=(LocalDB)\\MSSQLLocalDB;AttachDbFilename=|DataDirectory|\\ChequeDB.mdf;Integrated Security=True" />
                </connectionStrings>
              </configuration>
            `, { ask: "هنا المعلومات مكتوبة خصائص: name هو اسم سلسلة الاتصال، و connectionString يقول أين ملف قاعدة البيانات `(ChequeDB.mdf)`." }),
            NOTE("انتبه عند التعديل", "`web.config` وثيقة `XML`، فكل القواعد تنطبق عليه. علامة اقتباس ناقصة أو وسم لم يُغلق، والموقع كله **لا يعمل**."),
            H("المخطّط `(Schema / XSD)`", 2),
            P("الوثيقة السليمة تتبع قواعد الكتابة. لكن هل فيها **العناصر التي نتوقّعها**؟ وثيقة بنوك فيها `<Color>` بدل `<bankName>` سليمة في الكتابة، وخاطئة في المعنى. من يفحص ذلك؟"),
            DEF("المخطّط (Schema)", "وثيقة تقول **ما المسموح** في وثائقنا: أي عناصر، بأي ترتيب، وما نوع كل قيمة. يُكتب بلغة اسمها `XSD`، والمخطّط نفسه وثيقة `XML`."),
            TABLE(["", "معناها", "من يفحصها؟"], [
              ["وثيقة سليمة (well-formed)", "مكتوبة بحسب قواعد الكتابة السبع", "كل برنامج يقرأ XML"],
              ["وثيقة صالحة (valid)", "سليمة، وفيها بالضبط ما يطلبه المخطّط", "برنامج معه المخطّط"],
            ], { caption: "سليمة وصالحة" }),
            P("هذا مخطّط صغير. لا نكتب مخطّطات في هذه المادة؛ حاول فقط أن **تقرأه**: يقول إن العنصر `Bank` فيه عنصران بالترتيب: `bankCode` وهو عدد صحيح، و `bankName` وهو نص."),
            CODE(`
              <xs:element name="Bank">
                <xs:complexType>
                  <xs:sequence>
                    <xs:element name="bankCode" type="xs:int" />
                    <xs:element name="bankName" type="xs:string" />
                  </xs:sequence>
                </xs:complexType>
              </xs:element>
            `),
            TIP("من يكتب المخطّط؟", "في المشروع `Visual Studio` يبني المخطّطات وحده عندما يحتاجها. يكفي أن تعرف **ما هو المخطّط** ولماذا يوجد."),
            SUM("خلاصة الفصل", "سجلّ = عنصر، وحقل = عنصر في داخله · جدول = جذر فيه عنصر لكل سجلّ · المعطيات عناصر، والمعرّف يمكن أن يكون خاصية · رسالة `SOAP` و `web.config` وثائق `XML` نقرؤها · المخطّط `XSD` يقول ما المسموح في الوثيقة."),
          ],
        },
      ],
    },
    QUESTIONS([
      MC("نكتب سجلًّا من جدول بصيغة XML. ماذا يصير كل حقل؟", ["تعليقًا", "*عنصرًا اسمه اسم الحقل ومحتواه القيمة", "وثيقة جديدة", "سطر `<?xml … ?>`"], "عنصر واحد للسجلّ، وفي داخله عنصر لكل حقل."),
      MC("جدول فيه 30 سجلًّا نكتبه وثيقة XML واحدة. كم عنصر جذر فيها؟", ["30", "لا يوجد", "*واحد، وفي داخله 30 عنصرًا", "اثنان"], "للوثيقة جذر واحد دائمًا: هو الجدول، وفي داخله عنصر لكل سجلّ."),
      MATCH("صِل كل اسم بمعناه.", [
        ["soap:Envelope", "الظرف: جذر رسالة خدمة الويب"],
        ["soap:Body", "الجسم: فيه الجواب والمعطيات"],
        ["web.config", "ملف إعدادات الموقع، وفيه سلسلة الاتصال"],
        ["XSD", "لغة المخطّط: تقول ما المسموح في الوثيقة"],
      ], "رسالة SOAP ظرف فيه جسم. web.config إعدادات الموقع. XSD يكتب به المخطّط."),
      TF("كل وثيقة سليمة (well-formed) هي أيضًا وثيقة صالحة (valid).", false, "السليمة تتبع قواعد الكتابة فقط. الصالحة سليمة وفيها أيضًا ما يطلبه المخطّط."),
      MC("بحسب القاعدة العملية: أي معلومة يمكن أن نكتبها خاصية؟", ["اسم الزبون الكامل", "عنوان الزبون", "*الرقم الذي يعرّف السجلّ", "ملاحظة طويلة"], "المعطيات نكتبها عناصر. الخاصية لمعلومة قصيرة تعرّف العنصر، مثل رمزه."),
    ]),
  ],
};
