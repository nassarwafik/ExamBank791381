# AUTO-I2 — «آلة من صورة»: المكدّس وتورنغ، مواضع الحالات، وما يُراجَع أولًا

> المرحلة الثانية من «آلة من صورة» (الأولى: `docs/enterprise-automata-image-i1.md`). قرار المالك (2026-12-11): الخطة المقترحة
> موافَق عليها — I2 = الدقة والمواضع وأوتومات المكدّس وآلة تورنغ وعلامات الشك. I3 (للطلاب) **غير موافَق عليها**.
> طلب المالك (2026-12-12): «ابدأ المرحلة I2».

| البند | القيمة |
|---|---|
| المرحلة | AUTO-I2 |
| Baseline | `origin/main` = `69af66d1` (دمج #895) |
| النوع | منتج (مختبر الآلات) — توسيع مسار API مدفوع قائم؛ **لا صلاحية جديدة ولا مسار جديد** |
| ما لا يتغير | الصلاحية `learning.automatonImage.use` وحزمها، وضع الصلاحيات، حدّ المعدّل، حدّ الحجم، ما يغادر الجهاز، مختبر الطالب، مختبر الامتحان، صيغة ملف الآلة، قارئ المقرر الصارم |

## 1. ما يتغير عند المعلم

1. **تُقرأ الأنواع التي يفتحها المختبر كلها**: الأوتومات المنتهي (كما في I1) و**أوتومات المكدّس** و**آلة تورنغ**. قبل التأكيد يُقال
   له بالنص أي الأنواع يقرؤها **هذا** المختبر («يُقرأ من الصورة ما يفتحه هذا المختبر: …»). فعل «آلة من صورة…» صار يظهر أيضًا في
   مختبر كتاب لا يفتح إلا المكدّس أو تورنغ.
2. **الحالات تُرسم بترتيبها في الصورة** حين تُقرأ مواضعها كلها، وتقول المراجعة أيّ الحالين وقع: «الحالات مرسومة بترتيبها في
   الصورة» أو «لم تُؤخذ أماكن الحالات من الصورة: رتّبها المختبر، وحرّكها كما تشاء».
3. **«راجِع هذه أولًا»**: في لوحة المراجعة أسماء الحالات والأسهم التي لم تُقرأ بثقة أو قُرئت ناقصة. في الاستوديو (حاسوب، ملء
   الشاشة) الاسم زرّ يختار الحالة على الرسم بجانب اللوحة (زرّ السهم يختار الحالة التي يخرج منها)؛ في اللوحة العائمة والهاتف أسماء
   فقط. العلامات **تتبع الآلة**: حالة أو سهم يحذفه المعلم لا يبقى مذكورًا. ويُقال معها دائمًا: «العلامة تلميح فقط: ما لا علامة
   عليه يُقارَن بالصورة أيضًا».
4. نوع لا يفتحه هذا المختبر (صورة مكدّس في مختبر لا يفتح إلا المنتهي): يُقال اسمه، **ولا تتغير آلة المختبر**، ولا «أعد المحاولة».

كل ما في I1 باقٍ: لا إرسال قبل التأكيد، طلب واحد، «أعد آلتي السابقة»، الرفوض، مكان اللوحة.

## 2. لمن ومن يُسمح — بلا تغيير

المسار نفسه `POST /api/automaton-image`، بالحراسة نفسها وبالترتيب نفسه: جلسة معلم ← الصلاحية المدفوعة
`learning.automatonImage.use` **قبل قراءة الجسم** ← حدّ `ai-vision` (30 في الساعة). لم يُضف سطر صلاحية ولا حزمة ولا إسناد. الواجهة
عرض فقط كما كانت؛ الشرط الوحيد الذي تغيّر فيها: لم يعد يُشترط أن يفتح المختبر أوتوماتًا منتهيًا (`files` وقارئ الصور باقيان).
طفرات I1 على الحراسة أُعيدت كلها على هذا الرأس (§12).

**نداء واحد للمزوّد لكل صورة كما كان.** الشكل المطلوب زاد حقولًا (موضع الحالة، علامة الشك، تسميات السهم كما كُتبت)؛ لا نداء ثانٍ
للتحقق ولا إعادة محاولة.

## 3. القاعدة: النموذج ينسخ، والخادم يفسّر

في I1 كان النموذج يعطي رموز السهم. في I2 يُطلب منه أن **ينسخ ما كُتب على السهم كما كُتب** (`labels`)، والتفسير كله في الخادم
(`api/src/lib/automaton-image.js`) بقواعد ثابتة تُختبر بلا مزوّد. ما لا تكتبه صيغة المادة **يُسقط ويُعدّ ويُقال، ولا يُحوَّل إلى حركة
أخرى**. والكلمة الأخيرة لقارئ المقرر الصارم كما كانت.

الشكل المغلق الجديد (`automaton_diagram_reading_v2`): الحالة = الاسم، بداية، قبول، ملاحظة، `x`، `y`، `unsure`؛ السهم = من، إلى،
`labels`، `unsure`.

## 4. أوتومات المكدّس

صيغة المادة (قارئ المقرر): حركة = رمز يُقرأ من الكلمة، قمة المكدّس، وإحدى ثلاث عمليات — «ادفع»، «اسحب»، «بلا تغيير» — والآلة حتمية.

**تسمية بكلمة المادة** («ادفع a,⏊/S»، «اسحب b,S/S»، «بلا تغيير c,S/»؛ وكذلك `push` / `pop`): الحركة كما كُتبت. كلمة مع ما لا
تعنيه (دفع لا شيء، دفع ⏊ من جديد، دفع أكثر من 8، سحب القاع، «اسحب» وبعد الشرطة رمز آخر، «بلا تغيير» وبعدها رمز آخر) تُسقط.

**تسمية بلا كلمة** (طريقة الكتب الأخرى: `a,A→BA`، `a,A/BA`، `a;A;BA`): القمة A **تُستبدل** بما بعدها، وأقصى اليسار هو القمة
الجديدة. يُقرأ منها فقط ما تقوله عمليات المادة الثلاث تمامًا:

| المكتوب | المعنى | في صيغة المادة |
|---|---|---|
| `b,A→ε` (أو لا شيء) | A تُزال | اسحب (والقاع لا يُسحب: تُسقط) |
| `c,A→A` | لا تغيير | بلا تغيير |
| `a,A→BCA` | B ثم C فوق A، وB القمة | ادفع `CB` (المادة تكتب الدفع من الأسفل إلى الأعلى) |
| `a,A→B`، `a,A→AB` | رمز آخر مكان القمة | **تُسقط** (لا تكتبها صيغة المادة) |
| `a,ε→A` | لا تنظر إلى القمة | **تُسقط** |

وحين تُقرأ حركة بهذه الطريقة يُقال ذلك في الملاحظات: «حركات كُتبت بلا «ادفع» أو «اسحب» قُرئت استبدالًا لقمة المكدّس، وأقصى اليسار
فيها هو القمة الجديدة: راجعها.» — لأن كتابًا قد يكتب القمة من اليمين، والخادم لا يستطيع أن يعرف.

**ما يُسقط ويُعدّ بسببه:** حركة تقرأ ε (المكدّس في المادة يقرأ رمزًا في كل حركة)؛ حركة لا تكتبها الصيغة (الجدول)؛ تسمية ليست حركة؛
حركة ثانية **مختلفة** للحالة نفسها والرمز نفسه والقمة نفسها (تُبقى الأولى ويُقال)؛ ما زاد عن 12 رمز إدخال أو 240 انتقالًا. الحركة
نفسها مكتوبة مرتين (ومنها سحب مكتوب بالطريقتين) حركة واحدة.

**علامة القاع:** `⏊` و`⊥` و`┴` و`⟂` تُكتب `⏊`. و`Z0`/`Z₀` تُعدّ قاعًا **فقط حيث كُتبت القمة هكذا**. الحروف تبقى حروفًا (`$`، `Z`):
ماذا يعني حرف في الصورة يقوله المعلم لا الخادم.

## 5. آلة تورنغ

حركة = الرمز المقروء، الرمز المكتوب، الاتجاه. تُقرأ `a/b,R` و`a→b,L` و`a;b,R` و`a,b,R` و`a/b R`، والاتجاه `L`/`R`/`S` (و`N` = `S`،
والسهمان ←/→)، والمختصر `a→R` (الرمز يبقى كما هو). أي شيء آخر ليس حركة: يُسقط ويُعدّ.

- **الفراغ**: `∆` و`Δ` و`⊔` و`□` و`␣` وأشباهها تُكتب `∆`. **علامة بداية الشريط**: `├` و`⊢` و`▷` و`¢` تُكتب `├`. الحروف تبقى
  حروفًا: `B` و`_` لا يُحوَّلان (قد يكونان فراغًا في كتاب، والخادم لا يخمّن).
- **قواعد المادة على `├`** (لا يُكتب فوقها، لا تُكتب في مكان آخر، لا حركة إلى يسارها): الحركة التي تخالفها تُسقط وتُعدّ.
- **الآلة بعلامة بداية فقط إذا قُرئت `├` على سهم.** وإلا فهي بلا علامة، **ويُقال**: «لم تُقرأ علامة بداية الشريط ├ على أي سهم،
  فالآلة بلا علامة بداية: فعّلها في المختبر إن كانت في مادتك.»
- **أبجدية الإدخال** لا يقولها الرسم (الأسهم تحمل رموز الشريط: حروف الإدخال ورموز العمل معًا). تؤخذ من رموز الأسهم (أول 12، بلا
  الفراغ وبلا ├)، **ويُقال**: «أبجدية الإدخال أُخذت من الرموز المكتوبة على الأسهم: احذف منها رموز العمل إن وُجدت.» رمز شريط زائد
  عن 12 لا تُسقط حركته (رمز الشريط لا يلزم أن يكون حرف إدخال).
- حتمية: حركة ثانية مختلفة للحالة نفسها والرمز نفسه تُسقط، وتُبقى الأولى ويُقال.

## 6. مواضع الحالات

يُطلب لكل حالة مركز دائرتها: `x` من الحافة اليسرى (0) إلى اليمنى (1000) و`y` من العليا إلى السفلى. الخادم (`layoutOf`) يحوّلها إلى
شبكة الرسم `{حالة: [عمود، صف]}`:

- الحالات المتقاربة على محور تشترك في عمود (أو صف)؛ «متقاربة» = ضمن 0.4 من المسافة المعتادة بين حالتين متجاورتين (الوسيط)، و20 على
  الأقل. الأعمدة والصفوف بترتيب الصورة: من اليسار إلى اليمين ومن الأعلى إلى الأسفل. الناتج ترتيب، لا مسافات.
- **لكل الحالات أو لا شيء.** لا تخطيط إذا: موضع ناقص أو ليس عددًا صحيحًا أو خارج الصورة؛ حالتان في خانة واحدة؛ أكثر من 21 سطرًا على
  محور. عندها يرتّب المختبر الآلة بتخطيطه كما في I1، وتقول المراجعة ذلك. حالة واحدة لا تحتاج تخطيطًا.
- **الرسم وحده، لا الآلة**: الآلة هي نفسها بالمواضع وبدونها (اختبار). التخطيط يمرّ على قارئ المقرر الصارم مع الآلة، ثم على
  المتصفح بقارئ ملفات المختبر؛ مواضع يرفضها المختبر **تُترك ولا تُكلّف الآلة**.

النسبة بين عرض الصورة وارتفاعها لا يعرفها الخادم (لا يفكّ الصورة)، ولذلك يُبنى الترتيب على كل محور وحده.

## 7. «راجِع هذه أولًا»

`review: { states: [اسم], arrows: [[من، إلى]] }` في الرد، وفيه:

- حالة أو سهم قال النموذج إنه غير واثق منه (`unsure` = `true` تمامًا؛ أي قيمة أخرى لا تعلّم شيئًا)؛
- حالة **أعطاها الخادم اسمًا جديدًا** (اسم لم يُقرأ أو مكرّر)، باسمها الجديد؛
- سهم **قُرئ ناقصًا** (أُسقط جزء من تسمياته) وبقي منه شيء في الآلة.

فقط ما هو **في الآلة المعادة**: سهم أُسقط كله لا يُذكر (لا يوجد ما يُنظر إليه؛ عدده في الملاحظات). 60 سهمًا على الأكثر. المفتاح
يغيب إن لم يُعلَّم شيء. على المتصفح (`reviewOf`) تُقبل فقط حالات موجودة في المسودة وأسهم فيها فعلًا، مرة واحدة لكل منها، 24 حالة
و60 سهمًا على الأكثر؛ الباقي يُترك. وتُعاد الفلترة على آلة المختبر **كما هي الآن** عند كل عرض.

**حدّ هذه العلامات:** شكّ النموذج في نفسه تقدير منه، لم تُقَس جودته (§9). العلامة تقول «انظر هنا أولًا» ولا تقول «الباقي سليم»، والنص
على الشاشة يقول ذلك.

## 8. العقد والتوافق

- الرد: `{ ok: true, automaton, notes, layout?, review? }`. المفتاحان يظهران فقط حين يحملان شيئًا، فالرد على صورة بلا مواضع ولا
  علامات هو رد I1 حرفيًا. `KIND_NOT_READ` لم يعد يُعاد (النوعان يُقرآن).
- متصفح قديم (I1) مع خادم جديد: يقرأ `automaton` و`notes` ويتجاهل الباقي؛ وآلة مكدّس تمرّ بقارئ ملفاته فيفتحها أو يرفضها بنوعها.
  متصفح جديد مع خادم قديم: لا مواضع ولا علامات، والباقي كما كان.
- السجل ما زال أعدادًا فقط، وزاد عددان: `placed` (هل أُخذت المواضع) و`marked` (كم علامة).
- لا تخزين، لا ترحيل، لا تغيير في صيغة ملف الآلة ولا في أي حزمة منشورة.

## 9. حدود يجب أن يعرفها المالك

1. **الدقة ما زالت غير مقيسة.** «الدقة» في خطة I2 لم تتحقق بقياس: لا مفتاح مزوّد في بيئة التطوير، والوكيل لا يتعامل مع المفاتيح.
   ما فعلته هذه المرحلة للدقة: تعليمات أدق (النسخ كما كُتب، رأس السهم، المواضع)، قواعد تفسير ثابتة مختبرة بدل تفسير النموذج، علامات
   تدلّ على مواضع الشك، وأداة قياس تغطي الأنواع الثلاثة والمواضع وجودة العلامات (§10). **كم تصيب القراءة على صور حقيقية — وكم تصيب
   العلامات — يعرفه المالك حين يشغّل القياس.**
2. **الشكل الجديد لم يُجرَّب على المزوّد الحقيقي.** الاختبارات كلها بمزوّد بديل. الشكل مغلق (`strict`) بأنواع يدعمها المزوّد
   (نص، منطقي، عدد صحيح، قوائم)؛ إن رفضه المزوّد فالنتيجة 502 «تعذّر الوصول…» لكل صورة، لا آلة خاطئة. القياس يكشف ذلك من أول صورة.
3. **المكدّس غير الحتمي وحركات ε لا تُكتب في صيغة المادة**، فصورة من كتاب آخر قد يُسقط منها كثير (يُعدّ ويُقال). القراءة هنا لآلات
   المادة، لا لكل أوتومات مكدّس.
4. **طريقة الاستبدال تفترض أن أقصى اليسار هو القمة** (ويُقال ذلك). كتاب يكتبها من اليمين يُقرأ دفعه معكوسًا: على المعلم أن يراجع.
5. **المواضع ترتيب لا مسافات**، وانحناءات الأسهم لا تُقرأ.
6. المنع في وضع «تطبيق» فقط، وهويات `legacy-full@1` تملك الصلاحية بالتعريف — كما في I1 §7.
7. الفحص في Chromium بلا واجهة؛ لم يُجرَّب Safari.

## 10. قياس الدقة (يشغّله المالك)

```bash
node scripts/measure-automaton-image.mjs <مجلد> --paid --write
```

كما في I1 §8، وزاد:

- المجلد يقبل صور الأنواع الثلاثة (صورة حفظها المختبر تحمل آلتها، أو صورة معها ملف المختبر بالاسم نفسه).
- حركات المكدّس وتورنغ تُقارن **كحركات** (سحب مكتوب بالطريقتين حركة واحدة).
- **المواضع** (حين يحفظ ملف المختبر أماكن وضعها صاحبه): لكل زوج حالتين، هل ترتيبهما يمينًا ويسارًا وأعلى وأسفل كما في الملف.
- **العلامات**: مما قُرئ خطأً (حالة ليست في الرسم، سهم يحمل غير ما في الرسم) كم كان معلَّمًا؛ ومما قُرئ صوابًا كم عُلِّم مع ذلك.
- المجموع: حسب النوع (كم صورة، كم تامّة، كم عُرف نوعها)، `placesAgree`، `wrongMarked`، `rightMarked`. نسبة من لا شيء = `null`، لا 100.

ما زال يرفض العمل بلا `--paid` وبلا مفتاح المالك في الصدفة، **وليس في أي اختبار أو بناء أو CI**، ولا يشغّله وكيل.

## 11. الملفات

| الملف | ما تغيّر |
|---|---|
| `api/src/lib/automaton-image.js` | الشكل v2 والتعليمات؛ `pdaMoveOf`، `tmMoveOf`، `layoutOf`؛ إعادة البناء للأنواع الثلاثة؛ `review` |
| `api/src/functions/automaton-image.js` | الرد يحمل `layout` و`review` حين وُجدا؛ عددان في السجل. **الحراسة لم تُمسّ** |
| `src/studentTools/automataLabImage.ts` | المواضع تُقرأ مع الآلة؛ `reviewOf`؛ الخلاصة للأنواع الثلاثة |
| `src/studentTools/useLabPicture.ts` | مرحلة المراجعة تحمل العلامات وهل أُخذت المواضع |
| `src/studentTools/AutomataLabImage.tsx` · `automataLab.css` | الأنواع في نص التأكيد، سطر المواضع، «راجِع هذه أولًا» |
| `src/studentTools/AutomataLabTool.tsx` | الفعل لكل نوع يفتحه المختبر؛ العلامات على الآلة كما هي الآن؛ الاختيار على الرسم في الاستوديو |
| `scripts/automaton-image-measure-lib.mjs` · `measure-automaton-image.mjs` | القياس للأنواع الثلاثة، المواضع، العلامات |
| `scripts/check-automata-lab-browser.mjs` | 16 فحصًا في Chromium الحقيقي |

## 12. الاختبارات والطفرات

- `api/tests/automaton-image-i2.test.js` (35): الشكل والتعليمات؛ حركة المكدّس من تسميتها بالطريقتين وما يُسقط بسببه؛ حركة تورنغ
  وعلاماتها؛ إعادة بناء الآلتين (المثال، الحتمية، الحدود، الملاحظات)؛ المواضع (الترتيب، الكل أو لا شيء، لا خانة لحالتين، الآلة هي
  نفسها بالمواضع وبدونها، القارئ الصارم يرى المواضع)؛ العلامات؛ 600 قراءة عشوائية ببذرة للأنواع الثلاثة (لا استثناء، وكل آلة
  تُعاد يقرؤها قارئ المقرر بمواضعها، والعلامات لا تسمّي إلا ما فيها)؛ المسار.
- `src/studentTools/automataLabImage.i2.test.ts` (13) و`automataLab.i2.test.tsx` (12): المواضع المرفوضة لا تكلّف الآلة؛ العلامات
  المفلترة والمحدودة وتتبع الآلة؛ الأنواع على الشاشة؛ الأزرار في الاستوديو والأسماء في غيره.
- `scripts/automaton-image-measure.test.mjs` (17، منها 6 جديدة).
- **Chromium حقيقي** (`scripts/check-automata-lab-browser.mjs`): 488 فحصًا (472 على `main`، +16): مكدّس بمواضعه وعلاماته في
  الاستوديو (الحالات حيث يضعها الرد، الضغط يختار على الرسم، الأزرار داخل اللوحة)، وتورنغ بمواضع مرفوضة على الهاتف.

**الطفرات** — واحدة في كل مرة ثم الاختبارات المركّزة؛ كل ملف يُعاد كما كان (SHA-256):

**حملة I2 — 65 طفرة** (`api/src/lib/automaton-image.js`، `api/src/functions/automaton-image.js`، قارئ الرد، اللوحة، الأداة، أداة القياس):

| # | ما زُرع | النتيجة | قتلها |
|---|---|---|---|
| S11 | the course's strict reader no longer has the last word | KILLED | a renamed state is placed under its NEW name; the course's reader has the last word on the places too (+3) |
| S12 | an arrow whose end was not read goes to the first state | KILLED | an arrow to a state that was not read is DROPPED and said — never drawn to some other state (+11) |
| S13 | an unreadable symbol is kept as written | KILLED | a symbol the lab does not edit is DROPPED and said: two letters, a range, a mark of the course, nothing (+3) |
| S14 | a push-down diagram is read as a finite one | KILLED | the course's example: the machine as drawn, read by the course's reader — and nothing to say (+19) |
| C1 | an exam's lab under a reader offers the action | KILLED | an exam's lab (no `files`): never, even under a page that provides a reader (+1) |
| P1 | the strict reader is not given the places | KILLED | a renamed state is placed under its NEW name; the course's reader has the last word on the places too (+1) |
| P2 | a move that reads ε is not told apart | KILLED | what the course's format cannot write is LOST, by its reason: a move that reads ε; another symbol in the top's place; no look at the top (+3) |
| P3 | another symbol in the top's place is read as a push | KILLED | what the course's format cannot write is LOST, by its reason: a move that reads ε; another symbol in the top's place; no look at the top (+3) |
| P4 | a push of several symbols keeps the picture's order (top first) | KILLED | no word (the other books' way): the top is REPLACED, leftmost on top — read only where the course's three operations say it exactly (+1) |
| P5 | the bottom of the stack is popped | KILLED | what the course's format cannot write is LOST, by its reason: a move that reads ε; another symbol in the top's place; no look at the top (+1) |
| P6 | a move that does not look at the top is read with ε as the top | KILLED | what the course's format cannot write is LOST, by its reason: a move that reads ε; another symbol in the top's place; no look at the top (+1) |
| P7 | with the course's word, the bottom is pushed again | KILLED | the course's word with a move it cannot mean is LOST — never some other move (+1) |
| P8 | «اسحب» with another symbol after the slash is a pop all the same | KILLED | the course's word with a move it cannot mean is LOST — never some other move (+1) |
| P9 | «Z0» is the bottom wherever it is written | KILLED | «Z0» is the bottom's name only where the top is written so; a letter stays a letter (+1) |
| P10 | a second different move for one state, symbol and top is kept | KILLED | deterministic, as the course's: a second DIFFERENT move for one state, symbol and top is dropped and said; the same move twice is one (+3) |
| P11 | a second different move is dropped without being counted | KILLED | deterministic, as the course's: a second DIFFERENT move for one state, symbol and top is dropped and said; the same move twice is one (+3) |
| P12 | a pop written two ways is two moves | KILLED | deterministic, as the course's: a second DIFFERENT move for one state, symbol and top is dropped and said; the same move twice is one (+1) |
| P13 | a move the format cannot write is not counted by its reason | KILLED | what the format cannot write is DROPPED and counted by its reason — the arrow keeps what was read, and is marked (+1) |
| P14 | the way a label with no word was read is not said | KILLED | the same machine drawn the other books' way is the same moves — and the way it was read is SAID (+1) |
| T1 | a move with an unknown direction goes right | KILLED | anything else is no move (+1) |
| T2 | the other books' blank is not the course's | KILLED | the blank and the tape's left end, however drawn, are the course's marks; a letter stays a letter (+3) |
| T3 | a move that writes over the left end is kept | KILLED | the left end is never written over, never written elsewhere, and nothing lies left of it: such a move is dropped and said (+1) |
| T4 | the machine has a left end whether or not one was read | KILLED | no left end on any arrow: a machine WITHOUT one — and it is said, never assumed (+1) |
| T5 | no left end read: it is not said | KILLED | no left end on any arrow: a machine WITHOUT one — and it is said, never assumed (+1) |
| T6 | the blank is taken as a letter of the input | KILLED | a machine with the course's left end: the moves, the marks, the alphabet from the arrows (said) (+5) |
| T7 | the letters of a dropped second move are taken | SURVIVED ثم KILLED بعد تقوية الاختبار | deterministic: a second different move for one state and symbol is dropped and said; a label that is no move is counted (+1) |
| T8 | ε is a tape symbol | KILLED | anything else is no move (+1) |
| L1 | two states may share a cell | KILLED | one state needs no layout; two states at one place, or more lines than the grid holds → none (never two states in one cell) (+7) |
| L2 | a place outside the picture is taken | KILLED | for EVERY state or for none: a place that is missing, not a whole number or outside the picture → no layout (+1) |
| L3 | more lines than the grid holds are returned | KILLED | one state needs no layout; two states at one place, or more lines than the grid holds → none (never two states in one cell) (+1) |
| L4 | close places do not share a line | KILLED | columns and rows in the picture's order; places that are close along an axis share a line (+3) |
| L5 | the rows are read from the columns' axis | KILLED | columns and rows in the picture's order; places that are close along an axis share a line (+15) |
| L6 | a renamed state is placed under the name as written | KILLED | a renamed state is placed under its NEW name; the course's reader has the last word on the places too (+1) |
| R1 | an arrow that is not in the machine is named | KILLED | what the format cannot write is DROPPED and counted by its reason — the arrow keeps what was read, and is marked (+5) |
| R2 | a state this server renamed is not marked | KILLED | a state this server renamed is marked, under its new name (+1) |
| R3 | anything truthy in `unsure` marks a state | KILLED | nothing marked: no `review` at all; `unsure` that is not exactly true marks nothing (+1) |
| R4 | an arrow read in part is not marked | KILLED | what the format cannot write is DROPPED and counted by its reason — the arrow keeps what was read, and is marked (+3) |
| R5 | any number of arrows is named | KILLED | at most 60 arrows are named, and every name is a state of the machine (+1) |
| R6 | an empty review is sent | KILLED | the course's example: the machine as drawn, read by the course's reader — and nothing to say (+11) |
| U1 | the places do not leave the server | KILLED | a push-down automaton: the machine, its places and what to look at first — and a log of counts only (+1) |
| U2 | the marks do not leave the server | KILLED | a push-down automaton: the machine, its places and what to look at first — and a log of counts only (+1) |
| U3 | the log carries the names that were marked | KILLED | a push-down automaton: the machine, its places and what to look at first — and a log of counts only (+1) |
| D1 | places the lab refuses cost the machine | KILLED | places the lab refuses never cost the machine: a state that is not in it, a cell outside the grid, anything that is not a table of cells (+3) |
| D2 | the places are taken as they came | KILLED | places the lab refuses never cost the machine: a state that is not in it, a cell outside the grid, anything that is not a table of cells (+3) |
| D3 | a mark names a state that is not in the machine | KILLED | a name that is not a state, an arrow the machine does not have, a repeated mark: left out (+5) |
| D4 | a mark names an arrow the machine does not have | KILLED | a name that is not a state, an arrow the machine does not have, a repeated mark: left out (+7) |
| D5 | any number of arrows is marked | KILLED | a bounded number: 24 states, 60 arrows (+1) |
| D6 | any number of states is marked | SURVIVED — مكافئة (انظر أدناه) | — |
| D7 | a push-down automaton's arrow is any arrow leaving the state | KILLED | a push-down automaton's arrows are marked by their two states (+3) |
| D8 | the places are said to be the picture's whether or not they are | KILLED | no places in the reply: the lab's own layout, and it is known (+5) |
| D9 | a kind this lab does not open is opened | KILLED | a kind this lab does not open is refused, with the kind's name — whatever places and marks came with it; sending again would not help (+5) |
| D10 | a repeated mark is shown twice | KILLED | a name that is not a state, an arrow the machine does not have, a repeated mark: left out (+1) |
| D11 | the count of a Turing machine's transitions is its finite table's | KILLED | a Turing machine without a left end stays without one; with one, it has it (+3) |
| V1 | the marks do not follow the machine | KILLED | the marks follow the machine: a marked state the teacher deletes is no longer named, nor the arrows that went with it (+1) |
| V2 | a name is a button where no drawing is beside the panel | KILLED | the stacked lab: the states and arrows are NAMED (no drawing beside the panel to choose on) — and a mark is said to be a hint only (+1) |
| V3 | the terms name kinds this lab does not open | KILLED | before confirming, the teacher is told which kinds THIS lab reads — never a kind it does not open (+1) |
| V4 | an arrow's button chooses the state it ENTERS | SURVIVED ثم KILLED بعد تقوية الاختبار | the studio: a name is a button that chooses the state on the drawing; an arrow's chooses the state it leaves (+1) |
| V5 | the review does not say the lab arranged the states | KILLED | no places, or places the lab refuses: the machine is read all the same, and the review says the lab arranged it (+1) |
| V6 | a mark is not said to be a hint only | KILLED | the stacked lab: the states and arrows are NAMED (no drawing beside the panel to choose on) — and a mark is said to be a hint only (+1) |
| X4 | a pop written two ways is two moves in the comparison | KILLED | the same push-down automaton — a pop written with or without the popped symbol — is exact; another push is not (+1) |
| X5 | the places are compared along one axis only | KILLED | the places: over every pair of states placed in both, the same order left-to-right and top-to-bottom (+1) |
| X6 | everything read wrongly counts as marked | KILLED | the marks: of what was read wrongly, how much carried a mark; of what was read rightly, how much carried one all the same (+1) |
| X7 | a share of nothing is 100 | KILLED | the total of the second phase: by kind, the places, the marks — a share of nothing is null, never 100 (+1) |
| X8 | a lab file of a kind the lab does not have is an expected machine | KILLED | only a lab file is an expected machine — of any of the lab's four kinds (+1) |
| X9 | an arrow that carries something else is not wrong when its two states are right | KILLED | the marks: of what was read wrongly, how much carried a mark; of what was read rightly, how much carried one all the same (+1) |

**طفرات I1 التي ما زالت تنطبق، أُعيدت على رأس I2 — 34 طفرة** (السلطة، حدود الصورة، قراءة المختبر الصارمة، الصورة المحفوظة، القياس):

| # | ما زُرع | النتيجة | قتلها |
|---|---|---|---|
| S1 | the route no longer asks its capability | KILLED | «تدريس كامل» as published → 403 CAPABILITY_DENIED: the body is not read and the provider is not called (+5) |
| S2 | the body is read BEFORE the capability is asked | KILLED | no picture → 400; larger than the limit → 413, by the declared length (the body is not even read) and by the bytes that arrive (+3) |
| S3 | the route no longer asks for a teacher's session | KILLED | without a teacher's session: the session's own refusal, the body not read, the provider not called (+3) |
| S4 | the route declared under a capability that is not paid | KILLED | «تدريس كامل» as published → 403 CAPABILITY_DENIED: the body is not read and the provider is not called (+7) |
| S5 | the paid capability enters «تدريس كامل» v2 | KILLED | NO teaching preset holds it — every published version, current or superseded (legacy-full is «everything» by definition) (+7) |
| S6 | the capability is no longer marked paid | KILLED | the capability: paid, a teacher's, not reserved, and it needs the course book the lab is opened from (+11) |
| S7 | the per-teacher rate limit is not applied | KILLED | each AI route is registered through withAiRateLimit with its policy (+5) |
| S8 | the picture's type is what the request declares | KILLED | the picture's type is its own bytes: a JPEG declared as PNG is sent as JPEG; a GIF, a PDF or text declared as PNG is refused (415) before any call (+5) |
| S9 | the size limit of the body is dropped | KILLED | no picture → 400; larger than the limit → 413, by the declared length (the body is not even read) and by the bytes that arrive (+1) |
| S10 | a declared over-limit length is read anyway | KILLED | no picture → 400; larger than the limit → 413, by the declared length (the body is not even read) and by the bytes that arrive (+1) |
| S15 | a state's name is taken as written (no rule) | KILLED | names: subscripts and spaces as the lab writes them; a name it refuses gets a NEW one that is not written in the picture (+3) |
| S16 | the note beside a state keeps control characters and any length | KILLED | the words beside a state: one line, no control or direction marks, 24 characters at most (+3) |
| S17 | a symbol of several letters is accepted | KILLED | a symbol the lab does not edit is DROPPED and said: two letters, a range, a mark of the course, nothing (+1) |
| C1b | an exam's lab renders «ملف» (the place of the action) | KILLED | a lab without `files` (an exam's): no file button, no file chooser — stacked or studio (+3) |
| C3 | the context's own value is a reader | KILLED | the context's own value is «no reader»: a page that provides nothing offers nothing (+1) |
| C4 | the action is offered without a reader | KILLED | a book's lab with NO reader of pictures (a student's reader, a teacher without the service): not offered — stacked or studio (+3) |
| C18 | the picture's chooser is not the same element in both layouts | KILLED | ONE chooser of pictures, the same element in the studio and in the stacked layout: a picture chosen after the change is heard (+1) |
| C19 | the chooser of pictures is mounted where the lab reads none | KILLED | a book's lab with NO reader of pictures (a student's reader, a teacher without the service): not offered — stacked or studio (+3) |
| C5 | the page gives a reader without the capability | KILLED | ONE place provides a reader of pictures — the teacher's learning-materials page — with the capability the owner grants by name (+5) |
| C6 | the page gives a reader without a session | KILLED | ONE place provides a reader of pictures — the teacher's learning-materials page — with the capability the owner grants by name (+3) |
| C7 | the picture is sent as soon as it is chosen | KILLED | the review survives the lab's change of layout (the floating panel → full screen): no second reading (+19) |
| C8 | the chosen file itself is what is sent | KILLED | a phone's photo: drawn reduced on WHITE and encoded again as JPEG — the file itself (its name, its data) is never what leaves (+3) |
| C9 | the copy is not reduced | KILLED | the copy's size: the picture's own when small, its longer side reduced otherwise (never enlarged, never 0) (+3) |
| C10 | two calls at once make two requests | KILLED | two calls to read at once (before the screen has disabled the button): ONE request (+1) |
| C11 | closing the panel does not abandon the request | KILLED | cancelling while the picture is read: the request is abandoned and its answer changes nothing (+1) |
| C12 | the machine of the answer is taken as it came | KILLED (أُعيد زرعها في موضعها الجديد) | a machine and its notes: the lab's draft of it (checked as a file is) (+27) |
| C13 | `ok` of the answer is not asked | KILLED | a refusal says what to do; a retry is offered only when the service failed (+1) |
| C14 | the notes are not limited | KILLED | the notes: plain short lines only — at most 8, each at most 200 characters, nothing that is not text (+1) |
| C15 | a refusal offers a retry | KILLED | a refusal says what to do; a retry is offered only when the service failed (+3) |
| C16 | the machine a reading replaced is not kept | KILLED | «أعد آلتي السابقة»: the machine that was being built comes back as it was (+3) |
| C17 | the answer is handed to the lab as it was at the press | KILLED | the machine edited WHILE the picture is read is the one kept for «أعد آلتي السابقة» (+1) |
| X1 | the saved picture's background begins at (0, 0) again | KILLED | a drawing that begins left of and above (0, 0): the background begins where the drawing does (+3) |
| X2 | the copy that is read still carries the machine | KILLED | a picture the lab saved: its machine is taken out, and the copy that is read no longer carries it (+1) |
| X3 | an arrow that is not drawn does not count against the reading | KILLED | a missed arrow, an arrow that is not drawn, a wrong start, a missed accepting state: counted, never exact (+1) |

**الحصيلة:** حملة I2: 64 مقتولة من 65، ولا مهلة منتهية. طفرات I1 المُعادة: 34 مقتولة من 34. الملفات أُعيدت كلها بالبايت
(SHA-256) و`git status` نظيف من أي تغيير في المصدر بعد الحملتين.

- **T7** و**V4** نجتا أولًا، وكل منهما كشفت اختبارًا أضعف مما يقول: اختبار الحتمية في آلة تورنغ لم يكن يسأل عن الأبجدية بعد
  إسقاط الحركة الثانية، واختبار زرّ السهم كان يستعمل حلقة (السهم من الحالة إلى نفسها) فلا يفرّق بين طرفيه. قُوّي الاختباران
  (حركة ثانية بحرف جديد والأبجدية تُسأل بنصّها؛ سهم من A إلى B والمختارة A) ثم قُتلت الطفرتان.
- **D6** (حذف حدّ 24 حالة في `reviewOf`) **نجت وهي مكافئة**: المسودة لا تحمل أكثر من 24 حالة (حدّ المقرر)، و`reviewOf` لا
  تسمّي إلا حالة في المسودة ومرة واحدة، فلا يمكن أن تتجاوز القائمة 24 بحدّ أو بدونه. الحدّ باقٍ في الكود حزامًا ثانيًا، ولا
  اختبار يستطيع أن يفرّق.
- **C12** من I1 أبلغت ERROR في الإعادة الأولى لأن السطر الذي تُزرع فيه تغيّر في I2 (القراءة بالمواضع ثم بدونها)؛ أُعيد زرعها
  في السطر الجديد وقُتلت. لم يُحسب ERROR قتلًا.
- لم تُعَد من I1: S11–S14 وC1 (أُعيد زرعها ضمن حملة I2 أعلاه لأن مواضعها أُعيدت كتابتها)، وC2 (حُذفت القاعدة التي كانت
  تحرسها عمدًا في هذه المرحلة: مختبر بلا آلات منتهية يعرض الإجراء الآن).

## 13. اختبارات I1 التي غيّرتها هذه المرحلة عمدًا

المرحلة تغيّر العقد في خمسة مواضع، وكل تغيير في اختبار معلَّق عليه في مكانه. لا توقّع أُرخي ليمرّ اختبار:

| الاختبار | كان | صار | لماذا |
|---|---|---|---|
| `api/tests/automaton-image-i1.test.js` — المساعد `arrow` والقراءات العشوائية | `symbols` | `labels` | حقل السهم في الشكل v2؛ وأُضيفت حالة: `symbols` القديمة = رد غير سليم |
| نفسه — «not a finite automaton…» ومسار المكدّس | `KIND_NOT_READ` | آلة من نوعها، انتقالاتها فارغة وتسميات المثال معدودة | النوعان يُقرآن الآن؛ الجوهر باقٍ: **لا آلة منتهية خاطئة** |
| نفسه — اسم الشكل، والسجل | `automaton_diagram_reading`؛ 6 أعداد | `…_v2`؛ 8 أعداد | شكل جديد؛ عددان جديدان (ما زال أعدادًا فقط) |
| `src/studentTools/automataLab.i1.test.tsx` — مختبر لا يفتح المنتهي | لا يُعرض الفعل | يُعرض | صور نوعيه تُقرأ الآن |
| `scripts/automaton-image-measure.test.mjs` — الآلة المتوقعة | ملف منتهٍ فقط | ملف أي نوع من الأربعة | القياس يغطي الأنواع الثلاثة |
