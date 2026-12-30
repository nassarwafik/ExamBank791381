// Learning Materials — «تدرّب واسترجع» (course 791381s, module m41): ADDED revision material, not a section of the printed booklet.
// Every page is teacher-enrichment and marked `revision` (docs/enterprise-snet2-quick-revision.md), so it is never a source of the assistant. The page
// source names the booklet pages the topic comes from. The booklet itself (m00–m36) is unchanged.

import type { ContentModule, ContentSource } from "../../types";

const NOTE = "مادة مراجعة مضافة عن موضوع هذه الصفحات من الأوراق (ليست صفحة من الأوراق المطبوعة).";
const src = (from: number, to?: number): ContentSource => ({ kind: "book", sourceId: "791381s", pdfPageStart: from, ...(to ? { pdfPageEnd: to } : {}), sourceNote: NOTE });

const content: ContentModule = {
  id: "791381s-m41",
  title: "تدرّب واسترجع",
  order: 41,
  lessons: [
    {
      id: "791381s-m41-l01", title: "بطاقات التذكّر", order: 1,
      pages: [
        {
          id: "791381s-m41-l01-p01", title: "بطاقات: مصطلحات أساسية", order: 1, revision: true, source: src(1, 28),
          blocks: [
            {
              id: "m41-l01-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "قل الجواب بصوت مسموع أو اكتبه، ثم أظهره. كن صادقًا مع نفسك: البطاقة التي لم تعرفها ستعود إليك." }],
            },
            {
              id: "m41-l01-p01-fc1", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "مصطلحات أساسية", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "شبكة أجهزة في مكان صغير مثل بيت أو مدرسة", back: "LAN" },
                { front: "شبكة تربط مدنًا أو دولًا", back: "WAN" },
                { front: "عنوان من 48 بت مكتوب بنظام Hex", back: "MAC" },
                { front: "عنوان من 32 بت يعطى للجهاز في الشبكة", back: "IPv4" },
                { front: "الجهاز الذي يصل بين شبكات مختلفة", back: "Router (راوتر)" },
                { front: "الجهاز الذي يرسل الإطار حسب عنوان MAC", back: "Switch (سويتش)" },
                { front: "الجهاز الذي يرسل كل ما يصله إلى كل المنافذ ما عدا المنفذ الذي وصل منه", back: "Hub (هَب)" },
                { front: "عنوان الراوتر الذي يخرج منه الجهاز من شبكته", back: "البوابة الافتراضية (Default Gateway)" },
                { front: "كم بتًا في عنوان IPv6؟", back: "128" },
                { front: "شكل توصيل فيه كل الأجهزة متصلة بجهاز مركزي", back: "Star (نجمة)" },
                { front: "ماذا يحدّد القناع Subnet Mask؟", back: "أي جزء للشبكة وأي جزء للجهاز" },
                { front: "إرسال من جهاز إلى جهاز واحد", back: "Unicast" },
                { front: "إرسال إلى كل أجهزة الشبكة", back: "Broadcast" },
                { front: "إرسال إلى مجموعة محدّدة", back: "Multicast" },
                { front: "شبكة فيها خادم مركزي يعطي الخدمات", back: "Client-Server" },
                { front: "شبكة كل حاسوب فيها خادم وزبون معًا", back: "Peer-to-Peer" },
              ] },
            },
            {
              id: "m41-l01-p01-fc2", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "مفاهيم صغيرة تُسأل كثيرًا", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "عنوان يبدأ بـ 169.254", back: "APIPA: خادم DHCP لم يجب" },
                { front: "العنوان 127.0.0.1", back: "Localhost، أي الجهاز نفسه" },
                { front: "يمنع الحلقات بين السويتشات", back: "STP" },
                { front: "من يصبح Root Bridge في STP؟", back: "صاحب أصغر Bridge ID: الأولوية أولًا، ثم أصغر MAC" },
                { front: "من يفصل مجالات البث؟", back: "الراوتر و VLAN" },
                { front: "كل منفذ في السويتش", back: "مجال تصادم مستقل" },
                { front: "إرسال واستقبال في نفس الوقت", back: "Full Duplex" },
                { front: "يسمع الكابل قبل الإرسال ويعالج التصادم", back: "CSMA/CD" },
              ] },
            },
            {
              id: "m41-l01-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما اختصار الشبكة المحلية؟", answer: "LAN",
                feedback: { explanation: "LAN اختصار Local Area Network، أي شبكة محلية." } },
              reviewPageId: "791381s-m01-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m41-l01-p02", title: "بطاقات: البروتوكولات والمنافذ", order: 2, revision: true, source: src(34, 36),
          blocks: [
            {
              id: "m41-l01-p02-fc1", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "ما رقم المنفذ؟", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "HTTP", back: "80 (TCP)" },
                { front: "HTTPS", back: "443 (TCP)" },
                { front: "DNS", back: "53 (UDP غالبًا، ويستعمل TCP أيضًا)" },
                { front: "DHCP", back: "67 للخادم و 68 للجهاز (UDP)" },
                { front: "SSH", back: "22 (TCP)" },
                { front: "Telnet", back: "23 (TCP)" },
                { front: "FTP", back: "21 للأوامر و 20 للبيانات (TCP)" },
                { front: "SMTP", back: "25 (TCP)" },
                { front: "POP3", back: "110 (TCP)" },
                { front: "IMAP", back: "143 (TCP)" },
                { front: "TFTP", back: "69 (UDP)" },
              ] },
            },
            {
              id: "m41-l01-p02-fc2", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "ما عمل البروتوكول؟", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "DNS", back: "يحوّل اسم الموقع إلى عنوان IP" },
                { front: "DHCP", back: "يعطي الأجهزة عناوين تلقائيًا" },
                { front: "ARP", back: "يجد عنوان MAC لعنوان IP معروف" },
                { front: "ICMP", back: "رسائل الفحص، مثل ping" },
                { front: "TCP", back: "نقل موثوق: يتأكّد من الوصول ويعيد ما ضاع" },
                { front: "UDP", back: "نقل سريع بلا تأكّد من الوصول" },
                { front: "SMTP", back: "إرسال البريد" },
                { front: "NAT", back: "يحوّل العنوان الخاص إلى عنوان عام" },
              ] },
            },
            {
              id: "m41-l01-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما رقم منفذ HTTPS؟", answer: "443",
                feedback: { explanation: "HTTPS على 443، و HTTP على 80." } },
              reviewPageId: "791381s-m21-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m41-l01-p03", title: "بطاقات: السويتش و VLAN", order: 3, revision: true, source: src(43, 58),
          blocks: [
            {
              id: "m41-l01-p03-fc1", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "السويتش و VLAN", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "شبكة منفصلة نصنعها داخل السويتش", back: "VLAN" },
                { front: "منفذ لحاسوب، فيه VLAN واحدة", back: "Access" },
                { front: "منفذ يحمل عدة VLAN", back: "Trunk" },
                { front: "المعيار الذي يضيف رقم VLAN إلى الإطار", back: "802.1Q (dot1q)" },
                { front: "VLAN التي تمرّ على Trunk بلا Tag", back: "Native VLAN" },
                { front: "رقم Native VLAN الافتراضي", back: "1" },
                { front: "البروتوكول الذي ينشر قائمة VLAN بين السويتشات", back: "VTP" },
                { front: "وضع VTP الذي لا يستطيع إضافة VLAN", back: "Client" },
                { front: "كيف تتواصل VLAN 10 مع VLAN 20؟", back: "عن طريق راوتر (أو سويتش طبقة 3)" },
                { front: "واجهة فرعية على الراوتر لكل VLAN", back: "Router on a Stick" },
              ] },
            },
            {
              id: "m41-l01-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "منفذ يربط سويتشين وتمرّ فيه ثلاث شبكات VLAN. ما نوعه؟", options: [{ id: "a", text: "Access" }, { id: "b", text: "Trunk", correct: true }, { id: "c", text: "Console" }, { id: "d", text: "VTY" }],
                feedback: { explanation: "عدة VLAN في كابل واحد تحتاج Trunk." } },
              reviewPageId: "791381s-m16-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m41-l01-p04", title: "بطاقات: التوجيه وقوائم التحكم", order: 4, revision: true, source: src(78, 93),
          blocks: [
            {
              id: "m41-l01-p04-fc1", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "التوجيه وقوائم التحكم", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "الحرف C في جدول التوجيه", back: "شبكة موصولة مباشرة (Connected)" },
                { front: "الحرف S في جدول التوجيه", back: "مسار ثابت (Static)" },
                { front: "الحرف O في جدول التوجيه", back: "تعلّمه من OSPF" },
                { front: "الحرف D في جدول التوجيه", back: "تعلّمه من EIGRP" },
                { front: "المسافة الإدارية (AD) لـ OSPF", back: "110" },
                { front: "المسافة الإدارية لـ EIGRP الداخلي", back: "90" },
                { front: "المسافة الإدارية لمسار ثابت", back: "1" },
                { front: "كيف يحسب OSPF أفضل طريق؟", back: "حسب الكلفة (Cost)" },
                { front: "الـ Wildcard للقناع 255.255.255.0", back: "0.0.0.255" },
                { front: "أرقام Standard ACL", back: "1–99" },
                { front: "أرقام Extended ACL", back: "100–199" },
                { front: "السطر المخفي في نهاية كل ACL", back: "deny any (يمنع كل شيء)" },
                { front: "أين نضع Standard ACL؟", back: "قريبًا من الهدف" },
                { front: "أين نضع Extended ACL؟", back: "قريبًا من المصدر" },
              ] },
            },
            {
              id: "m41-l01-p04-fc2", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "تقنيات WAN", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "شبكة تصل فروعًا بعيدة، غالبًا عن طريق شركة اتصالات", back: "WAN" },
                { front: "تقنية قديمة تنقل Frames بأحجام مختلفة", back: "Frame Relay" },
                { front: "تقنية قديمة تنقل خلايا بحجم ثابت: 53 بايت", back: "ATM" },
                { front: "بروتوكول Cisco الافتراضي على خط Serial بين راوترين", back: "HDLC" },
                { front: "بروتوكول على خط Serial يدعم اسم مستخدم وكلمة مرور", back: "PPP" },
                { front: "يربط فروعًا كثيرة داخل مدينة واحدة", back: "Metro Ethernet" },
                { front: "كيف نفصل بين زبائن Metro Ethernet؟", back: "بـ VLAN لكل زبون" },
                { front: "أمر السرعة على جهة DCE في كابل Serial", back: "clock rate" },
              ] },
            },
            {
              id: "m41-l01-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما المسافة الإدارية (AD) لبروتوكول OSPF؟", answer: "110",
                feedback: { explanation: "110 لـ OSPF، و 90 لـ EIGRP الداخلي، و 1 للمسار الثابت." } },
              reviewPageId: "791381s-m27-l01-p06",
            },
          ],
        },
        {
          id: "791381s-m41-l01-p05", title: "بطاقات: الأمان واللاسلكي", order: 5, revision: true, source: src(37, 40),
          blocks: [
            {
              id: "m41-l01-p05-fc1", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "الأمان واللاسلكي", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "اتصال عن بُعد مشفّر", back: "SSH" },
                { front: "اتصال عن بُعد بلا تشفير", back: "Telnet" },
                { front: "أضعف حماية لشبكة لاسلكية", back: "WEP" },
                { front: "التشفير في WPA2", back: "AES" },
                { front: "اسم الشبكة اللاسلكية", back: "SSID" },
                { front: "منطقة منفصلة نضع فيها الخوادم التي يصل إليها الناس من الإنترنت", back: "DMZ" },
                { front: "رسالة مزيّفة تطلب كلمة المرور", back: "Phishing (تصيّد)" },
                { front: "إغراق الخادم بطلبات كثيرة من جهاز واحد", back: "DoS" },
                { front: "إغراق الخادم من أجهزة كثيرة معًا", back: "DDoS" },
                { front: "شخص يقف بين الطرفين ويقرأ البيانات", back: "MitM" },
                { front: "تزييف عنوان المرسل", back: "Spoofing" },
                { front: "السيطرة على جلسة مفتوحة", back: "Session Hijacking" },
                { front: "نفق مشفّر عبر الإنترنت", back: "VPN" },
                { front: "شبكة Wi-Fi في البيت أو المدرسة", back: "WLAN" },
                { front: "شبكة البلوتوث", back: "WPAN" },
                { front: "شبكة الهاتف الخلوي 4G و 5G", back: "WWAN" },
                { front: "يسمح للمنفذ بأجهزة معروفة فقط", back: "Port Security" },
                { front: "وضع المخالفة الذي يغلق المنفذ", back: "shutdown (الافتراضي)" },
                { front: "كلمة مرور للوضع المتقدّم (\u2066Router#\u2069)، مخزّنة بشكل آمن", back: "enable secret" },
              ] },
            },
            {
              id: "m41-l01-p05-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي حماية تختار لشبكة بيتك إذا كان كل ما عندك يدعمها؟", options: [{ id: "a", text: "WEP" }, { id: "b", text: "بلا كلمة مرور" }, { id: "c", text: "WPA3", correct: true }, { id: "d", text: "WPA" }],
                feedback: { explanation: "WPA3 هي الأحدث والأقوى. إذا كان جهاز قديم لا يدعمها نستعمل WPA2." } },
              reviewPageId: "791381s-m20-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m41-l01-p06", title: "بطاقات: ما الأمر؟", order: 6, revision: true, source: src(41, 58),
          blocks: [
            {
              id: "m41-l01-p06-fc1", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "من المهمة إلى الأمر", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "الدخول إلى وضع الإعدادات العامة", back: "configure terminal" },
                { front: "تغيير اسم الجهاز إلى R1", back: "hostname R1" },
                { front: "تشغيل واجهة الراوتر", back: "no shutdown" },
                { front: "عرض الواجهات وعناوينها باختصار", back: "show ip interface brief" },
                { front: "عرض جدول التوجيه", back: "show ip route" },
                { front: "عرض شبكات VLAN", back: "show vlan brief" },
                { front: "جعل المنفذ Trunk", back: "switchport mode trunk" },
                { front: "ربط المنفذ بـ VLAN 10", back: "switchport access vlan 10" },
                { front: "حفظ الإعدادات", back: "copy running-config startup-config" },
                { front: "عنوان الحاسوب وبوابته و MAC (على الحاسوب)", back: "ipconfig /all" },
                { front: "فحص الوصول إلى جهاز", back: "ping" },
                { front: "كل الراوترات في الطريق (على الحاسوب)", back: "tracert" },
              ] },
            },
            {
              id: "m41-l01-p06-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الأمر الذي يشغّل واجهة الراوتر؟", answer: "no shutdown", accept: ["no shut","no sh"],
                feedback: { explanation: "واجهات الراوتر مغلقة في البداية، و no shutdown يشغّلها." } },
              reviewPageId: "791381s-m25-l01-p01",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m41-l02", title: "أكمل الأمر", order: 2,
      pages: [
        {
          id: "791381s-m41-l02-p01", title: "أكمل: أوامر السويتش", order: 1, revision: true, source: src(41, 55),
          blocks: [
            {
              id: "m41-l02-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "في كل أمر كلمة ناقصة مكان الخط. اكتب الكلمة الناقصة فقط." }],
            },
            {
              id: "m41-l02-p01-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "Switch(config)# ____ f0/1",
            },
            {
              id: "m41-l02-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ندخل إلى المنفذ. ما الكلمة الناقصة؟", answer: "interface", accept: ["int"],
                feedback: { explanation: "interface ثم اسم المنفذ. الاختصار int مقبول." } },
              reviewPageId: "791381s-m16-l01-p05",
            },
            {
              id: "m41-l02-p01-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "Switch(config-if)# switchport mode ____",
            },
            {
              id: "m41-l02-p01-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "المنفذ لحاسوب. ما الكلمة الناقصة؟", answer: "access", accept: ["acc"],
                feedback: { explanation: "access لجهاز واحد في VLAN واحدة. و trunk بين السويتشات." } },
              reviewPageId: "791381s-m16-l01-p05",
            },
            {
              id: "m41-l02-p01-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "Switch(config-if)# switchport ____ vlan 10",
            },
            {
              id: "m41-l02-p01-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نربطه بـ VLAN 10. ما الكلمة الناقصة؟", answer: "access", accept: ["acc"],
                feedback: { explanation: "switchport access vlan 10 يضع المنفذ في VLAN 10." } },
              reviewPageId: "791381s-m16-l01-p05",
            },
            {
              id: "m41-l02-p01-c4", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "Switch(config-if)# switchport mode ____",
            },
            {
              id: "m41-l02-p01-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "المنفذ نحو سويتش آخر. ما الكلمة الناقصة؟", answer: "trunk", accept: ["tr","tru"],
                feedback: { explanation: "بين السويتشات نحتاج trunk ليحمل عدة VLAN." } },
              reviewPageId: "791381s-m19-l01-p03",
            },
            {
              id: "m41-l02-p01-c5", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "Switch# show ____ brief",
            },
            {
              id: "m41-l02-p01-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نعرض الشبكات المنفصلة داخل السويتش ومنافذها. ما الكلمة الناقصة؟", answer: "vlan",
                feedback: { explanation: "show vlan brief يعرض كل VLAN ومنافذ Access التابعة لها." } },
              reviewPageId: "791381s-m16-l01-p05",
            },
            {
              id: "m41-l02-p01-c6", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "Switch(config-if)# switchport trunk ____ vlan 99",
            },
            {
              id: "m41-l02-p01-q6", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "هذه الـ VLAN تمرّ بلا Tag. ما الكلمة الناقصة؟", answer: "native",
                feedback: { explanation: "native هي الـ VLAN التي تمرّ على Trunk بلا Tag، ويجب أن تكون نفسها على الطرفين." } },
              reviewPageId: "791381s-m17-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m41-l02-p02", title: "أكمل: أوامر الراوتر", order: 2, revision: true, source: src(76, 86),
          blocks: [
            {
              id: "m41-l02-p02-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "Router(config-if)# ____ shutdown",
            },
            {
              id: "m41-l02-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نشغّل الواجهة. ما الكلمة الناقصة؟", answer: "no",
                feedback: { explanation: "no أمام الأمر يلغيه: no shutdown يلغي الإغلاق." } },
              reviewPageId: "791381s-m25-l01-p01",
            },
            {
              id: "m41-l02-p02-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "R1(config)# ip ____ 192.168.2.0 255.255.255.0 10.0.0.2",
            },
            {
              id: "m41-l02-p02-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "مسار ثابت. ما الكلمة الناقصة؟", answer: "route",
                feedback: { explanation: "ip route ثم الشبكة البعيدة، ثم قناعها، ثم الراوتر التالي." } },
              reviewPageId: "791381s-m27-l01-p03",
            },
            {
              id: "m41-l02-p02-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "R1(config-router)# network 192.168.1.0 0.0.0.255 ____ 0",
            },
            {
              id: "m41-l02-p02-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "مع OSPF. ما الكلمة الناقصة؟", answer: "area",
                feedback: { explanation: "OSPF يحتاج رقم المنطقة: area 0." } },
              reviewPageId: "791381s-m28-l01-p03",
            },
            {
              id: "m41-l02-p02-c4", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "R1(config)# router ____ 100",
            },
            {
              id: "m41-l02-p02-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نشغّل البروتوكول الذي مسافته الإدارية 90، بالرقم 100. ما الكلمة الناقصة؟", answer: "eigrp",
                feedback: { explanation: "router eigrp ثم رقم AS، ويجب أن يكون نفسه على كل الراوترات." } },
              reviewPageId: "791381s-m29-l01-p03",
            },
            {
              id: "m41-l02-p02-c5", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "Router(config-subif)# encapsulation dot1Q ____",
            },
            {
              id: "m41-l02-p02-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "واجهة فرعية لـ VLAN 20. ما الكلمة الناقصة؟", answer: "20",
                feedback: { explanation: "الرقم بعد dot1Q هو رقم الـ VLAN." } },
              reviewPageId: "791381s-m19-l01-p06",
            },
          ],
        },
        {
          id: "791381s-m41-l02-p03", title: "أكمل: الخدمات والحماية", order: 3, revision: true, source: src(67, 75),
          blocks: [
            {
              id: "m41-l02-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "R1(dhcp-config)# ____ 192.168.1.1",
            },
            {
              id: "m41-l02-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "في DHCP، البوابة. ما الكلمة الناقصة؟", answer: "default-router",
                feedback: { explanation: "default-router هو عنوان البوابة الذي تأخذه الأجهزة." } },
              reviewPageId: "791381s-m22-l01-p03",
            },
            {
              id: "m41-l02-p03-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "R1(config)# ip dhcp ____ LAN",
            },
            {
              id: "m41-l02-p03-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نبدأ مجموعة عناوين باسم LAN. ما الكلمة الناقصة؟", answer: "pool",
                feedback: { explanation: "ip dhcp pool ثم اسم المجموعة." } },
              reviewPageId: "791381s-m22-l01-p03",
            },
            {
              id: "m41-l02-p03-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "Switch(config-if)# switchport ____",
            },
            {
              id: "m41-l02-p03-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نشغّل حماية المنفذ. ما الكلمة الناقصة؟", answer: "port-security",
                feedback: { explanation: "هذا السطر وحده يشغّل الحماية. وباقي الأسطر تضبطها." } },
              reviewPageId: "791381s-m35-l01-p05",
            },
            {
              id: "m41-l02-p03-c4", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "R1(config-if)# ip ____ 100 in",
            },
            {
              id: "m41-l02-p03-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نربط القائمة 100 بالواجهة. ما الكلمة الناقصة؟", answer: "access-group",
                feedback: { explanation: "access-group للواجهة، و access-class لخطوط VTY." } },
              reviewPageId: "791381s-m30-l01-p05",
            },
            {
              id: "m41-l02-p03-c5", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "R1(config)# access-list 1 permit 172.16.0.0 ____",
            },
            {
              id: "m41-l02-p03-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نسمح في قائمة تحكّم لشبكة قناعها 255.255.0.0. ما الكلمة الناقصة؟", answer: "0.0.255.255",
                feedback: { explanation: "هنا نكتب Wildcard، وهو 255 ناقص كل قسم من القناع: 0 ثم 0 ثم 255 ثم 255." } },
              reviewPageId: "791381s-m33-l01-p03",
            },
            {
              id: "m41-l02-p03-c6", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: "R1(config)# ip nat inside source list 1 interface g0/1 ____",
            },
            {
              id: "m41-l02-p03-q6", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "PAT. ما الكلمة الناقصة؟", answer: "overload",
                feedback: { explanation: "overload يسمح لأجهزة كثيرة أن تستعمل عنوانًا عامًا واحدًا." } },
              reviewPageId: "791381s-m36-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m41-l02-p04", title: "اكتب الإعداد كاملًا على ورقة", order: 4, revision: true, source: src(45, 58),
          blocks: [
            {
              id: "m41-l02-p04-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "في الامتحان نكتب إعدادًا كاملًا. اكتب على ورقة أولًا، ثم أظهر الحل وقارن سطرًا بسطر." }],
            },
            {
              id: "m41-l02-p04-d1", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "192.168.1.0/24   192.168.2.0/24",
                "      |                |",
                " g0/0[R1]------------[R2]",
                "    10.0.0.1   10.0.0.2",
              ].join("\n"),
            },
            {
              id: "m41-l02-p04-fc1", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "عشر مهام: من الطلب إلى الأوامر", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "على R1: مسار ثابت إلى شبكة R2", back: "R1(config)# ip route 192.168.2.0 255.255.255.0 10.0.0.2" },
                { front: "على R1: منع Telnet من شبكته إلى كل مكان، والسماح بالباقي", back: "access-list 100 deny tcp 192.168.1.0 0.0.0.255 any eq 23\naccess-list 100 permit ip any any\ninterface g0/0\nip access-group 100 in" },
                { front: "على R1: تشغيل OSPF في المنطقة 0 للشبكتين الموصولتين (الخط بين الراوترين \u2066/30\u2069)", back: "router ospf 1\nnetwork 192.168.1.0 0.0.0.255 area 0\nnetwork 10.0.0.0 0.0.0.3 area 0" },
                { front: "على سويتش: VLAN 10 باسم MNG، والمنفذ f0/1 فيها", back: "vlan 10\nname MNG\nexit\ninterface f0/1\nswitchport mode access\nswitchport access vlan 10" },
                { front: "على سويتش: المنفذ g0/1 من نوع Trunk، و Native هي 99، ومسموح 10 و 20 و 99", back: "interface g0/1\nswitchport mode trunk\nswitchport trunk native vlan 99\nswitchport trunk allowed vlan 10,20,99" },
                { front: "على سويتش: حماية f0/5 لجهاز واحد يتعلّمه المنفذ وحده", back: "interface f0/5\nswitchport mode access\nswitchport port-security\nswitchport port-security maximum 1\nswitchport port-security mac-address sticky" },
                { front: "على R1: توزيع عناوين الشبكة 192.168.1.0 بـ DHCP، والبوابة 192.168.1.1", back: "ip dhcp excluded-address 192.168.1.1\nip dhcp pool LAN\nnetwork 192.168.1.0 255.255.255.0\ndefault-router 192.168.1.1" },
                { front: "على R1: توجيه بين VLAN 10 و VLAN 20 بكابل واحد على g0/0 (Router on a Stick)", back: "interface g0/0\nno shutdown\ninterface g0/0.10\nencapsulation dot1Q 10\nip address 192.168.10.254 255.255.255.0\ninterface g0/0.20\nencapsulation dot1Q 20\nip address 192.168.20.254 255.255.255.0" },
                { front: "على R1: خروج الشبكة 192.168.1.0 إلى الإنترنت بعنوان عام واحد. الداخل g0/0 والخارج g0/1", back: "access-list 1 permit 192.168.1.0 0.0.0.255\nip nat inside source list 1 interface g0/1 overload\ninterface g0/0\nip nat inside\ninterface g0/1\nip nat outside" },
                { front: "على R1: كلمة مرور للدخول عن بُعد", back: "line vty 0 4\npassword cisco\nlogin" },
              ] },
            },
            {
              id: "m41-l02-p04-t2", origin: "teacher-enrichment", type: "text", spans: [{ text: "كيف تصحّح لنفسك؟", style: "strong" }, { text: " هل دخلت إلى المكان الصحيح (واجهة أو بروتوكول)؟ هل العناوين والأقنعة صحيحة؟ هل نسيت سطر السماح أو " }, { text: "login", style: "code" }, { text: "؟" }],
            },
            {
              id: "m41-l02-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "في DHCP نكتب القناع العادي، وفي OSPF نكتب Wildcard.", answer: true,
                feedback: { explanation: "هذا من أكثر الأخطاء عند كتابة إعداد كامل." } },
              reviewPageId: "791381s-m33-l01-p03",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m41-l03", title: "اكتشف الخطأ", order: 3,
      pages: [
        {
          id: "791381s-m41-l03-p01", title: "أين الخطأ؟ السويتش", order: 1, revision: true, source: src(43, 58),
          blocks: [
            {
              id: "m41-l03-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "اقرأ الأوامر وقرّر وحدك أين المشكلة، ثم اختر الجواب." }],
            },
            {
              id: "m41-l03-p01-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch(config)# vlan 10",
                "Switch(config-vlan)# exit",
                "Switch(config)# interface f0/3",
                "Switch(config-if)# switchport mode access",
                "Switch(config-if)# switchport access vlan 20",
              ].join("\n"),
            },
            {
              id: "m41-l03-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أردنا وضع الحاسوب على f0/3 في VLAN 10. ما الخطأ؟", options: [{ id: "a", text: "الرقم في السطر الأخير يجب أن يكون 10", correct: true }, { id: "b", text: "يجب أن يكون المنفذ trunk" }, { id: "c", text: "VLAN 10 غير موجودة" }, { id: "d", text: "نسينا no shutdown" }],
                feedback: { explanation: "أنشأنا VLAN 10، لكن ربطنا المنفذ بـ VLAN 20." } },
              reviewPageId: "791381s-m16-l01-p05",
            },
            {
              id: "m41-l03-p01-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch(config)# interface f0/1",
                "Switch(config-if)# switchport mode access",
                "Switch(config-if)# switchport port-security maximum 1",
                "Switch(config-if)# switchport port-security violation restrict",
              ].join("\n"),
            },
            {
              id: "m41-l03-p01-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "وصلنا جهازًا ثانيًا إلى f0/1 والمنفذ لم يمنعه. لماذا؟", options: [{ id: "a", text: "restrict لا يمنع أحدًا" }, { id: "b", text: "ينقص السطر switchport port-security الذي يشغّل الحماية", correct: true }, { id: "c", text: "maximum يجب أن يكون 2" }, { id: "d", text: "port-security يعمل على trunk فقط" }],
                feedback: { explanation: "بدون السطر switchport port-security وحده تبقى الحماية مطفأة، حتى لو ضبطنا الباقي." } },
              reviewPageId: "791381s-m35-l01-p05",
            },
            {
              id: "m41-l03-p01-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router(config)# interface g0/0.10",
                "Router(config-subif)# ip address 192.168.10.254 255.255.255.0",
                "Router(config-subif)# encapsulation dot1Q 10",
              ].join("\n"),
            },
            {
              id: "m41-l03-p01-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "الراوتر رفض السطر الثاني. لماذا؟", options: [{ id: "a", text: "العنوان 192.168.10.254 غير صالح" }, { id: "b", text: "يجب كتابة encapsulation dot1Q قبل ip address", correct: true }, { id: "c", text: "يجب كتابة switchport mode trunk على الراوتر" }, { id: "d", text: "الواجهة الفرعية يجب أن تكون g0/0.1" }],
                feedback: { explanation: "الواجهة الفرعية تحتاج رقم VLAN أولًا، ثم العنوان." } },
              reviewPageId: "791381s-m19-l01-p06",
            },
            {
              id: "m41-l03-p01-c4", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router(config)# interface g0/0.15",
                "Router(config-subif)# encapsulation dot1Q 15",
                "Router(config-subif)# ip address 192.168.10.254 255.255.255.0",
              ].join("\n"),
            },
            {
              id: "m41-l03-p01-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "الشبكة 192.168.10.0 هي VLAN 10، وأجهزتها لا تصل إلى البوابة. ما الخطأ؟", options: [{ id: "a", text: "اسم الواجهة g0/0.15 ممنوع" }, { id: "b", text: "البوابة يجب أن تنتهي بـ 1" }, { id: "c", text: "القناع خاطئ" }, { id: "d", text: "الرقم بعد dot1Q يجب أن يكون 10", correct: true }],
                feedback: { explanation: "الرقم بعد dot1Q هو رقم الـ VLAN. أما 15 في اسم الواجهة g0/0.15 فليس خطأ، لأنه اسم فقط." } },
              reviewPageId: "791381s-m19-l01-p06",
            },
          ],
        },
        {
          id: "791381s-m41-l03-p02", title: "أين الخطأ؟ الراوتر", order: 2, revision: true, source: src(76, 93),
          blocks: [
            {
              id: "m41-l03-p02-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Router(config)# interface g0/0",
                "Router(config-if)# ip address 192.168.1.1 255.255.255.0",
                "Router(config-if)# end",
                "Router# show ip interface brief",
                "GigabitEthernet0/0  192.168.1.1  YES manual administratively down down",
              ].join("\n"),
            },
            {
              id: "m41-l03-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "لماذا لا تعمل الواجهة؟", options: [{ id: "a", text: "العنوان خاطئ" }, { id: "b", text: "القناع خاطئ" }, { id: "c", text: "لم نحفظ الإعدادات" }, { id: "d", text: "لم نكتب no shutdown", correct: true }],
                feedback: { explanation: "administratively down تعني أن الواجهة مغلقة بالإعدادات. الحل: no shutdown." } },
              reviewPageId: "791381s-m25-l01-p01",
            },
            {
              id: "m41-l03-p02-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# router ospf 1",
                "R1(config-router)# network 192.168.1.0 0.0.0.255",
              ].join("\n"),
            },
            {
              id: "m41-l03-p02-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ماذا ينقص السطر الثاني؟", options: [{ id: "a", text: "area 0 في نهايته", correct: true }, { id: "b", text: "رقم AS" }, { id: "c", text: "القناع 255.255.255.0" }, { id: "d", text: "اسم الواجهة" }],
                feedback: { explanation: "في OSPF نكتب المنطقة في كل سطر network. وبدونها يرفض الجهاز السطر." } },
              reviewPageId: "791381s-m28-l01-p03",
            },
            {
              id: "m41-l03-p02-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# access-list 100 deny tcp any any eq 23",
                "R1(config)# access-list 100 permit ip any any",
                "R1(config)# interface g0/0",
                "R1(config-if)# ip access-list 100 in",
              ].join("\n"),
            },
            {
              id: "m41-l03-p02-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أردنا منع Telnet، لكن الراوتر رفض السطر الأخير. ما الخطأ؟", options: [{ id: "a", text: "على الواجهة نكتب ip access-group وليس ip access-list", correct: true }, { id: "b", text: "يجب أن يكون السطر permit أولًا" }, { id: "c", text: "القائمة 100 من نوع Standard" }, { id: "d", text: "يجب كتابة area 0 في النهاية" }],
                feedback: { explanation: "access-list يكتب القائمة، و access-group يربطها بالواجهة." } },
              reviewPageId: "791381s-m30-l01-p05",
            },
            {
              id: "m41-l03-p02-c4", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# ip dhcp pool LAN",
                "R1(dhcp-config)# network 192.168.1.0 0.0.0.255",
                "R1(dhcp-config)# default-router 192.168.1.1",
              ].join("\n"),
            },
            {
              id: "m41-l03-p02-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما الخطأ في إعداد DHCP؟", options: [{ id: "a", text: "يجب كتابة area 0" }, { id: "b", text: "default-router يجب أن يكون 192.168.1.0" }, { id: "c", text: "اسم المجموعة يجب أن يكون رقمًا" }, { id: "d", text: "في network نكتب القناع العادي 255.255.255.0", correct: true }],
                feedback: { explanation: "Wildcard يستعمل في OSPF و ACL. أما DHCP فيأخذ القناع العادي." } },
              reviewPageId: "791381s-m22-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m41-l03-p03", title: "أين الخطأ؟ عنوان الحاسوب", order: 3, revision: true, source: src(9, 18),
          blocks: [
            {
              id: "m41-l03-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "IPv4 Address . . . : 192.168.1.20",
                "Subnet Mask  . . . : 255.255.255.0",
                "Default Gateway  . : 192.168.2.1",
              ].join("\n"),
            },
            {
              id: "m41-l03-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "الحاسوب يصل إلى جيرانه ولا يصل إلى الإنترنت. لماذا؟", options: [{ id: "a", text: "العنوان مكرّر" }, { id: "b", text: "القناع غير صالح" }, { id: "c", text: "الكابل مقطوع" }, { id: "d", text: "البوابة ليست في شبكة الحاسوب", correct: true }],
                feedback: { explanation: "شبكة الحاسوب 192.168.1.0، والبوابة في 192.168.2.0. يجب أن تكون البوابة في نفس الشبكة." } },
              reviewPageId: "791381s-m04-l01-p07",
            },
            {
              id: "m41-l03-p03-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "IPv4 Address . . . : 169.254.12.7",
                "Subnet Mask  . . . : 255.255.0.0",
                "Default Gateway  . :",
              ].join("\n"),
            },
            {
              id: "m41-l03-p03-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ماذا يعني هذا العنوان؟", options: [{ id: "a", text: "العنوان من خادم DHCP" }, { id: "b", text: "عنوان عام من شركة الإنترنت" }, { id: "c", text: "الحاسوب طلب عنوانًا من DHCP ولم يحصل على جواب", correct: true }, { id: "d", text: "العنوان كُتب بشكل صحيح يدويًا" }],
                feedback: { explanation: "العناوين 169.254 من نوع APIPA. افحص الكابل ثم خادم DHCP." } },
              reviewPageId: "791381s-m12-l01-p05",
            },
            {
              id: "m41-l03-p03-c3", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "IPv4 Address . . . : 192.168.1.255",
                "Subnet Mask  . . . : 255.255.255.0",
              ].join("\n"),
            },
            {
              id: "m41-l03-p03-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "لماذا يرفض الحاسوب هذا العنوان؟", options: [{ id: "a", text: "لأنه عنوان عام" }, { id: "b", text: "لأنه عنوان الشبكة" }, { id: "c", text: "لأنه عنوان الراوتر" }, { id: "d", text: "لأنه عنوان البث", correct: true }],
                feedback: { explanation: "مع \u2066/24\u2069 العنوان الأخير 255 هو عنوان البث، فلا يُعطى لجهاز." } },
              reviewPageId: "791381s-m04-l01-p05",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m41-l04", title: "توقّع المخرج", order: 4,
      pages: [
        {
          id: "791381s-m41-l04-p01", title: "ماذا سيظهر؟", order: 1, revision: true, source: src(34, 36),
          blocks: [
            {
              id: "m41-l04-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "قبل كل سؤال: غطِّ الخيارات، وتوقّع المخرج في ذهنك." }],
            },
            {
              id: "m41-l04-p01-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "Switch(config)# vlan 10",
                "Switch(config-vlan)# name MNG",
                "Switch(config-vlan)# exit",
                "Switch(config)# interface range f0/1 - 3",
                "Switch(config-if-range)# switchport mode access",
                "Switch(config-if-range)# switchport access vlan 10",
              ].join("\n"),
            },
            {
              id: "m41-l04-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "كتبنا show vlan brief. ماذا يظهر أمام VLAN 10؟", options: [{ id: "a", text: "MNG مع Fa0/1, Fa0/2, Fa0/3", correct: true }, { id: "b", text: "MNG بلا منافذ" }, { id: "c", text: "default مع كل المنافذ" }, { id: "d", text: "MNG مع Fa0/1 فقط" }],
                feedback: { explanation: "interface range ربط المنافذ الثلاثة بـ VLAN 10. وباقي المنافذ تبقى في VLAN 1." } },
              reviewPageId: "791381s-m16-l01-p05",
            },
            {
              id: "m41-l04-p01-c2", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "C    10.0.0.0/30 is directly connected, GigabitEthernet0/1",
                "C    10.0.0.8/30 is directly connected, GigabitEthernet0/2",
                "C    192.168.1.0/24 is directly connected, GigabitEthernet0/0",
                "O    192.168.2.0/24 [110/2] via 10.0.0.2, GigabitEthernet0/1",
                "S*   0.0.0.0/0 [1/0] via 10.0.0.9",
              ].join("\n"),
            },
            {
              id: "m41-l04-p01-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "إلى أين تذهب حزمة هدفها 192.168.2.7؟", options: [{ id: "a", text: "إلى 10.0.0.9" }, { id: "b", text: "إلى 10.0.0.2", correct: true }, { id: "c", text: "تُحذف" }, { id: "d", text: "إلى GigabitEthernet0/0" }],
                feedback: { explanation: "السطر O يناسب الهدف بدقّة أكبر من المسار الافتراضي، فيختاره الراوتر." } },
              reviewPageId: "791381s-m27-l01-p06",
            },
            {
              id: "m41-l04-p01-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "بنفس الجدول: إلى أين تذهب حزمة هدفها 8.8.8.8؟", options: [{ id: "a", text: "إلى 10.0.0.2" }, { id: "b", text: "إلى GigabitEthernet0/0" }, { id: "c", text: "تُحذف" }, { id: "d", text: "إلى 10.0.0.9", correct: true }],
                feedback: { explanation: "لا يوجد سطر مناسب غير المسار الافتراضي 0.0.0.0/0." } },
              reviewPageId: "791381s-m29-l01-p05",
            },
            {
              id: "m41-l04-p01-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "كتبنا ping إلى عنوان IP صحيح في شبكة أخرى، وظهر Request timed out. ما أول تفسير معقول؟", options: [{ id: "a", text: "اسم الموقع خاطئ" }, { id: "b", text: "لا يوجد نظام تشغيل" }, { id: "c", text: "خادم DNS مغلق" }, { id: "d", text: "لم يصل جواب: الجهاز مطفأ، أو الطريق مقطوع، أو جدار حماية يمنع", correct: true }],
                feedback: { explanation: "كتبنا عنوان IP، فلا علاقة لـ DNS. الرسالة تقول فقط إن الجواب لم يصل." } },
              reviewPageId: "791381s-m11-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m41-l04-p02", title: "ماذا سيحدث؟", order: 2, revision: true, source: src(53),
          blocks: [
            {
              id: "m41-l04-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "المنفذ فيه port-security مع maximum 1 و sticky، ولم نكتب أي سطر violation. وقد حفظ عنوان MAC للجهاز المعروف. وصلنا جهازًا غريبًا بدله وأرسل بيانات. ماذا يحدث؟", options: [{ id: "a", text: "يغلق المنفذ وتصبح حالته err-disabled", correct: true }, { id: "b", text: "يعمل بشكل عادي" }, { id: "c", text: "يُمنع فقط وتبقى الواجهة up" }, { id: "d", text: "يُحذف الجهاز القديم من القائمة" }],
                feedback: { explanation: "بدون سطر violation تكون العقوبة shutdown، وهي تغلق المنفذ عند المخالفة." } },
              reviewPageId: "791381s-m35-l01-p05",
            },
            {
              id: "m41-l04-p02-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# access-list 10 deny 192.168.2.0 0.0.0.255",
                "R1(config)# interface g0/1",
                "R1(config-if)# ip access-group 10 out",
              ].join("\n"),
            },
            {
              id: "m41-l04-p02-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "القائمة فيها هذا السطر فقط. من يستطيع أن يخرج من g0/1؟", options: [{ id: "a", text: "لا أحد، لأن السطر المخفي يمنع الباقي", correct: true }, { id: "b", text: "كل الشبكات إلا 192.168.2.0" }, { id: "c", text: "الشبكة 192.168.2.0 فقط" }, { id: "d", text: "الجميع" }],
                feedback: { explanation: "في النهاية يوجد deny any مخفي. يجب أن نضيف permit any." } },
              reviewPageId: "791381s-m30-l01-p04",
            },
            {
              id: "m41-l04-p02-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "سويتش في وضع VTP Transparent. كتبنا عليه vlan 30. أين تظهر VLAN 30؟", options: [{ id: "a", text: "على كل السويتشات" }, { id: "b", text: "على هذا السويتش فقط", correct: true }, { id: "c", text: "على سويتش Server فقط" }, { id: "d", text: "لا تظهر، لأن السويتش يرفض الأمر" }],
                feedback: { explanation: "Transparent يغيّر قائمته وحده، ولا ينشرها." } },
              reviewPageId: "791381s-m18-l01-p04",
            },
            {
              id: "m41-l04-p02-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "القائمة المسموحة على Trunk بين سويتشين هي 10,20. على كل سويتش حاسوب في VLAN 30، والحاسوبان في نفس الشبكة. هل ينجح ping بينهما؟", options: [{ id: "a", text: "لا، لأن VLAN 30 لا تمرّ على هذا الـ Trunk", correct: true }, { id: "b", text: "نعم، لأنهما في نفس VLAN" }, { id: "c", text: "نعم، إذا كان لهما نفس القناع" }, { id: "d", text: "ينجح من جهة واحدة" }],
                feedback: { explanation: "نضيفها بالأمر switchport trunk allowed vlan add 30 على الطرفين." } },
              reviewPageId: "791381s-m17-l01-p04",
            },
          ],
        },
        {
          id: "791381s-m41-l04-p03", title: "أي أمر أعطى هذا المخرج؟", order: 3, revision: true, source: src(32, 33),
          blocks: [
            {
              id: "m41-l04-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "في البجروت نقرأ مخرجًا حقيقيًا. اقرأ المخرج، وقرّر من أين جاء، ثم اختر." }],
            },
            {
              id: "m41-l04-p03-d1", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "Reply from 192.168.1.1: bytes=32",
                "time=2ms TTL=64",
              ].join("\n"),
            },
            {
              id: "m41-l04-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي أمر أعطى هذا المخرج؟", options: [{ id: "a", text: "tracert" }, { id: "b", text: "ipconfig" }, { id: "c", text: "ping", correct: true }, { id: "d", text: "arp -a" }],
                feedback: { explanation: "Reply from يعني أن الهدف أجاب على رسالة ping." } },
              reviewPageId: "791381s-m11-l01-p01",
            },
            {
              id: "m41-l04-p03-d2", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "192.168.1.1  a4-5e-60-11-22-33",
              ].join("\n"),
            },
            {
              id: "m41-l04-p03-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي أمر أعطى هذا السطر؟", options: [{ id: "a", text: "nslookup" }, { id: "b", text: "arp -a", correct: true }, { id: "c", text: "ping" }, { id: "d", text: "ipconfig" }],
                feedback: { explanation: "عنوان IP ومقابله عنوان MAC: هذا جدول ARP." } },
              reviewPageId: "791381s-m11-l01-p05",
            },
            {
              id: "m41-l04-p03-d3", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "Tracing route to example.com",
                " 1    1 ms  192.168.1.1",
                " 2   11 ms  10.20.0.1",
                " 3    *     Request timed out.",
                " 4   30 ms  203.0.113.9",
              ].join("\n"),
            },
            {
              id: "m41-l04-p03-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي أمر أعطى هذا المخرج؟ وما العنوان 192.168.1.1؟", options: [{ id: "a", text: "ping، والعنوان هو الموقع" }, { id: "b", text: "nslookup، والعنوان هو خادم DNS" }, { id: "c", text: "arp -a، والعنوان هو الحاسوب نفسه" }, { id: "d", text: "tracert، والعنوان هو البوابة الافتراضية", correct: true }],
                feedback: { explanation: "كل سطر راوتر في الطريق، والسطر 1 هو أقرب راوتر: البوابة. السطر 4 أجاب، إذن العلامة * في السطر 3 لا تعني أن الطريق مقطوع." } },
              reviewPageId: "791381s-m11-l01-p03",
            },
            {
              id: "m41-l04-p03-d4", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "VLAN Name     Status  Ports",
                "1    default  active  Fa0/4, Fa0/5",
                "10   MNG      active  Fa0/1, Fa0/2",
                "20   GAZ      active",
              ].join("\n"),
            },
            {
              id: "m41-l04-p03-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "كم VLAN أنشأ المدير؟", options: [{ id: "a", text: "واحدة" }, { id: "b", text: "ثلاث" }, { id: "c", text: "اثنتان", correct: true }, { id: "d", text: "أربع" }],
                feedback: { explanation: "VLAN 1 موجودة من البداية. المدير أنشأ 10 و 20." } },
              reviewPageId: "791381s-m16-l01-p02",
            },
            {
              id: "m41-l04-p03-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "في نفس المخرج: لماذا لا يوجد منفذ أمام VLAN 20؟", options: [{ id: "a", text: "لأنها مغلقة" }, { id: "b", text: "لأن اسمها قصير" }, { id: "c", text: "لأنها شبكة Native" }, { id: "d", text: "لأننا لم نربط بها أي منفذ بعد", correct: true }],
                feedback: { explanation: "الأمر vlan 20 ينشئ الشبكة فقط. الربط بـ switchport access vlan 20." } },
              reviewPageId: "791381s-m16-l01-p05",
            },
            {
              id: "m41-l04-p03-d5", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "Interface IP-Address  Status Protocol",
                "Gig0/0    192.168.1.1 up     up",
                "Gig0/1    10.0.0.1    up     down",
              ].join("\n"),
            },
            {
              id: "m41-l04-p03-q6", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي أمر أعطى هذا المخرج؟", options: [{ id: "a", text: "show vlan brief" }, { id: "b", text: "show running-config" }, { id: "c", text: "show ip interface brief", correct: true }, { id: "d", text: "show ip route" }],
                feedback: { explanation: "يعرض الواجهات وعناوينها وحالتها باختصار. في الواجهة Gig0/1 الكلمة down تعني أن الاتصال مع الطرف الآخر لا يعمل." } },
              reviewPageId: "791381s-m25-l01-p03",
            },
            {
              id: "m41-l04-p03-d6", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "Port     Status    Native vlan",
                "Gig0/1   trunking  99",
              ].join("\n"),
            },
            {
              id: "m41-l04-p03-q7", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الأمر الذي يعطي هذا المخرج؟", answer: "show interfaces trunk", accept: ["show interface trunk","sh int trunk","sh interfaces trunk","show int trunk","sh interface trunk"],
                feedback: { explanation: "كلمة trunking ورقم Native يظهران في show interfaces trunk." } },
              reviewPageId: "791381s-m19-l01-p03",
            },
            {
              id: "m41-l04-p03-c1", origin: "teacher-enrichment", type: "code", language: "cli", dir: "ltr", code: [
                "R1(config)# enable secret class",
                "R1(config)# line vty 0 4",
                "R1(config-line)# password cisco",
                "R1(config-line)# login",
              ].join("\n"),
            },
            {
              id: "m41-l04-p03-q8", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "دخلنا بـ Telnet، ثم كتبنا enable. ما الكلمتان بالترتيب؟", options: [{ id: "a", text: "cisco ثم class", correct: true }, { id: "b", text: "class ثم cisco" }, { id: "c", text: "cisco في المرتين" }, { id: "d", text: "class في المرتين" }],
                feedback: { explanation: "Telnet يطلب كلمة خطوط VTY، والأمر enable يطلب كلمة enable secret." } },
              reviewPageId: "791381s-m24-l01-p04",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m41-l05", title: "رتّب الخطوات", order: 5,
      pages: [
        {
          id: "791381s-m41-l05-p01", title: "رتّب ما يحدث", order: 1, revision: true, source: src(36),
          blocks: [
            {
              id: "m41-l05-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "رتّب خطوات DHCP الأربع:", items: [{"id":"i1","text":"Offer"},{"id":"i2","text":"Discover"},{"id":"i3","text":"Acknowledge"},{"id":"i4","text":"Request"}], order: ["i2","i1","i4","i3"],
                feedback: { explanation: "نتذكّرها بكلمة DORA." } },
              reviewPageId: "791381s-m22-l01-p02",
            },
            {
              id: "m41-l05-p01-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "رتّب المصافحة الثلاثية في TCP:", items: [{"id":"i1","text":"SYN-ACK"},{"id":"i2","text":"SYN"},{"id":"i3","text":"ACK"}], order: ["i2","i1","i3"],
                feedback: { explanation: "الجهاز يطلب، والخادم يوافق، والجهاز يؤكّد." } },
              reviewPageId: "791381s-m14-l01-p02",
            },
            {
              id: "m41-l05-p01-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "رتّب أسماء البيانات عند الإرسال، من الأعلى إلى الأسفل:", items: [{"id":"i1","text":"Segment"},{"id":"i2","text":"Bits"},{"id":"i3","text":"Packet"},{"id":"i4","text":"Data"},{"id":"i5","text":"Frame"}], order: ["i4","i1","i3","i5","i2"],
                feedback: { explanation: "في كل طبقة تُضاف معلومات جديدة: منافذ، ثم عناوين IP، ثم عناوين MAC، ثم إشارات." } },
              reviewPageId: "791381s-m14-l01-p01",
            },
            {
              id: "m41-l05-p01-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "رتّب طبقات OSI من 7 إلى 1:", items: [{"id":"i1","text":"Presentation"},{"id":"i2","text":"Network"},{"id":"i3","text":"Application"},{"id":"i4","text":"Transport"},{"id":"i5","text":"Physical"},{"id":"i6","text":"Session"},{"id":"i7","text":"Data Link"}], order: ["i3","i1","i6","i4","i2","i7","i5"],
                feedback: { explanation: "الأقرب إلى المستخدم Application، والأقرب إلى الكابل Physical." } },
              reviewPageId: "791381s-m09-l01-p01",
            },
            {
              id: "m41-l05-p01-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "ordering", prompt: "الاتصال بالإنترنت لا يعمل. رتّب الفحص من الأقرب إلى الأبعد:", items: [{"id":"i1","text":"ping إلى البوابة"},{"id":"i2","text":"ipconfig: هل يوجد عنوان؟"},{"id":"i3","text":"nslookup لاسم موقع"},{"id":"i4","text":"ping 8.8.8.8"}], order: ["i2","i1","i4","i3"],
                feedback: { explanation: "نبدأ من جهازنا، ثم الراوتر، ثم الإنترنت، ثم DNS." } },
              reviewPageId: "791381s-m11-l01-p01",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m41-l06", title: "حسابات سريعة", order: 6,
      pages: [
        {
          id: "791381s-m41-l06-p01", title: "حوّل واحسب", order: 1, revision: true, source: src(4, 6),
          blocks: [
            {
              id: "m41-l06-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "استعمل ورقة وقلمًا، بلا آلة حاسبة. اكتب الجواب فقط، بلا شرح." }],
            },
            {
              id: "m41-l06-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "حوّل العدد الثنائي 11000000 إلى عشري.", answer: "192",
                feedback: { explanation: "128 + 64 = 192." } },
              reviewPageId: "791381s-m02-l01-p03",
            },
            {
              id: "m41-l06-p01-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "حوّل 168 إلى ثنائي (8 خانات).", answer: "10101000", accept: ["1010 1000"],
                feedback: { explanation: "128 + 32 + 8 = 168، فنكتب 1 في هذه الأماكن." } },
              reviewPageId: "791381s-m02-l01-p04",
            },
            {
              id: "m41-l06-p01-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "حوّل العدد FF من Hex إلى عشري.", answer: "255",
                feedback: { explanation: "15×16 + 15 = 255." } },
              reviewPageId: "791381s-m02-l01-p05",
            },
            {
              id: "m41-l06-p01-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "كم جهازًا يمكن أن يأخذ عنوانًا في شبكة \u2066/26\u2069؟", answer: "62",
                feedback: { explanation: "يبقى 6 بت للأجهزة: 64 عنوانًا، ناقص الشبكة والبث = 62." } },
              reviewPageId: "791381s-m33-l01-p02",
            },
            {
              id: "m41-l06-p01-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما القناع العشري لـ \u2066/25\u2069؟", answer: "255.255.255.128",
                feedback: { explanation: "24 بتًا ثم بت واحد في القسم الأخير: 128." } },
              reviewPageId: "791381s-m39-l08-p03",
            },
            {
              id: "m41-l06-p01-q6", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما عنوان الشبكة للجهاز 172.16.5.9 مع القناع 255.255.0.0؟", answer: "172.16.0.0",
                feedback: { explanation: "255 تُبقي القسم كما هو، و 0 يحوّله إلى 0." } },
              reviewPageId: "791381s-m04-l01-p05",
            },
            {
              id: "m41-l06-p01-q7", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما عنوان البث لشبكة 192.168.5.0/24؟", answer: "192.168.5.255",
                feedback: { explanation: "آخر عنوان في الشبكة: القسم الأخير 255." } },
              reviewPageId: "791381s-m04-l01-p05",
            },
            {
              id: "m41-l06-p01-q8", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الـ Wildcard للقناع 255.255.255.240؟", answer: "0.0.0.15",
                feedback: { explanation: "255 − 240 = 15 في القسم الأخير، وباقي الأقسام 0." } },
              reviewPageId: "791381s-m33-l01-p03",
            },
            {
              id: "m41-l06-p01-q9", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "اختصر العنوان 2001:0db8:0000:00a0:0000:0000:0000:0010 إلى أقصر شكل.", answer: "2001:db8:0:a0::10",
                feedback: { explanation: "نضع \u2066::\u2069 مكان أطول سلسلة أصفار. والقسم الصفري الوحيد يبقى 0." } },
              reviewPageId: "791381s-m21-l01-p02",
            },
          ],
        },
        {
          id: "791381s-m41-l06-p02", title: "حسابات من نوع البجروت", order: 2, revision: true, source: src(9, 18),
          blocks: [
            {
              id: "m41-l06-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "هذه أنواع تتكرّر في الامتحان. اكتب الخطوات على ورقة، ثم اكتب الجواب." }],
            },
            {
              id: "m41-l06-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "حوّل B7 من Hex إلى عشري.", answer: "183",
                feedback: { explanation: "11 × 16 + 7 = 183." } },
              reviewPageId: "791381s-m02-l01-p05",
            },
            {
              id: "m41-l06-p02-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "حوّل 94 إلى Hex.", answer: "5E",
                feedback: { explanation: "94 = 0101 1110. و 0101 = 5، و 1110 = E." } },
              reviewPageId: "791381s-m02-l01-p07",
            },
            {
              id: "m41-l06-p02-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "اكتب العنوان الكامل للمختصر 2001:db8::a:5.", answer: "2001:0db8:0000:0000:0000:0000:000a:0005",
                feedback: { explanation: "فيه 4 أقسام مكتوبة، فنضيف 4 أقسام أصفار مكان \u2066::\u2069، ثم نكمل كل قسم إلى 4 رموز." } },
              reviewPageId: "791381s-m21-l01-p02",
            },
            {
              id: "m41-l06-p02-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الجزء host في 192.168.7.200/24 بالثنائي؟", answer: "11001000",
                feedback: { explanation: "القناع \u2066/24\u2069، إذن الجزء host هو القسم الأخير فقط: 128 + 64 + 8 = 200." } },
              reviewPageId: "791381s-m04-l01-p03",
            },
            {
              id: "m41-l06-p02-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "صِل كل تحويل بطريقته:",
                left: [{"id":"l1","text":"من ثنائي إلى Hex"},{"id":"l2","text":"من Hex إلى ثنائي"},{"id":"l3","text":"من ثنائي إلى عشري"}],
                right: [{"id":"r1","text":"نكتب كل رمز كأربعة بتات"},{"id":"r2","text":"نقسّم إلى مجموعات من 4 بتات من اليمين"},{"id":"r3","text":"نجمع قيم الأماكن التي فيها 1"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r3"},
                feedback: { explanation: "كل رمز Hex يساوي 4 بتات بالضبط، في الاتجاهين." } },
              reviewPageId: "791381s-m02-l01-p08",
            },
            {
              id: "m41-l06-p02-q6", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "كلفة OSPF: الطريق أ فيه خط 100 Mb ثم خط 10 Mb. الطريق ب فيه خطّان 10 Mb. ما كلفة الطريق الذي يختاره الراوتر؟", answer: "11",
                feedback: { explanation: "كلفة الخط = 100 ÷ سرعته. أ: 1 + 10 = 11. ب: 10 + 10 = 20. الأصغر يفوز، وهو أ." } },
              reviewPageId: "791381s-m28-l01-p01",
            },
            {
              id: "m41-l06-p02-q7", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نريد 50 حاسوبًا في كل شبكة. ما أصغر شبكة تكفي؟ اكتب الرقم بعد / فقط.", answer: "26", accept: ["/26"],
                feedback: { explanation: "5 بتات تعطي 30 جهازًا، لا تكفي. 6 بتات تعطي 62، تكفي. 32 − 6 = 26." } },
              reviewPageId: "791381s-m33-l01-p02",
            },
            {
              id: "m41-l06-p02-q8", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "نقسم 192.168.1.0/24 إلى 4 شبكات متساوية. ما عنوان الشبكة الثالثة؟", answer: "192.168.1.128", accept: ["192.168.1.128/26"],
                feedback: { explanation: "القناع الجديد \u2066/26\u2069 والقفزة 64: 0 ثم 64 ثم 128 ثم 192." } },
              reviewPageId: "791381s-m33-l01-p02",
            },
            {
              id: "m41-l06-p02-q9", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "سرعة الإنترنت 80 Mb في الثانية. كم MB في الثانية؟", answer: "10",
                feedback: { explanation: "1 بايت = 8 بت، إذن 80 ÷ 8 = 10." } },
              reviewPageId: "791381s-m08-l01-p03",
            },
            {
              id: "m41-l06-p02-q10", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي عنوان يصلح لجهاز؟", options: [{ id: "a", text: "10.0.255.0/8", correct: true }, { id: "b", text: "10.0.0.255/24" }, { id: "c", text: "10.0.0.0/16" }, { id: "d", text: "10.0.0.0/8" }],
                feedback: { explanation: "مع \u2066/8\u2069 جزء الجهاز هو 0.255.0. ليس كله أصفارًا ولا كله 255، فالعنوان صالح." } },
              reviewPageId: "791381s-m04-l01-p05",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m41-l07", title: "تحدٍّ سريع", order: 7,
      pages: [
        {
          id: "791381s-m41-l07-p01", title: "تحدٍّ 1: أساسيات (6 دقائق)", order: 1, revision: true, source: src(1, 34),
          blocks: [
            {
              id: "m41-l07-p01-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "ستة أسئلة. ضع ساعة أمامك وحاول أن تنهيها في ست دقائق." }],
            },
            {
              id: "m41-l07-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "العنوان 172.20.1.1 عنوان خاص.", answer: true,
                feedback: { explanation: "العناوين من 172.16.0.0 حتى 172.31.255.255 خاصة." } },
              reviewPageId: "791381s-m03-l01-p05",
            },
            {
              id: "m41-l07-p01-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "السويتش يحتاج عنوان IP حتى ينقل الإطارات بين الأجهزة.", answer: false,
                feedback: { explanation: "ينقل حسب MAC. ونعطيه عنوان IP لإدارته عن بُعد فقط." } },
              reviewPageId: "791381s-m05-l01-p02",
            },
            {
              id: "m41-l07-p01-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي جهاز يفصل مجالات البث (Broadcast Domains)؟", options: [{ id: "a", text: "Hub" }, { id: "b", text: "سويتش عادي بلا VLAN" }, { id: "c", text: "Router", correct: true }, { id: "d", text: "الكابل" }],
                feedback: { explanation: "الراوتر لا يمرّر البث من شبكة إلى أخرى." } },
              reviewPageId: "791381s-m12-l01-p02",
            },
            {
              id: "m41-l07-p01-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "كم بتًا في عنوان MAC؟", answer: "48",
                feedback: { explanation: "6 بايت × 8 = 48 بتًا." } },
              reviewPageId: "791381s-m07-l01-p02",
            },
            {
              id: "m41-l07-p01-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي عنوان يصلح لحاسوب؟", options: [{ id: "a", text: "192.168.1.0/24" }, { id: "b", text: "192.168.1.255/24" }, { id: "c", text: "256.1.1.1/8" }, { id: "d", text: "192.168.1.100/24", correct: true }],
                feedback: { explanation: "192.168.1.0 هو عنوان الشبكة، و 192.168.1.255 هو عنوان البث، والعدد 256 أكبر من 255." } },
              reviewPageId: "791381s-m04-l01-p05",
            },
            {
              id: "m41-l07-p01-q6", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "في أي طبقة من OSI يعمل عنوان IP؟", options: [{ id: "a", text: "Network", correct: true }, { id: "b", text: "Transport" }, { id: "c", text: "Data Link" }, { id: "d", text: "Session" }],
                feedback: { explanation: "عنوان IP في الطبقة 3، وعنوان MAC في الطبقة 2." } },
              reviewPageId: "791381s-m09-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m41-l07-p02", title: "تحدٍّ 2: السويتش والخدمات (6 دقائق)", order: 2, revision: true, source: src(41, 75),
          blocks: [
            {
              id: "m41-l07-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ماذا يحدث لإطار من VLAN 10 يمرّ على Trunk (وليست Native)؟", options: [{ id: "a", text: "يُحذف" }, { id: "b", text: "يتحوّل إلى VLAN 1" }, { id: "c", text: "يُضاف إليه Tag فيه الرقم 10", correct: true }, { id: "d", text: "يُشفّر" }],
                feedback: { explanation: "Tag يخبر السويتش الآخر إلى أي VLAN يعود الإطار." } },
              reviewPageId: "791381s-m17-l01-p01",
            },
            {
              id: "m41-l07-p02-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "سويتش VTP في وضع Transparent يطبّق قائمة VLAN التي تصله.", answer: false,
                feedback: { explanation: "يمرّر الرسائل فقط، وقائمته عنده وحده." } },
              reviewPageId: "791381s-m18-l01-p04",
            },
            {
              id: "m41-l07-p02-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما أول رسالة يرسلها جهاز يطلب عنوانًا من DHCP؟", options: [{ id: "a", text: "Offer" }, { id: "b", text: "Request" }, { id: "c", text: "Acknowledge" }, { id: "d", text: "Discover", correct: true }],
                feedback: { explanation: "Discover رسالة بث: هل يوجد خادم DHCP؟" } },
              reviewPageId: "791381s-m22-l01-p02",
            },
            {
              id: "m41-l07-p02-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما الأمر الذي يعرض منافذ Trunk في السويتش؟", answer: "show interfaces trunk", accept: ["show interface trunk","sh int trunk","sh interfaces trunk","show int trunk","sh interface trunk"],
                feedback: { explanation: "show interfaces trunk يعرض المنافذ وشبكات VLAN المسموحة." } },
              reviewPageId: "791381s-m19-l01-p03",
            },
            {
              id: "m41-l07-p02-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي نوع حماية لاسلكية يستعمل تشفير AES؟", options: [{ id: "a", text: "WEP" }, { id: "b", text: "WPA الأصلي (TKIP)" }, { id: "c", text: "شبكة مفتوحة" }, { id: "d", text: "WPA2", correct: true }],
                feedback: { explanation: "WPA2 يستعمل AES. أما WEP فقديم وضعيف، والشبكة المفتوحة بلا تشفير." } },
              reviewPageId: "791381s-m39-l07-p11",
            },
            {
              id: "m41-l07-p02-q6", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "port-security يعمل على منفذ في وضع access.", answer: true,
                feedback: { explanation: "نكتب switchport mode access أولًا، ثم أوامر port-security." } },
              reviewPageId: "791381s-m35-l01-p05",
            },
          ],
        },
        {
          id: "791381s-m41-l07-p03", title: "تحدٍّ 3: التوجيه والأمان (6 دقائق)", order: 3, revision: true, source: src(78, 93),
          blocks: [
            {
              id: "m41-l07-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "الراوتر يعرف نفس الشبكة من OSPF ومن مسار ثابت عادي. أيهما يختار؟", options: [{ id: "a", text: "OSPF" }, { id: "b", text: "يستعمل الاثنين" }, { id: "c", text: "المسار الثابت", correct: true }, { id: "d", text: "لا شيء" }],
                feedback: { explanation: "المسافة الإدارية الأصغر تفوز: 1 للثابت، و 110 لـ OSPF." } },
              reviewPageId: "791381s-m27-l01-p06",
            },
            {
              id: "m41-l07-p03-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "اكتب الأمر الذي يعرض جدول التوجيه.", answer: "show ip route", accept: ["sh ip route","sh ip ro","show ip ro"],
                feedback: { explanation: "show ip route في وضع \u2066Router#\u2069." } },
              reviewPageId: "791381s-m29-l01-p05",
            },
            {
              id: "m41-l07-p03-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "Standard ACL تستطيع منع الويب والسماح بـ ping.", answer: false,
                feedback: { explanation: "Standard تفحص عنوان المصدر فقط. لاختيار الخدمة نحتاج Extended." } },
              reviewPageId: "791381s-m30-l01-p02",
            },
            {
              id: "m41-l07-p03-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي أمر يعني «الجهاز 192.168.1.5 وحده» في ACL؟", options: [{ id: "a", text: "any 192.168.1.5" }, { id: "b", text: "192.168.1.5 255.255.255.255" }, { id: "c", text: "host 192.168.1.5", correct: true }, { id: "d", text: "only 192.168.1.5" }],
                feedback: { explanation: "host يساوي Wildcard بقيمة 0.0.0.0." } },
              reviewPageId: "791381s-m30-l01-p04",
            },
            {
              id: "m41-l07-p03-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "مئة حاسوب تخرج بعنوان عام واحد. كيف يعرف الراوتر لمن يعيد الجواب؟", options: [{ id: "a", text: "حسب عنوان MAC" }, { id: "b", text: "يرسله إلى الجميع" }, { id: "c", text: "حسب اسم الحاسوب" }, { id: "d", text: "حسب رقم المنفذ في جدول الترجمة", correct: true }],
                feedback: { explanation: "PAT يعطي كل اتصال رقم منفذ مختلفًا." } },
              reviewPageId: "791381s-m36-l01-p01",
            },
            {
              id: "m41-l07-p03-q6", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "لإعداد SSH نحتاج اسم مجال (Domain) للجهاز.", answer: true,
                feedback: { explanation: "اسم الجهاز واسم المجال يلزمان لإنشاء مفتاح التشفير بالأمر العادي." } },
              reviewPageId: "791381s-m35-l01-p06",
            },
          ],
        },
      ],
    },
    {
      id: "791381s-m41-l08", title: "أسئلة من نوع البجروت", order: 8,
      pages: [
        {
          id: "791381s-m41-l08-p01", title: "أساسيات وأجهزة", order: 1, revision: true, source: src(1, 34),
          blocks: [
            {
              id: "m41-l08-p01-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما الأفضلية الأساسية لشبكة خادم–زبون؟", options: [{ id: "a", text: "كل حاسوب خادم أيضًا" }, { id: "b", text: "إدارة مركزية للتحديثات والحماية", correct: true }, { id: "c", text: "لا تحتاج عناوين IP" }, { id: "d", text: "تعمل بلا كوابل فقط" }],
                feedback: { explanation: "الخادم مكان واحد ندير منه الحماية والتحديثات لكل الزبائن." } },
              reviewPageId: "791381s-m01-l01-p03",
            },
            {
              id: "m41-l08-p01-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما معنى Peer في شبكة Peer-to-Peer؟", options: [{ id: "a", text: "كل حاسوب خادم وزبون معًا", correct: true }, { id: "b", text: "حاسوب احتياطي للخادم" }, { id: "c", text: "خادم مركزي يدير الجميع" }, { id: "d", text: "حاسوب بلا عنوان IP" }],
                feedback: { explanation: "لا يوجد خادم مركزي: كل حاسوب يعطي ويطلب." } },
              reviewPageId: "791381s-m01-l01-p03",
            },
            {
              id: "m41-l08-p01-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "كابل مستقيم (Straight) أم متقاطع (Cross)؟",
                left: [{"id":"l1","text":"حاسوب وسويتش"},{"id":"l2","text":"حاسوب وحاسوب"},{"id":"l3","text":"حاسوب وراوتر"}],
                right: [{"id":"r1","text":"Cross، لأنهما من نفس النوع"},{"id":"r2","text":"Straight، لأنهما من مجموعتين مختلفتين"},{"id":"r3","text":"Cross، مع أن اسميهما مختلفان"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r3"},
                feedback: { explanation: "الحاسوب والراوتر في مجموعة واحدة، والسويتش و Hub في مجموعة ثانية. بين مجموعتين: مستقيم. داخل المجموعة: متقاطع." } },
              reviewPageId: "791381s-m31-l01-p05",
            },
            {
              id: "m41-l08-p01-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "وصل إلى السويتش إطار، وعنوان MAC الهدف غير موجود في جدوله. ماذا يفعل؟", options: [{ id: "a", text: "يحذف الإطار" }, { id: "b", text: "يرسله إلى الراوتر فقط" }, { id: "c", text: "يرسله إلى كل المنافذ ما عدا المنفذ الذي وصل منه", correct: true }, { id: "d", text: "يعيده إلى المرسِل" }],
                feedback: { explanation: "هذا اسمه Flooding. وعندما يجيب الهدف يتعلّم السويتش مكانه من MAC المصدر." } },
              reviewPageId: "791381s-m05-l01-p02",
            },
            {
              id: "m41-l08-p01-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "حاسوب 192.168.1.5/24 يرسل إلى 8.8.8.8. ما MAC الهدف في الإطار الذي يخرج من الحاسوب؟", options: [{ id: "a", text: "MAC الخادم 8.8.8.8" }, { id: "b", text: "FF:FF:FF:FF:FF:FF" }, { id: "c", text: "MAC البوابة (الراوتر)", correct: true }, { id: "d", text: "MAC الحاسوب نفسه" }],
                feedback: { explanation: "الهدف في شبكة أخرى. عنوان IP الهدف يبقى 8.8.8.8، لكن الإطار يذهب أولًا إلى الراوتر." } },
              reviewPageId: "791381s-m14-l01-p01",
            },
            {
              id: "m41-l08-p01-q6", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما رقم الشركة المنتجة في العنوان 3C:52:82:1A:0F:7B؟", answer: "3C:52:82", accept: ["3C-52-82","3C5282"],
                feedback: { explanation: "أول ثلاثة أزواج للشركة، وآخر ثلاثة للكرت." } },
              reviewPageId: "791381s-m07-l01-p02",
            },
            {
              id: "m41-l08-p01-q7", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي طبقة تحوّل البتات إلى إشارات؟", options: [{ id: "a", text: "Physical", correct: true }, { id: "b", text: "Data Link" }, { id: "c", text: "Network" }, { id: "d", text: "Transport" }],
                feedback: { explanation: "الطبقة 1 ترسل 0 و 1 على شكل كهرباء أو ضوء أو موجات." } },
              reviewPageId: "791381s-m09-l01-p01",
            },
            {
              id: "m41-l08-p01-q8", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "ماذا يحدث عند العطل؟",
                left: [{"id":"l1","text":"انقطع كابل حاسوب في Star"},{"id":"l2","text":"تعطّل السويتش في Star"},{"id":"l3","text":"انقطع الخط المشترك في Bus"},{"id":"l4","text":"انقطع خط واحد في Mesh"}],
                right: [{"id":"r1","text":"يتوقّف كل من يتصل به"},{"id":"r2","text":"يتوقّف هذا الحاسوب فقط"},{"id":"r3","text":"تستعمل البيانات طريقًا آخر"},{"id":"r4","text":"تتعطّل الشبكة كلها"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r4","l4":"r3"},
                feedback: { explanation: "كثرة الطرق في Mesh تحمي من العطل، لكنها تحتاج كوابل أكثر." } },
              reviewPageId: "791381s-m06-l01-p03",
            },
          ],
        },
        {
          id: "791381s-m41-l08-p02", title: "اقرأ الرسم والإعدادات", order: 2, revision: true, source: src(43, 62),
          blocks: [
            {
              id: "m41-l08-p02-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "كل سؤال هنا يعتمد على رسم أو إعداد. انظر إليه جيدًا قبل الخيارات." }],
            },
            {
              id: "m41-l08-p02-d1", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "PC1  192.168.1.10/24",
                " |",
                "g0/0 192.168.1.1",
                "[R1]",
                "g0/1 192.168.2.1",
                " |",
                "PC2  192.168.2.10/24",
              ].join("\n"),
            },
            {
              id: "m41-l08-p02-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "shortInput", prompt: "ما البوابة التي نكتبها على PC2؟", answer: "192.168.2.1",
                feedback: { explanation: "البوابة هي عنوان واجهة الراوتر التي في نفس شبكة الحاسوب." } },
              reviewPageId: "791381s-m04-l01-p07",
            },
            {
              id: "m41-l08-p02-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "في نفس الرسم كتبنا على PC1 البوابة 192.168.2.1. ماذا ينجح؟", options: [{ id: "a", text: "كل شيء" }, { id: "b", text: "الاتصال داخل شبكته فقط", correct: true }, { id: "c", text: "الاتصال مع PC2 فقط" }, { id: "d", text: "الإنترنت فقط" }],
                feedback: { explanation: "البوابة ليست في شبكته، فلا يستطيع الخروج منها." } },
              reviewPageId: "791381s-m04-l01-p07",
            },
            {
              id: "m41-l08-p02-d2", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "SW1 Priority 32768  MAC 00:0A",
                "SW2 Priority 4096   MAC 00:0C",
                "SW3 Priority 32768  MAC 00:0B",
              ].join("\n"),
            },
            {
              id: "m41-l08-p02-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ثلاثة سويتشات موصولة في حلقة. أيها يصبح Root Bridge في STP؟", options: [{ id: "a", text: "SW1" }, { id: "b", text: "SW3" }, { id: "c", text: "لا أحد" }, { id: "d", text: "SW2", correct: true }],
                feedback: { explanation: "الأولوية الأصغر تفوز أولًا: 4096. لو تساوت الأولويات يفوز أصغر MAC." } },
              reviewPageId: "791381s-m34-l01-p05",
            },
            {
              id: "m41-l08-p02-d3", origin: "teacher-enrichment", type: "code", language: "text", dir: "ltr", code: [
                "Network Mode   : Mixed",
                "Network Name   : School-Net",
                "SSID Broadcast : Enabled",
              ].join("\n"),
            },
            {
              id: "m41-l08-p02-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "هذه إعدادات راوتر لاسلكي. ما الصحيح؟", options: [{ id: "a", text: "اسم الشبكة مخفي" }, { id: "b", text: "اسم الشبكة School-Net، وهو ظاهر للجميع", correct: true }, { id: "c", text: "اسم الشبكة Mixed" }, { id: "d", text: "الشبكة بلا كلمة مرور بالتأكيد" }],
                feedback: { explanation: "Enabled تعني أن الاسم يُبثّ للجميع. و Mixed تعني قبول أجهزة من أجيال مختلفة." } },
              reviewPageId: "791381s-m20-l01-p04",
            },
          ],
        },
        {
          id: "791381s-m41-l08-p03", title: "علّل: اكتب السبب", order: 3, revision: true, source: src(28, 93),
          blocks: [
            {
              id: "m41-l08-p03-t1", origin: "teacher-enrichment", type: "text", spans: [{ text: "سؤال «علّل» يحتاج سببًا، وليس تعريفًا. اكتب جملتين على ورقة، ثم أظهر الجواب النموذجي وقارن." }],
            },
            {
              id: "m41-l08-p03-fc1", origin: "teacher-enrichment", type: "guided", guidedType: "flashcards", version: 1, title: "علّل", steps: [{ id: "s1", text: [{ text: "اقرأ السؤال، وقل الجواب، ثم أظهره." }] }], fallback: { alt: "بطاقات تذكّر: سؤال، ثم جوابه", text: "لم تفتح البطاقات. حدّث الصفحة، أو راجع الدرس في الأوراق." },
              capabilities: { reset: true, interactive: true },
              config: { cards: [
                { front: "لماذا نضع Standard ACL قرب الهدف؟", back: "لأنها تفحص عنوان المصدر فقط. إذا وُضعت قرب المصدر تمنع الجهاز من كل الشبكات، وليس من الهدف المطلوب وحده." },
                { front: "لماذا نضع Extended ACL قرب المصدر؟", back: "لأنها دقيقة: تحدّد المصدر والهدف والخدمة. وبهذا نوقف البيانات الممنوعة قبل أن تشغل الشبكة." },
                { front: "لماذا نفضّل SSH على Telnet؟", back: "لأن Telnet يرسل كلمة المرور بلا تشفير، ومن يراقب الشبكة يقرؤها. أما SSH فيشفّر كل شيء." },
                { front: "لماذا نستثني عنوان الراوتر من DHCP؟", back: "لأن عنوانه ثابت. إذا أعطاه DHCP لحاسوب أيضًا يصبح في الشبكة عنوان مكرّر." },
                { front: "لماذا لا يصل حاسوب في VLAN 10 إلى حاسوب في VLAN 20 على نفس السويتش؟", back: "لأن كل VLAN شبكة منفصلة. الانتقال بين الشبكات يحتاج توجيهًا، أي راوتر أو سويتش طبقة 3." },
                { front: "لماذا تحتاج الشبكة البيتية إلى NAT؟", back: "لأن العناوين الخاصة لا تُستعمل في الإنترنت. NAT يبدّلها بعنوان عام واحد عند الخروج." },
                { front: "لماذا نضع خادم الويب في DMZ؟", back: "لأن الناس من الإنترنت يصلون إليه. إذا اختُرق يبقى منفصلًا عن الشبكة الداخلية." },
                { front: "لماذا يستعمل بث الفيديو المباشر UDP؟", back: "لأن السرعة أهم من إعادة كل حزمة ضاعت. الإعادة في TCP تسبّب تأخيرًا." },
                { front: "ماذا يحدث إذا لم نحفظ الإعدادات، ولماذا؟", back: "تضيع عند إعادة التشغيل، لأن running-config في RAM، والمحفوظ فقط في startup-config في NVRAM." },
              ] },
            },
            {
              id: "m41-l08-p03-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "أي جواب هو الأفضل لسؤال: «علّل: لماذا نفضّل VLAN على شبكة واحدة كبيرة؟»", options: [{ id: "a", text: "لأن البث يبقى داخل كل VLAN، فيقلّ الازدحام، ولا يرى قسم بيانات قسم آخر", correct: true }, { id: "b", text: "لأن VLAN شبكة افتراضية" }, { id: "c", text: "لأنها أفضل" }, { id: "d", text: "لأن السويتش يدعمها" }],
                feedback: { explanation: "الجواب الجيد يذكر السبب والنتيجة. التعريف وحده لا يكفي." } },
              reviewPageId: "791381s-m16-l01-p01",
            },
          ],
        },
        {
          id: "791381s-m41-l08-p04", title: "أسئلة قصيرة: عناوين وأوامر وأمان", order: 4, revision: true, source: src(11, 62),
          blocks: [
            {
              id: "m41-l08-p04-q1", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "trueFalse", prompt: "العنوان 172.18.5.255 مع القناع \u2066/16\u2069 صالح لجهاز.", answer: true,
                feedback: { explanation: "جزء الجهاز هو 5.255، وليس كله 255. عنوان البث هو 172.18.255.255." } },
              reviewPageId: "791381s-m04-l01-p05",
            },
            {
              id: "m41-l08-p04-q2", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "matching", prompt: "صِل كل وصف بطريقة العمل:",
                left: [{"id":"l1","text":"نكتب enable ثم Enter"},{"id":"l2","text":"نضغط بالفأرة على زر الحفظ"},{"id":"l3","text":"نرسل الأوامر عن بُعد باتصال مشفّر"}],
                right: [{"id":"r1","text":"GUI، نوافذ وأزرار"},{"id":"r2","text":"CLI، أوامر مكتوبة"},{"id":"r3","text":"SSH"}],
                pairs: {"l1":"r2","l2":"r1","l3":"r3"},
                feedback: { explanation: "CLI و GUI يغيّران إعدادات الجهاز نفسها، لكن الطريقة مختلفة." } },
              reviewPageId: "791381s-m15-l01-p01",
            },
            {
              id: "m41-l08-p04-q3", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "برنامج ضارّ يدخل الحاسوب وينتشر بنسخ نفسه. ما اسمه؟", options: [{ id: "a", text: "Spam" }, { id: "b", text: "فيروس", correct: true }, { id: "c", text: "Phishing" }, { id: "d", text: "جدار حماية" }],
                feedback: { explanation: "Spam رسائل دعاية لم نطلبها، و Phishing رسالة تخدعك لتعطي معلوماتك." } },
              reviewPageId: "791381s-m13-l01-p01",
            },
            {
              id: "m41-l08-p04-q4", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ما اسم معيار Wi-Fi؟", options: [{ id: "a", text: "802.1Q" }, { id: "b", text: "802.3" }, { id: "c", text: "802.11", correct: true }, { id: "d", text: "192.168" }],
                feedback: { explanation: "802.1Q هو معيار الـ Tag على Trunk، و 802.3 هو Ethernet السلكي." } },
              reviewPageId: "791381s-m20-l01-p02",
            },
            {
              id: "m41-l08-p04-q5", origin: "teacher-enrichment", type: "practice", reveal: true,
              question: { kind: "multipleChoice", prompt: "ماذا يفعل جدار الحماية (Firewall)؟", options: [{ id: "a", text: "يوزّع عناوين IP" }, { id: "b", text: "يشفّر كل البيانات" }, { id: "c", text: "يحوّل اسم الموقع إلى عنوان" }, { id: "d", text: "يسمح بالبيانات أو يمنعها حسب قواعد", correct: true }],
                feedback: { explanation: "العناوين من DHCP، والأسماء من DNS، والتشفير من SSH أو VPN أو HTTPS." } },
              reviewPageId: "791381s-m13-l01-p02",
            },
          ],
        },
      ],
    },
  ],
};

export default content;
