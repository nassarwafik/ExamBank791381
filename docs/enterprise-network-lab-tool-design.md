# «مختبر الشبكات» — أداة لبناء الشبكات في شريط أدوات الكتاب (تصميم)

> سجلّ تصميم. **قرار المالك (2026-11-26): «موافق، ابدأ N1 مع الحفظ في ملف ومسودة».** N1 منفَّذ (§10). ثم طلب المالك تغطية أساسية لـ ip route و RIP و OSPF و EIGRP و ACL و NAT و WAN و IPv6 والـ Hub (§7، المرحلة التالية). المادتان: «شبكات الاتصال» (791381، ومعها 791381s) و«أنظمة محوسبة» (791283).

## 1. الجواب المختصر

**نعم، والجزء الأكبر من العمل موجود فعلًا.** في المنصّة محاكي شبكات كامل يعمل داخل المتصفح (`networkTopology@2`، المرحلة 20C). هو يُستعمل اليوم في مكانين:

- في **أسئلة الامتحان** (SmartSim).
- في **مختبرات الكتاب** (`network-lab` في 791381s).

في المكانين **المعلّم هو من يبني الشبكة**، والطالب يبرمج الأجهزة فقط. ما ينقص هو أن **يبني الطالب الشبكة بنفسه**، مثل Packet Tracer. وهذه القدرة موجودة أيضًا، لكن داخل **محرّر المعلّم** (`Net2Editor`): يضيف الأجهزة، ويوصل المنافذ، ويحرّك الأجهزة، ويجرّب الأجهزة الحقيقية في «صندوق تجربة».

الأداة الجديدة تجمع هذه القطع في أداة واحدة للطالب، على مثال «مختبر الآلات» (`automataLab`، AUTO-A4) و«محرّر C#» (T14):

- تعمل في المتصفح فقط.
- لا تُرسل شيئًا إلى أي خادم.
- لا تعطي علامة.

## 2. ما الموجود وما الناقص

| القطعة | موجودة؟ | أين |
|---|---|---|
| ستة أجهزة: راوتر، سويتش، PC، لابتوب، سيرفر، نقطة وصول AP | ✅ | `src/net2Model.ts` |
| CLI للسويتش: VLAN، Trunk، Native، Allowed، SVI، VTP، Port Security، كلمات السر، أوامر `show` | ✅ | `net2SwitchCli` |
| CLI للراوتر: الواجهات، الواجهات الفرعية dot1Q (Router-on-a-Stick)، مجمّعات DHCP، كلمات السر، `show` | ✅ | `net2RouterCli` |
| سطح المكتب للحاسوب: IP Configuration (Static / DHCP)، Command Prompt (`ipconfig`، `ping`، `tracert`، `arp -a`، `nslookup`)، Wireless، Browser | ✅ | `net2Host`، `Net2Panels` |
| خدمات السيرفر: DHCP، DNS، HTTP | ✅ | `net2Network` |
| محرّك التشغيل: VTP، Wi-Fi بـ WPA2، DHCP و APIPA، التعلّم في الطبقة الثانية، ARP وجداول MAC، Port Security، التوجيه في الطبقة الثالثة، DNS و HTTP | ✅ | `net2Network` (مثبَت باختبارات وحملة طفرات: 163 من 165 KILLED، والباقيتان متكافئتان) |
| **رسم حركة الرزمة** لـ `ping` و `tracert` على الرسم | ✅ | `net2Flow` + `Net2Diagram` (المرحلة 20E) |
| رسم الشبكة: سحب الأجهزة وتحريكها، الكوابل، الوصلة المقطوعة، اتصال Wi-Fi | ✅ | `Net2Diagram` (بخاصية `editable`) |
| إضافة جهاز، حذفه، توصيل كابل بين منفذين حرّين، تغيير الاسم والمحوّلات | ✅ **للمعلّم فقط** | `Net2Editor` |
| ستة نماذج جاهزة: RoaS، DHCP، VTP، Port Security، Wireless، شبكة شاملة | ✅ | `net2Templates.ts` (نستعمل الشبكة فقط، دون مفتاح التصحيح) |
| إطار أدوات الطالب: النافذة العريضة، ملء الشاشة، التحميل الكسول، إعداد المعلّم لكل كتاب أو صف | ✅ | `studentTools/*` |
| **أداة يبني فيها الطالب الشبكة ويشغّلها** | ❌ | هي ما نصمّمه هنا |
| **حفظ الشبكة وفتحها** | ❌ | جديد (§5) |

## 3. ما يراه الطالب

نافذة عريضة في شريط الأدوات اسمها «مختبر الشبكات»، ويمكن تكبيرها على كامل الشاشة.

| القسم | ما فيه |
|---|---|
| ١. شريط الأجهزة | أزرار لإضافة: راوتر، سويتش، PC، لابتوب، سيرفر، AP. الجهاز يظهر على الرسم باسم تلقائي (R1، SW1، PC1 …) |
| ٢. الرسم | يسحب الطالب الأجهزة. يوصل كابلًا: يختار جهازًا ومنفذًا حرًّا، ثم جهازًا ومنفذًا حرًّا آخر. يحذف جهازًا أو كابلًا. تظهر الوصلة المقطوعة بخط متقطّع، واتصال Wi-Fi بخط منقّط، وحركة `ping` و `tracert` على الكوابل |
| ٣. الجهاز المختار | السطح الحقيقي نفسه الذي في الامتحان: CLI للراوتر والسويتش، سطح المكتب للحاسوب، إعدادات الـ AP، خدمات السيرفر |
| ٤. «افتح مثالًا» | الشبكات الست الجاهزة للبدء منها، و«شبكة جديدة» |
| ٥. حفظ وفتح | «احفظ في ملف» و«افتح ملفًا» (§5) |
| ٦. بديل بلا فأرة | قائمة الأجهزة والكوابل بالأزرار والقوائم، فلا شيء يحتاج السحب (كما في محرّر المعلّم اليوم) |

**عن الأجهزة:** حين يُحذف كابل أو يُقطع، **تبقى إعدادات الأجهزة كما هي** ويتغيّر السلوك فقط، كما في Packet Tracer. وحين يُحذف جهاز تُحذف أوامره معه.

## 4. الهندسة

```
CourseToolDock ← أداة networkLab (جزء كود كسول)
   NetworkLabTool.tsx
     ├─ Net2Diagram (editable)          ← موجود
     ├─ DevicePanel / CliPanel / HostDesktop / ApPanel ← موجود
     ├─ net2Flow (حركة الرزمة)          ← موجود
     └─ net2Sandbox.ts (جديد، دوال صرفة)
           الحالة = { config: Net2Config, actions: Net2Action[] }
           addDevice · removeDevice (+ حذف أوامره) · link · unlink · move · rename · setAdapters
           كل عملية ← validateNet2Config ← replayNet2Cached (المحرّك نفسه، دون أي تعديل)
```

- **مصدر الحقيقة:** الشبكة (`config`) وقائمة الأوامر (`actions`). كل تغيير في الشبكة يعيد تشغيل الأوامر كلها على الشبكة الجديدة، بالمحرّك نفسه الذي يصحّح به الخادم.
- **الأداء:** مقيس في 20C. أسوأ حالة (30 جهازًا، 60 كابلًا، 1000 أمر) نحو 0.7 ثانية، والحالة العادية أقل من 50 ملّي ثانية. ونستعمل إعادة التشغيل التدريجية الموجودة.
- **الحدود:** حدود المحرّك نفسها: 30 جهازًا، 60 كابلًا، 1000 أمر، 300 أمر لكل جهاز. وتظهر رسالة عربية عند الوصول إلى الحد.
- **العقد** (إضافة في الإصدار 1، مثل `automataLab`):
  ```ts
  { id: "networkLab" }   // في N1 بلا خيارات (حقل devices مؤجّل)
  ```
  يُبنى أيضًا في نسخة الخادم المشتركة كي يحفظ إعداد المعلّم للكتاب، مع فحص الانحراف بين النسختين.
- **في الامتحان:** الأداة **مطفأة دائمًا** إلا إذا شغّلها المعلّم. وتُعلَّم «خطرة» في `studentToolsRisk` لأنها قد تحلّ أسئلة الشبكات.
- **في الكتب:** تُضاف إلى أدوات 791381 و 791381s و 791283 (`courseTools.ts`).
- **لا شيء جديد في الخادم:** لا مسار API، ولا تخزين، ولا `eval`، ولا شبكة حقيقية. المحرّك صرف ومفحوص بمسح المصدر.

## 5. الحفظ (قرار للمالك)

اليوم لا تحفظ أي أداة في شريط الأدوات شيئًا. لكن بناء شبكة يأخذ وقتًا، فيحتاج الطالب أن يحفظها. أقترح:

1. **ملف على جهاز الطالب** (مقترح للإصدار الأول): «احفظ في ملف» ينزّل `شبكتي.net.json` (الشبكة والأوامر). «افتح ملفًا» يقرؤه بالقارئ الصارم نفسه (`validateNet2Config` و `normalizeNet2Action`)، فيُرفض أي ملف تالف أو كبير. لا شيء يصل إلى الخادم.
2. **مسودة في المتصفح** (`localStorage`): تحفظ آخر شبكة لكل كتاب كي لا تضيع عند إغلاق النافذة. سهلة، لكنها تبقى على ذلك الجهاز فقط.
3. **حفظ في حساب الطالب على الخادم**: مسار API جديد وتخزين وصلاحيات. أكبر بكثير، و**لا أقترحه الآن**.

## 6. التغطية: ما يغطيه المختبر من مادة 791381

| وحدة الكتاب | التغطية بالمحرّك الحالي |
|---|---|
| أجهزة الشبكات، أنواع الشبكات، الكوابل وعنوان MAC | ✅ (الـ Hub غير موجود، §7) |
| عناوين IP، Class و Subnet و CIDR | ✅ عناوين ثابتة، أقنعة، Gateway |
| أنواع الرسائل، OSI و TCP/IP، البروتوكولات | ✅ جزئيًا: ARP، ICMP، DHCP، DNS، HTTP، وحركة الرزمة لـ ping و tracert |
| أوامر فحص الشبكة | ✅ `ipconfig`، `ping`، `tracert`، `arp -a`، `nslookup` |
| برمجة السويتش CLI و VLAN، VTP، Trunk و Router on a Stick | ✅ كاملة |
| Wi-Fi | ✅ AP، SSID، WPA2، DHCP عبر الـ AP |
| بروتوكول DHCP | ✅ على الراوتر وعلى السيرفر، مع الاستثناءات و APIPA |
| Port Security، حماية أجهزة Cisco | ✅ كاملة |
| **بروتوكولات التوجيه** | ❌ المحرّك يوجّه عبر **راوتر واحد** فقط، بالشبكات المتصلة به مباشرة. لا `ip route` ولا RIP ولا OSPF |
| **قوائم التحكم ACL** | ❌ |
| **الشبكة الواسعة WAN**، NAT | ❌ |
| **IPv6** | ❌ |

## 7. توسيع المحرّك (مراحل لاحقة) — قاعدة مهمة

`networkTopology@2` تصحّح به **أسئلة امتحان منشورة**. وقاعدة المستودع (`AGENTS.md` §10) تقول إن عائلات الإصدارات لا تتغيّر بعد النشر. اليوم الأمر `ip route` في امتحان منشور **يُرفض**، فإذا صار ينفّذ تغيّر معنى إجابة مخزّنة.

لذلك أي توسيع للمحرّك يكون بإحدى طريقتين:

- **(أ)** خيار «ملف المختبر» (`profile: "lab"`) في المحرّك، مطفأ افتراضيًا. الامتحان يبقى على `@2` حرفيًا، ويُثبَت ذلك بالاختبارات وبصمات التجميد الموجودة.
- **(ب)** هوية جديدة `networkTopology@3` إذا أراد المالك هذه القدرات في الامتحانات أيضًا.

ترتيب مقترح للتوسيع، حسب قيمته التعليمية في 791381:

1. **التوجيه الثابت** (`ip route`، و `ip route 0.0.0.0 0.0.0.0` للمسار الافتراضي) وأكثر من راوتر. يفتح وحدة «بروتوكولات التوجيه»، وهو أكثر ما يُبنى في Packet Tracer.
2. **الـ Hub** (جهاز سابع): يوضّح الفرق بين Hub و Switch (نطاق التصادم)، وهو في الكتاب.
3. **ACL قياسية** (`access-list 1–99`، `ip access-group`).
4. **NAT و PAT** الأساسيان.
5. **RIP** تعليمي بسيط (اختياري).

IPv6 و WAN التسلسلي يبقيان خارج النطاق إلا إذا طلبهما المالك.

## 8. المراحل المقترحة

| المرحلة | ما فيها | الحجم التقريبي |
|---|---|---|
| **N1** | الأداة `networkLab` على المحرّك الحالي **دون أي تغيير فيه**: بناء الشبكة، الأجهزة الحقيقية، حركة الرزمة، الأمثلة الست، الحفظ في ملف (والمسودة إن وافق المالك)، العقد ونسخة الخادم، تفعيلها في كتب الشبكات الثلاثة، الاختبارات وفحص المتصفح | متوسط: معظم الواجهة إعادة استعمال |
| N2 | زر «افتح في المختبر» من مختبرات الكتاب (`network-lab`)، ينقل شبكة التمرين إلى الأداة **دون مفتاح التصحيح**؛ وتمارين «ابنِ الشبكة» | صغير |
| N3 | التوجيه الثابت وأكثر من راوتر (ملف المختبر)، ثم الـ Hub | كبير: تغيير في المحرّك، مع إثبات ثبات `@2` بالطفرات |
| N4 | ACL و NAT | كبير |

**الأدلة المطلوبة في N1** (مثل AUTO-A4):

- اختبارات وحدة لـ `net2Sandbox`: كل عملية على الشبكة، وحذف أوامر الجهاز المحذوف، والحدود، وقراءة الملف ورفض الملف التالف.
- اختبار يثبت أن إعادة التشغيل بعد كل تغيير في الشبكة تساوي إعادة التشغيل الكاملة.
- اختبارات الأداة عبر الواجهة.
- فحص في Chromium على 1280 و 390 px.
- حارس الحجم: الأداة جزء كسول، وحجم الصفحة الأولى للقارئ لا يزيد.
- طفرات على ما يحمي `@2`.

## 9. قرارات المالك

1. **الموافقة على N1** بالنطاق أعلاه.
2. **الحفظ:** ملف فقط، أم ملف مع مسودة في المتصفح؟ (§5)
3. **الكتب:** 791381 و 791381s و 791283 كلها؟ وهل تكون الأداة في الامتحانات **مطفأة إلا إذا شغّلها المعلّم** (المقترح)؟
4. **الهاتف:** تعمل الأداة على الهاتف بقائمة الأجهزة والأزرار، لكن العمل المريح على الحاسوب. هل نسمح بها على الهاتف (المقترح: نعم) أم على الحاسوب فقط مثل مختبر C#؟
5. **ترتيب التوسيع** في §7، وهل يكون التوسيع للمختبر فقط (أ) أم للامتحانات أيضًا (ب)؟

## 10. N1 — ما نُفِّذ

| القطعة | الملف |
|---|---|
| المحرّك الصرف: عمليات الشبكة (إضافة جهاز، حذفه، كابل، حذف كابل، تحريك، اسم، محوّلات)، حذف أوامر الجهاز المحذوف أو المحوّل المحذوف، حدود المحاكي، صيغة الملف والمسودة وقراءتها الصارمة | `src/studentTools/networkLab.ts` |
| الأداة: أزرار الأجهزة، الرسم (سحب)، نموذج الكابل وقائمة الكوابل، سطح الجهاز الحقيقي، حركة الرزمة، «افتح مثالًا»، «احفظ في ملف» / «افتح ملفًا»، المسودة في الكتاب فقط | `src/studentTools/NetworkLabTool.tsx`، `networkLab.css` |
| العقد: `networkLab` بعد كل المعرّفات (إضافة في الإصدار 1)، الكتالوج، تحذير الامتحان، شريط الأدوات (عريضة، ملء الشاشة، جزء كسول) | `studentToolsSpec.ts`، `studentToolsCatalog.ts`، `studentToolsRisk.ts`، `StudentToolDock.tsx`، النسخة المشتركة في الخادم |
| الكتب: 791381 و 791381s و 791283 | `courseTools.ts` |
| إصلاح مرافق: على الهاتف، في واجهة المعلّم، كان آخر جزء من نافذة الأداة (75vh من أسفل الشاشة) تحت شريط التنقل السفلي، فلا يُضغط زرّ «حفظ» في آخرها. النافذة الآن فوق الشريط (في واجهة المعلّم فقط؛ صفحات الطالب بلا شريط) | `studentTools.css` |

**المحرّك `networkTopology@2` لم يتغيّر** (لا ملف من ملفاته في هذا التغيير).

**الأدلة:**

| الاختبار | ماذا يثبت |
|---|---|
| `src/studentTools/networkLab.n1.test.ts` (8) | العمليات تبقي شبكة يقبلها المدقّق (الأسماء، الحدود، المنافذ الحرّة، كابل الجهاز بنفسه، المحوّلات)؛ تغيير الكوابل لا يمسّ إعدادات الأجهزة، وحذف جهاز يحذف أوامره؛ شبكة مبنية في المختبر تعمل بالمحرّك: ping بين حاسوبين على سويتش، فصل الكابل يقطعه وإعادته تعيده؛ عبر راوتر بعد `no shutdown` فقط؛ الملف يُقرأ ويُكتب، وكل الأمثلة تُفتح، والملف التالف يُرفض (الوسم، الإصدار، مفتاح زائد، شبكة غير صالحة، عملية لا تنطبق، الحجم، ليس JSON) |
| `src/studentTools/networkLab.n1.tool.test.tsx` (4) | الكتب الثلاثة تعرض الأداة وشريط الأدوات يفتحها مع «ملء الشاشة»؛ بناء شبكة بالأزرار ونموذج الكابل، عنوانان من سطح المكتب الحقيقي، ping ينجح ويُعلن المسار؛ المسودة تُحفظ وتُقرأ في أداة جديدة؛ صفحة الامتحان لا تحفظ مسودة؛ الحذف يطلب تأكيدًا؛ المثال يُفتح؛ الملف التالف يُرفض برسالة والشبكة تبقى |
| `scripts/check-network-lab-browser.mjs` (Chromium حقيقي، البناء الإنتاجي + API في العملية، داخل قارئ 791381) | على 1280 و 390 px: الأداة تُفتح، شبكة تُبنى، ping «Reply from» ومسار معلن ومرسوم، لا تمرير أفقي، لا خطأ صفحة، وإعادة تحميل الصفحة تعيد الشبكة من المسودة. (على 390 كشف هذا الفحص مشكلة الشريط السفلي أعلاه وأُصلحت) |
| تثبيتات العقد | أربعة اختبارات قائمة تثبّت قائمة المعرّفات وأدوات كتاب الشبكات حُدّثت لإضافة `networkLab` في آخرها |

## 11. N2 — التوسيعات في المختبر (طلب المالك 2026-11-26: «غطِّ بشكل أساسي على الأقل ACL و NAT و WAN و IPv6 والـ Hub و OSPF / RIP / EIGRP / ip route»)

**القاعدة:** كل التوسيعات **للمختبر فقط** (الطريقة (أ) في §7). المحرّك المشترك `net2Network.ts` حصل على «خطافات» صغيرة (`Net2LabHooks`)، وكل خطاف لا يعمل إلا إذا حمل إعداد الشبكة الخاصية `labHooks`. هذه الخاصية **لا يضعها إلا كود المختبر في المتصفح**؛ وإعداد يمرّ من `validateNet2Config` (كل سؤال امتحان وكل مختبر في الكتاب) يُرفض إذا حملها (مفتاح غير معروف). لذلك يبقى معنى `networkTopology@2` في الامتحانات كما هو تمامًا: الأمر `ip route` و `router ospf` و `access-list` تبقى «غير مدعومة» في الامتحان (اختبار).

**التغييرات في الكود المشترك (الخادم أيضًا)** — كلها لا تعمل بلا `labHooks`:

| الملف | التغيير |
|---|---|
| `src/net2Network.ts` | تعريف الخطافات؛ سطر لكل نقطة: قائمة منافذ الجهاز، حالة المنفذ الإدارية، عنوان L3، نقاط الجهاز، منفذ الإرسال، والتبادل ذهابًا وإيابًا (`probe`). فرع للـ Hub في حلقة الإغراق (نوع لا يقبله أي إعداد مُدقَّق). حارس `if (!st) continue` في `staticallyUsed` (كل جهاز في إعداد مُدقَّق له حالة). `dnsLookup` و `httpGet` يمرّران نوع الحزمة (udp/53، tcp/80) لـ `probe` — يتجاهله المسار الأصلي |
| `src/net2Host.ts` | `tracert` يطبع كل قفزة إذا أعاد `probe` قائمة `hops` (لا يعيدها إلا المختبر) |

**كود المختبر (في المتصفح فقط):**

| الملف | ما فيه |
|---|---|
| `src/studentTools/netLabModel.ts` | الـ Hub (منافذ f0/1–f0/8)، منافذ الراوتر التسلسلية s0/0/0 و s0/0/1، مدقّق شبكة المختبر (الـ Hub والكوابل التسلسلية هنا، والباقي بمدقّق `@2` نفسه)، حساب IPv6، حالة الراوتر في المختبر (منفصلة عن حالة الامتحان) |
| `src/studentTools/netLabEngine.ts` | الخطافات؛ جدول التوجيه: المتصل والمحلي، الثابت (عبر عنوان أو منفذ خروج، والمسار الافتراضي)، RIP و OSPF و EIGRP على تجاورات حقيقية (نفس الشبكة الفرعية، الواجهتان up، `network` للبروتوكول نفسه، نفس AS لـ EIGRP ونفس المنطقة لـ OSPF، والوصول في الطبقة الثانية)، المسافة الإدارية 0/1/90/110/120 وحدّ 15 قفزة لـ RIP؛ رحلة الحزمة عبر أي عدد من الراوترات: ACL داخل ← NAT من الخارج ← التوجيه ← NAT من الداخل ← ACL خارج، ثم ARP للقفزة التالية بالطبقة الثانية للمحاكي، والرد يجب أن يعود للمرسل؛ ACL قياسية (1–99) وموسّعة (100–199) مع المنع الضمني؛ NAT ثابت و PAT؛ IPv6 (عناوين، `ipv6 unicast-routing`، مسارات ثابتة، ping و tracert) |
| `src/studentTools/netLabCli.ts` | أوامر الراوتر الإضافية (ما لا يعرفه يمرّ إلى CLI الامتحان دون تغيير)، وأوامر العرض: `show ip route`، `running-config`، `ip interface brief` مع المنافذ التسلسلية، `access-lists`، `ip nat translations`، `ip protocols`، `ip ospf neighbor`، `ip eigrp neighbors`، `ipv6 interface brief`، `ipv6 route` |
| `src/studentTools/netLabReplay.ts` | إعادة التشغيل: runtime المحاكي نفسه (`createNet2Runtime` / `applyNet2Action`) على إعداد المختبر، مع عملية `host.setIpv6`، و ping / tracert لعنوان IPv6، وسطر IPv6 في `ipconfig` |
| الأداة | زر «+ Hub»، نموذج IPv6 للحاسوب، قائمة الأوامر الإضافية تحت سطر أوامر الراوتر |

**التغطية بعد N2** (مقارنة بـ §6):

| الموضوع | الآن |
|---|---|
| Hub | ✅ يكرّر الإطار لكل المنافذ (مجال تصادم واحد) |
| WAN | ✅ كابل Serial بين راوترين، `clock rate`، تغليف HDLC / PPP (يجب أن يتطابق الطرفان وإلا يبقى الخط down) |
| ip route | ✅ إلى عنوان القفزة التالية أو منفذ خروج، المسار الافتراضي، `tracert` متعدد القفزات |
| RIP / OSPF / EIGRP | ✅ أساسي: `network`، تجاورات حقيقية، المسارات R / O / D في `show ip route`، `default-information originate` لـ RIP و OSPF. **مبسّط:** التكلفة 1 لكل GigabitEthernet و 64 لكل Serial؛ لا مؤقّتات ولا تقارب؛ لا تلخيص؛ عملية OSPF واحدة ونظام EIGRP واحد لكل راوتر |
| ACL | ✅ قياسية وموسّعة بالأرقام، `ip access-group` داخل / خارج، المنع الضمني. **غير مدعوم:** ACL بالأسماء، `established` |
| NAT | ✅ ثابت و PAT (`overload` على منفذ). **غير مدعوم:** مجمّع NAT ديناميكي (`ip nat pool`) |
| IPv6 | ✅ أساسي: عناوين ثابتة للراوتر والحاسوب، مسارات ثابتة، ping و tracert و ipconfig. **غير مدعوم:** SLAAC و DHCPv6، OSPFv3، العناوين المحلية للرابط |

**الأدلة:**

| الاختبار | ماذا يثبت |
|---|---|
| `src/studentTools/networkLab.n2.test.ts` (18) | الـ Hub؛ الكابل التسلسلي (راوتر ↔ راوتر فقط، عدم تطابق PPP / HDLC)؛ التوجيه الثابت عبر راوترين (اتجاه واحد لا يكفي، `tracert` بقفزتين، المسار الافتراضي إلى منفذ خروج، رفض عنوان/قناع غير متسقين)؛ OSPF (تجاوران، O، منطقة مختلفة = لا تجاور)، RIP (R وعدد القفزات)، EIGRP (D، AS مختلف = لا تجاور)، الثابت يغلب الديناميكي؛ ACL قياسية، موسّعة تمنع ICMP ويمرّ HTTP؛ PAT (الشبكة الداخلية تصل إلى شبكة بلا مسار للعودة)، NAT ثابت (الخارج يصل بالعنوان العام فقط)؛ IPv6 عبر راوترين وبدون `ipv6 unicast-routing` لا تمرير، ورفض القيم الخاطئة؛ **الامتحان كما هو:** المدقّق يرفض Hub وكابلًا تسلسليًا وخطافات، و CLI الامتحان يجيب «غير مدعوم» على الأوامر الثلاثة؛ ملف شبكة فيها Hub و Serial يُقرأ ويُكتب |
| `networkLab.n1.tool.test.tsx` (+1) | الـ Hub بلا إعدادات، نموذج IPv6 يحفظ، قائمة أوامر الراوتر الإضافية والمنافذ التسلسلية |
| حزم المحاكي القائمة (170 + الباقي) | تمرّ دون أي تغيير بعد إضافة الخطافات |
| `scripts/check-network-lab-browser.mjs` | يضيف على 1280: شبكة PC1 — R1 ═Serial═ R2 — PC2 تُبنى بالواجهة، والراوتران يُبرمجان بسطر الأوامر (عناوين، `clock rate`، OSPF)؛ `show ip route` في R1 فيه `O 192.168.2.0/24 [110/65] via 10.0.0.2`؛ `tracert` من PC1 يعبر R1 و R2؛ ومسار الحركة يُعلَن |

## 12. Fix — the IP Configuration fields looked empty after «حفظ» (2026-11-26)

**Symptom.** In networkTopology@2's Desktop (`src/networkTopology2/Net2Panels.tsx`, IP Configuration), a saved address looked empty. The
value was saved and used: ping worked and the server judged it right.

**Cause.**
- Each `.net2-field` is a grid item with the default `min-width: auto`, so its input kept its intrinsic ~20ch width (≈335 px) inside a
  ≈200 px column.
- The left-aligned LTR value therefore slid under the neighbouring field.

**Fix** (`src/networkTopology2/net2.css`):
- `.net2-fields > *, .net2-field { min-width: 0 }`;
- `.net2-field > input, .net2-field > select { width: 100%; min-width: 0; box-sizing: border-box }`.

**Fail-first evidence.** `scripts/check-network-build-browser.mjs` measures that every input lies inside its field:
- on the baseline `735b9b7e`: ✗ at 1280 and 390;
- with the fix: ✓.

A CSS pin (`src/networkTopology2/net2FieldsFit.test.ts`) keeps the rules. The same panel serves exam smartSim questions, which get the
same fix.

## 13. N3 — drag-to-connect, the cable type and the cable style (owner request 2026-11-29)

**Request.** Connecting with the «توصيل كابل» form was slow: the owner asked for a handle on a device, dragged onto another device, that
opens the two devices' port lists and connects them with the right cable; and for cable styles (straight, right-angled, curved) that
follow a dragged device.

**What the learner sees** (`src/studentTools/NetworkLabTool.tsx`, `src/networkTopology2/Net2Diagram.tsx`):
- a **(+) handle** on each device that still has a free port (shown on hover and on the selected device; always visible on touch);
- dragging it draws a line that **snaps** to the device under the pointer; dropping there opens a **port chooser** next to the drop, with
  the first matching free ports already chosen (`proposePorts`) and the **cable type** written under them; «صِل» connects, «إلغاء» or
  Escape closes it; a drop on empty space does nothing;
- choosing a serial port on one side keeps only serial ports on the other (`matchingPorts`), in the chooser and in the old form;
- **cable styles**: «مستقيمة», «بزوايا قائمة», «منحنية». Right-angled cables leaving the same side of a device are fanned out along it;
  parallel cables between the same two devices are spread apart; port labels sit just outside each device, with a halo;
- the **cable type** is drawn by colour (a legend above the diagram) and named in the cable list and in each cable's tooltip.

**The cable rule** (`src/studentTools/netLabCable.ts`, the textbook rule): two serial ports → serial (DCE/DTE); unlike devices
(switch / hub / AP ↔ router / PC / laptop / server) → straight-through; like devices → crossover.

**Boundaries.**
- The cable type is **presentation only**: never stored, never sent, and it changes nothing the simulator does. The validator still
  decides which cables exist (`validateLabConfig`).
- The cable style is a preference of this browser (`eb.networkLab.linkStyle.v1`), never in the network, its file or its draft.
- The exam and authoring diagrams pass none of the new props and draw exactly as before: no handle, straight lines. One shared change:
  a click on a device in an editable diagram no longer saves an unchanged position.
- The «توصيل كابل» form stays: it is the keyboard path.

**Tests.** `src/studentTools/networkLab.n3.connect.test.tsx`: the cable rule, the port proposal, the three paths and their labels,
drag → chooser → connect, the serial restriction, Escape and an empty drop, the style preference, and the unchanged exam diagram.

## 14. N4 — picking a cable, port status lights, connecting from the keyboard (owner request 2026-11-30)

**Picking a cable.**
- Each cable has a wide invisible hit line on the diagram. A click picks it: the cable is highlighted, and a panel shows its ends, its
  type and its state.
- When the cable is down, the panel names the usual cause: `shutdown`, or a port Port Security disabled. A serial cable also gets a
  reminder of `clock rate`.
- «احذف هذا الكابل» removes it. «إغلاق», Escape or a click on the empty diagram closes the panel.
- The cable list offers the same panel from the keyboard: each cable is a toggle button.
- A cable and a device are not shown together: picking one closes the other.

**Port status lights.**
- A light sits at each end of every cable, where it leaves the device: filled green while the link is up, hollow red while it is down.
  Hollow red means the state does not rest on colour alone.
- The state is networkTopology@2's own `linkUp` (through `linkDown`), so both ends turn red together, as in Packet Tracer.
- `src/net2Network.ts` is part of the server's grading build and is **not** changed. The per-end administrative state is not exported,
  so the lights do not say which end is shut; the panel's text names both possibilities.

**Connecting from the keyboard.**
- «صِل بجهاز» in a device's panel lists the devices that still have a free port.
- Choosing one opens the same port chooser (at the top of the diagram), with focus on its first list.
- «صِل», «إلغاء» or Escape gives focus back to «صِل بجهاز».

**Boundaries.**
- The exam and authoring diagrams pass none of the new props (`selectedLinkId`, `onSelectLink`, `onBackground`, `portLights`) and are
  unchanged.
- Nothing is stored and the lab file is unchanged.

**Tests.** `src/studentTools/networkLab.n4.cables.test.tsx`: keyboard connect and focus return; picking in the diagram and in the list;
delete, Escape and an empty-diagram click; lights through `shutdown` / `no shutdown`; and no lights or picking in the exam diagram.
