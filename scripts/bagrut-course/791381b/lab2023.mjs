// BGB3 — «جرّب في المختبر» for the summer 2023 exam (docs/enterprise-bagrut-exam-books.md §12): السؤال 25 (ACL 20), السؤال 26
// (OSPF in area 0), السؤالان 29–30 (the students' sub-interface and their DHCP pool) and السؤال 32 (the VLAN database of SW1 and the
// backup Trunk of SW2). Questions 25 and 26 print no drawing: their networks are small ones built around the exam's own addresses, and
// the intro says so. The school network of 29–32 is rebuilt at the exam's addresses with the lab's port names (g0/1 where the exam
// prints Gig 0/0/1; the lab's switch has only g0/1–g0/2, so SW2's Gig 0/3 is g0/1 here); the intro says so.
import { BUILD, dev, cable, net, routerCli, switchCli, ip, ENTER, iface, linkGoal, reachGoal, labReach, labRoute, check } from "../netbuild.mjs";

// ── 25 — ACL 20: no traffic from 192.168.1.0/24 ────────────────────────────────────────────────────────────────────────────────
// The exam asks only for R1's line `access-list 20 deny 192.168.1.0 0.0.0.255`. To SEE it work, R1 joins four networks: PC1 and PC4
// (on SW1) in 192.168.1.0/24 (the stopped network: two hosts, .10 and .201, so a list that stops only one host or a narrow wildcard
// such as 0.0.0.31 / 0.0.0.63 is caught; .201 is odd, so the non-contiguous 0.0.0.254 that matches even hosts only is caught too,
// review RF5), PC2 in 192.168.2.0/24
// and PC5 in 192.168.4.0/24 (two other networks, so a «permit» of one network only instead of «permit any» is caught), and PC3 in
// 192.168.3.0/24 (the protected one). The intro gives «permit any» and the access-group on g0/2 out (near the destination, as a
// standard list should be): the list keeps 192.168.1.0/24 out of PC3's network, and PC1 still reaches PC2.
const aclNet = () => net([dev("r1", "router", 0.5, 0.15), dev("sw1", "switch", 0.18, 0.5), dev("pc1", "pc", 0.06, 0.88), dev("pc2", "pc", 0.5, 0.88),
  dev("pc3", "pc", 0.72, 0.88), dev("pc4", "pc", 0.3, 0.88), dev("pc5", "pc", 0.9, 0.5)],
  [cable(1, "r1", "g0/0", "sw1", "f0/1"), cable(2, "sw1", "f0/2", "pc1", "eth0"), cable(3, "sw1", "f0/3", "pc4", "eth0"),
    cable(4, "r1", "g0/1", "pc2", "eth0"), cable(5, "r1", "g0/2", "pc3", "eth0"), cable(6, "r1", "g0/3", "pc5", "eth0")]);
const ACL20_DENY = "access-list 20 deny 192.168.1.0 0.0.0.255";
const ACL20_PERMIT = "access-list 20 permit any";
const aclBase = (aclLines, applyOn = "g0/2", dir = "out") => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.1.1", "255.255.255.0"), ...iface("g0/1", "192.168.2.1", "255.255.255.0"),
    ...iface("g0/2", "192.168.3.1", "255.255.255.0"), ...iface("g0/3", "192.168.4.1", "255.255.255.0"),
    ...aclLines, "interface " + applyOn, "ip access-group 20 " + dir, "exit", "end"]),
  ip("pc1", "192.168.1.10", "192.168.1.1"), ip("pc2", "192.168.2.10", "192.168.2.1"), ip("pc3", "192.168.3.10", "192.168.3.1"),
  ip("pc4", "192.168.1.201", "192.168.1.1"), ip("pc5", "192.168.4.10", "192.168.4.1"),
];
export const ACL20 = BUILD({
  lab: true, kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: قائمة الوصول 20 تمنع الشبكة `192.168.1.0/24`",
  description: "ابنِ شبكة صغيرة حول R1، واكتب فيه الأمر الذي أكملته في السؤال، ثم اضغط «تحقّق من شبكتي»: الشبكة `192.168.1.0/24` يجب أن تُمنع من الوصول إلى شبكة PC3، والشبكات الأخرى تصل إليها.",
  intro: "السؤال بلا رسم، فهذه شبكة صغيرة تمثّله: راوتر واحد ومفتاح وخمسة حواسيب. أضف R1 أوّلًا، ثم SW1، ثم PC1 ثم PC2 ثم PC3 ثم PC4 ثم PC5. "
    + "صِل `R1 g0/0` بالمنفذ `f0/1` في SW1، وPC1 بالمنفذ `f0/2` في SW1، وPC4 بالمنفذ `f0/3` في SW1، و`R1 g0/1` بـ PC2، و`R1 g0/2` بـ PC3، و`R1 g0/3` بـ PC5. "
    + "العناوين (القناع `255.255.255.0` في كل مكان): `R1 g0/0 = 192.168.1.1`، `R1 g0/1 = 192.168.2.1`، `R1 g0/2 = 192.168.3.1`، `R1 g0/3 = 192.168.4.1`، ولا تنسَ `no shutdown` في كل منفذ؛ "
    + "`PC1 = 192.168.1.10` و`PC4 = 192.168.1.201` وبوّابتهما `192.168.1.1` (هما في الشبكة الممنوعة `192.168.1.0/24`)، `PC2 = 192.168.2.10` وبوّابته `192.168.2.1`، `PC5 = 192.168.4.10` وبوّابته `192.168.4.1`، `PC3 = 192.168.3.10` وبوّابته `192.168.3.1` (هو الشبكة التي نحميها). "
    + "في R1 اكتب الأمر الذي أكملته في السؤال (في المختبر يبدأ بـ `access-list 20` بدون `ip`)، ثم اكتب بعده `access-list 20 permit any`. "
    + "ثم طبّق القائمة على المنفذ نحو PC3 للخارج: `interface g0/2` ثم `ip access-group 20 out`. "
    + "القائمة المعياريّة توضع قريبًا من الهدف: على `g0/2` للخارج تمنع الشبكة `192.168.1.0/24` من الوصول إلى شبكة PC3، ويبقى PC1 يصل إلى الشبكات الأخرى (مثل PC2).",
  checks: [
    labReach("blocked", "PC1 من الشبكة `192.168.1.0/24` لا يصل إلى PC3 (`192.168.3.10`)", "pc1", "192.168.3.10", false),
    labReach("blocked2", "PC4 (`192.168.1.201`) من الشبكة نفسها لا يصل إلى PC3 أيضًا", "pc4", "192.168.3.10", false),
    labReach("others", "PC2 ما زال يصل إلى PC3 (`192.168.3.10`)", "pc2", "192.168.3.10"),
    labReach("others2", "PC5 من الشبكة `192.168.4.0/24` ما زال يصل إلى PC3", "pc5", "192.168.3.10"),
    labReach("pc1out", "PC1 ما زال يصل إلى PC2 (`192.168.2.10`)", "pc1", "192.168.2.10"),
  ],
  hints: [
    "القائمة رقم 20 قائمة معياريّة (Standard): تفحص عنوان المصدر فقط. المصدر هنا الشبكة `192.168.1.0` كلّها، لا حاسوب واحد منها.",
    "بعد عنوان الشبكة نكتب الـ wildcard، عكس القناع: `255.255.255.255` ناقص القناع، قسمًا قسمًا. القناع تجده في العناوين في نصّ التمرين.",
    "إذا وصل PC1 أو PC4 إلى PC3: السطر لا يطابق كل الشبكة (wildcard ضيّق، أو قناع بدل wildcard). إذا لم يصل PC2 أو PC5 إلى PC3: ينقص `access-list 20 permit any`. إذا لم يصل PC1 إلى PC2: القائمة على المنفذ الخطأ. جرّب `show access-lists`.",
  ],
  explanation: "السطر `access-list 20 deny 192.168.1.0 0.0.0.255` يقول: كل رزمة مصدرها من `192.168.1.0` حتى `192.168.1.255` تُمنع. الـ wildcard `0.0.0.255` يعني: الأقسام الثلاثة الأولى يجب أن تطابق، والأخير أيًّا كان. "
    + "في آخر كل قائمة منع خفيّ لكل شيء، لذلك نضيف `permit any` كي يمرّ الباقون. الامتحان يطلب منع حركة الشبكة `192.168.1.0/24`؛ والقائمة المعياريّة نضعها قريبًا من الهدف، فعلى المنفذ نحو PC3 للخارج تُمنع هذه الشبكة (PC1 وPC4) من الوصول إلى شبكة PC3، وتبقى تصل إلى غيرها، والشبكات الأخرى تصل إلى PC3. "
    + "انتبه: المختبر يقبل أيضًا wildcard أوسع مثل `192.168.0.0 0.0.1.255` لأنّه لا حاسوب في هذه الشبكة من `192.168.0.0/24`؛ جواب السؤال هو `192.168.1.0 0.0.0.255` بالضبط.",
  solution: { config: aclNet(), actions: aclBase([ACL20_DENY, ACL20_PERMIT]) },
});

// ── 26 — OSPF in area 0 on R1 ──────────────────────────────────────────────────────────────────────────────────────────────────
// The exam's R1 runs OSPF for 192.168.8.0/24 (answer د). To SEE it work, R2 sits on the link 10.9.9.0/24 with its own network
// 192.168.20.0/24. The intro prints no line in the options' format (review N1): R2's and R1's link lines name the ports by address
// (wildcard 0.0.0.0), and R2 starts OSPF with the same first command the student chose, so the choice decides (option ج's
// `router ospf` without a process ID is refused, and neither router runs OSPF). R1 also has 192.168.9.0/24 (PC3), which must stay out of
// OSPF: option أ's 0.0.3.255 covers 192.168.8.0 – 192.168.11.255, takes g0/2 in too, and PC2 reaches PC3 (proof).
const OSPF_R2_LINES = ["network 192.168.20.1 0.0.0.0 area 0", "network 10.9.9.2 0.0.0.0 area 0", "exit"];
const OSPF_R1_LINK = "network 10.9.9.1 0.0.0.0 area 0";
const ospfNet = () => net([dev("r1", "router", 0.3, 0.15), dev("r2", "router", 0.7, 0.15), dev("pc1", "pc", 0.3, 0.85), dev("pc2", "pc", 0.7, 0.85), dev("pc3", "pc", 0.08, 0.5)],
  [cable(1, "r1", "g0/1", "r2", "g0/1"), cable(2, "r1", "g0/0", "pc1", "eth0"), cable(3, "r2", "g0/0", "pc2", "eth0"), cable(4, "r1", "g0/2", "pc3", "eth0")]);
const ospfBase = (r1Networks, start = "router ospf 1") => [
  ...routerCli("r1", [...ENTER, ...iface("g0/0", "192.168.8.1", "255.255.255.0"), ...iface("g0/1", "10.9.9.1", "255.255.255.0"),
    ...iface("g0/2", "192.168.9.1", "255.255.255.0"), start, ...r1Networks, OSPF_R1_LINK, "exit", "end"]),
  ...routerCli("r2", [...ENTER, ...iface("g0/0", "192.168.20.1", "255.255.255.0"), ...iface("g0/1", "10.9.9.2", "255.255.255.0"), start, ...OSPF_R2_LINES, "end"]),
  ip("pc1", "192.168.8.10", "192.168.8.1"), ip("pc2", "192.168.20.10", "192.168.20.1"), ip("pc3", "192.168.9.10", "192.168.9.1"),
];
export const OSPF8 = BUILD({
  lab: true, kinds: ["router", "pc"],
  title: "جرّب في المختبر: تعريف OSPF في المنطقة 0",
  description: "ابنِ راوترين، واكتب في R1 أمرَي الإجابة التي اخترتها، ثم اضغط «تحقّق من شبكتي».",
  intro: "السؤال بلا رسم، فهذه شبكة صغيرة تمثّله: أضف R1 أوّلًا ثم R2، ثم PC1 ثم PC2 ثم PC3. صِل `R1 g0/0` بـ PC1، و`R2 g0/0` بـ PC2، و`R1 g0/1` بـ `R2 g0/1` (الرابط بين الراوترين هو الشبكة `10.9.9.0/24`)، و`R1 g0/2` بـ PC3. "
    + "العناوين (القناع `255.255.255.0` في كل مكان): `R1 g0/0 = 192.168.8.1`، `R1 g0/1 = 10.9.9.1`، `R1 g0/2 = 192.168.9.1`، `R2 g0/1 = 10.9.9.2`، `R2 g0/0 = 192.168.20.1`؛ "
    + "`PC1 = 192.168.8.10` وبوّابته `192.168.8.1`، `PC2 = 192.168.20.10` وبوّابته `192.168.20.1`، `PC3 = 192.168.9.10` وبوّابته `192.168.9.1`. لا تنسَ `no shutdown` في كل منفذ. "
    + "PC3 في شبكة أخرى في R1، `192.168.9.0/24`. "
    + "في R2 اكتب أوّلًا نفس الأمر الأوّل الذي في الإجابة التي اخترتها (أمر تشغيل OSPF)، ثم `network 192.168.20.1 0.0.0.0 area 0` ثم `network 10.9.9.2 0.0.0.0 area 0`. "
    + "في R1 اكتب أمرَي الإجابة التي اخترتها في السؤال، كما هما، وبعدهما سطرًا للرابط إلى R2: `network 10.9.9.1 0.0.0.0 area 0`.",
  checks: [
    linkGoal("link", "R1 وR2 موصولان (الشبكة `10.9.9.0/24`)", "r1", "r2"),
    labRoute("r2", "R2 تعلّم الشبكة `192.168.8.0/24` بـ OSPF (الحرف O)", "r2", "192.168.8.0/24", "O"),
    labRoute("r1", "R1 تعلّم الشبكة `192.168.20.0/24` بـ OSPF (الحرف O)", "r1", "192.168.20.0/24", "O"),
    labReach("ping", "PC1 يصل إلى PC2 (`192.168.20.10`)", "pc1", "192.168.20.10"),
    labReach("pc2pc9", "PC2 لا يصل إلى PC3 (`192.168.9.10`)", "pc2", "192.168.9.10", false),
  ],
  hints: [
    "إذا ردّ الراوتر برسالة خطأ على أمر، فهذا الأمر ناقص أو غير صحيح، والراوتر لم ينفّذه. بعد أمر تشغيل OSPF الصحيح يصبح المؤشّر `R1(config-router)#`.",
    "سطر network يضمّ إلى OSPF كل منفذ عنوانه داخل المجال الذي يحدّده العنوان والـ wildcard. الـ wildcard = `255.255.255.255` ناقص القناع، قسمًا قسمًا؛ wildcard أكبر يعني مجالًا أوسع.",
    "إذا لم يتعلّم R2 الشبكة `192.168.8.0/24`: سطر network في R1 لا يشمل المنفذ `g0/0`. إذا وصل PC2 إلى PC3: السطر يشمل المنفذ `g0/2` أيضًا. جرّب `show ip route` في R2.",
  ],
  explanation: "الأمر `router ospf 1` يشغّل عمليّة OSPF رقم 1 (بدون رقم العمليّة، كما في الخيار ج، الأمر ناقص). الأمر `network 192.168.8.0 0.0.0.255 area 0` يشغّل OSPF على منفذ R1 الذي في هذه الشبكة ويعلن عنها في المنطقة 0. "
    + "في المختبر، لو كتبنا القناع `255.255.255.0` بدل الـ wildcard (الخيار ب) لما طابق أيّ منفذ، ولما تعلّم R2 الشبكة (بعض إصدارات IOS تحوّل القناع إلى wildcard من تلقاء نفسها، لكنّ الصيغة التي يطلبها الامتحان هي الـ wildcard). "
    + "وانتبه: المختبر يقبل أيضًا wildcard أضيق ما دام يضمّ عنوان المنفذ `192.168.8.1` (مثل `0.0.0.127`، أو `192.168.8.1 0.0.0.0`)؛ جواب السؤال هو `192.168.8.0 0.0.0.255`. "
    + "والخيار أ (`0.0.3.255`) يشمل كل العناوين من `192.168.8.0` حتى `192.168.11.255`، أوسع من الشبكة المطلوبة: لذلك ضمّ أيضًا الشبكة `192.168.9.0/24` ووصل PC2 إلى PC3. الـ wildcard الدقيق لـ `/24` هو `0.0.0.255`، لذلك الجواب د. "
    + "انتبه: المختبر لا يفحص رقم المنطقة (يظهر الحرف O في كل حال)؛ في الامتحان المطلوب المنطقة 0.",
  solution: { config: ospfNet(), actions: ospfBase(["network 192.168.8.0 0.0.0.255 area 0"]) },
});

// ── 29 – 30 — the students' sub-interface and their DHCP pool in R1 ────────────────────────────────────────────────────────────
// The school's R1 (Gig 0/0/1 → g0/1 here) carries VLAN 20 (morim, printed in the exam) and VLAN 10 (talmidim, the answer of 29), and
// gives the students their addresses (the pool of 30). One switch SW1 stands in for S1, S2 and S3: PC1 is a student (VLAN 10, DHCP),
// PC2 a teacher (VLAN 20, a fixed address). The DNS server 10.10.0.195 is behind R2 in the drawing and is not built: the goal is that
// PC1 receives its address in the lease. No pre-check text, hint included, prints the pool's lines or the sub-interface's lines
// (the typed answers of 29 and 30), nor the VLAN names of 32: the student types them as completed on those pages. The intro does not
// say what SW1 g0/1 carries (that is the mode of 32 ب, review RF5); the hint that gives it waits for 32 too (`waitAlso`).
const MORIM_SUB = ["interface g0/1.20", "description subinterface for morim", "encapsulation dot1Q 20", "ip address 172.31.20.1 255.255.255.0", "exit"];
const sub10 = vlan => ["interface g0/1.10", "description subinterface for talmidim", "encapsulation dot1Q " + vlan, "ip address 172.31.10.1 255.255.255.0", "exit"];
const POOL = ["ip dhcp pool talmidim", "network 172.31.10.0 255.255.255.0", "default-router 172.31.10.1", "dns-server 10.10.0.195", "exit"];
const schoolNet = () => net([dev("r1", "router", 0.5, 0.1), dev("sw1", "switch", 0.5, 0.45), dev("pc1", "pc", 0.25, 0.88), dev("pc2", "pc", 0.75, 0.88)],
  [cable(1, "r1", "g0/1", "sw1", "g0/1"), cable(2, "sw1", "f0/1", "pc1", "eth0"), cable(3, "sw1", "f0/2", "pc2", "eth0")]);
const schoolActions = (r1Students, pool) => [
  ...switchCli("sw1", [...ENTER, "vlan 10", "exit", "vlan 20", "exit",
    "interface f0/1", "switchport mode access", "switchport access vlan 10", "exit",
    "interface f0/2", "switchport mode access", "switchport access vlan 20", "exit",
    "interface g0/1", "switchport mode trunk", "end"]),
  ...routerCli("r1", [...ENTER, "interface g0/1", "no shutdown", "exit", ...MORIM_SUB, ...r1Students, ...pool, "end"]),
  { type: "host.setMode", deviceId: "pc1", adapter: "eth0", mode: "dhcp" },
  ip("pc2", "172.31.20.10", "172.31.20.1"),
];
export const STUDENTS_DHCP = BUILD({
  // its hints give the mode of SW1 g0/1, the answer of 32 ب two pages on: the check waits for that page too (review RF5)
  waitAlso: ["p08"],
  kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: منفذ فرعي وDHCP لـ VLAN التلاميذ",
  description: "ابنِ شبكة المدرسة، واكتب في R1 المنفذ الفرعي للتلاميذ (السؤال 29) ومجمّع DHCP لهم (السؤال 30)، ثم اضغط «تحقّق من شبكتي».",
  intro: "ابنِ راوترًا ومفتاحًا وحاسوبين: أضف R1 أوّلًا، ثم SW1، ثم PC1 ثم PC2. هنا المفتاح SW1 وحده يمثّل المفاتيح الثلاثة S1 وS2 وS3 من الرسم. "
    + "صِل `R1 g0/1` بالمنفذ `g0/1` في SW1 (في الامتحان منفذ R1 هو Gig 0/0/1؛ في المختبر g0/1)، وPC1 (تلميذ) بـ `f0/1`، وPC2 (معلّم) بـ `f0/2`. "
    + "في SW1: أنشئ VLAN 10 وVLAN 20 (`vlan` ثم رقمها)؛ ضع `f0/1` في VLAN 10 و`f0/2` في VLAN 20 (`switchport mode access` ثم `switchport access vlan …`)؛ واكتب للمنفذ `g0/1` نحو الراوتر وضعه (`switchport mode` ثم الوضع؛ يظهر في التلميحات بعد «تحقّق من شبكتي»). "
    + "في R1: `interface g0/1` ثم `no shutdown` (بلا عنوان). ثم المنفذ الفرعي للمعلّمين كما طُبع في الامتحان: `interface g0/1.20` ثم `encapsulation dot1Q 20` ثم `ip address 172.31.20.1 255.255.255.0`. "
    + "المطلوب منك في R1: أوّلًا المنفذ الفرعي للتلاميذ بأسطره الثلاثة كما أكملتها في السؤال 29 (في المختبر المنفذ `g0/1` بدل `gigabitEthernet 0/0/1`)؛ "
    + "ثانيًا المجمّع `ip dhcp pool talmidim` بأسطره كما أكملتها في السؤال 30، والسطر `default-router` بعنوان بوّابة التلاميذ. "
    + "اكتب الأوامر كاملة بلا اختصارات، والقناع بالشكل العشري المنقّط (المختبر لا يقبل الاختصارات ولا القناع بالشكل `/24`). "
    + "الحاسوب PC1 يأخذ عنوانه بـ DHCP (اختر DHCP في إعداد IP). `PC2 = 172.31.20.10` وبوّابته `172.31.20.1`. خادم DNS الخاصّ بالمدرسة موجود في مجمّع الخوادم خلف R2، ولا نبنيه هنا: يكفي أن يصل عنوانه إلى PC1.",
  checks: [
    check("s10", "R1: المنفذ الفرعي للتلاميذ مربوط بالـ VLAN الصحيحة", "router.subinterfaceVlan", { deviceId: "r1", interface: "g0/1.10", value: 10 }),
    check("lease", "PC1 (تلميذ) أخذ عنوانه من DHCP", "host.dhcpLease", { deviceId: "pc1", adapter: "eth0", value: true }),
    check("gw", "بوّابة PC1 التي وصلته من DHCP صحيحة", "host.gateway", { deviceId: "pc1", adapter: "eth0", value: "172.31.10.1" }),
    check("dns", "خادم DNS الذي وصل إلى PC1 هو خادم المدرسة", "host.dns", { deviceId: "pc1", adapter: "eth0", value: "10.10.0.195" }),
    reachGoal("far", "PC1 في VLAN 10 يصل إلى PC2 في VLAN 20", "pc1", "pc2"),
  ],
  hints: [
    "المنفذ `g0/1` في SW1 نحو الراوتر يحمل الـ VLANين معًا: `interface g0/1` ثم `switchport mode trunk`.",
    "المنفذ الفرعي للتلاميذ يُكتب مثل المنفذ الفرعي للمعلّمين المطبوع في الامتحان: رقم آخر بعد النقطة، والـ VLAN التي له، وعنوان بوّابة التلاميذ من الرسم.",
    "المجمّع يحتاج ثلاثة أشياء: من أيّ شبكة يوزّع (عنوان الشبكة ثم القناع)، وأيّ بوّابة يعطي، وأيّ خادم DNS يعطي. العناوين كلّها في الرسم.",
    "إذا أخذ PC1 عنوانًا يبدأ بـ `169.254`، فطلبه لم يصل إلى المجمّع: افحص رقم الـ VLAN في المنفذ الفرعي، وأنّ الشبكة في المجمّع هي شبكة التلاميذ. جرّب `ipconfig /all` في PC1 و`show running-config` في R1.",
  ],
  explanation: "طلب DHCP من PC1 يخرج في VLAN 10، ويصل إلى R1 موسومًا بالرقم 10، فيستقبله المنفذ الفرعي المعرّف بـ `encapsulation dot1Q 10`. "
    + "عنوان هذا المنفذ `172.31.10.1` داخل شبكة المجمّع `172.31.10.0/24`، فيردّ R1 بعنوان من المجمّع، ومعه البوّابة (`default-router`) وخادم DNS (`dns-server`). "
    + "بالبوّابة يصل PC1 إلى المعلّمين في VLAN 20 عبر الراوتر.",
  solution: { config: schoolNet(), actions: schoolActions(sub10(10), POOL) },
});

// ── 32 — the VLAN database of SW1 and the backup Trunk of SW2 ──────────────────────────────────────────────────────────────────
// The school network with its three switches. SW1 carries only Trunks (to R1, SW2), so it forwards VLAN 10 and 20 only when they are
// in its own database (32 أ). The main link S1–S3 is not built, as if it were cut: the students on SW3 reach the router only over the
// backup link SW3–SW2, which carries VLAN 10 only as a Trunk (32 ب). The lab switch has no Gig 0/3: SW2's port to SW3 is g0/1 here.
const lanNet = () => net([dev("r1", "router", 0.5, 0.08), dev("sw1", "switch", 0.5, 0.35), dev("sw2", "switch", 0.78, 0.6), dev("sw3", "switch", 0.22, 0.6),
  dev("pc1", "pc", 0.22, 0.9), dev("pc2", "pc", 0.78, 0.9)],
  [cable(1, "r1", "g0/1", "sw1", "g0/1"), cable(2, "sw1", "g0/2", "sw2", "g0/2"), cable(3, "sw2", "g0/1", "sw3", "g0/2"),
    cable(4, "sw3", "f0/1", "pc1", "eth0"), cable(5, "sw2", "f0/1", "pc2", "eth0")]);
const SW1_VLANS = ["vlan 10", "name talmidim", "exit", "vlan 20", "name morim", "exit"];
const SW2_TRUNK = ["interface g0/1", "switchport mode trunk", "exit"];
const lanActions = (sw1Vlans, sw2Trunk) => [
  ...routerCli("r1", [...ENTER, "interface g0/1", "no shutdown", "exit", ...sub10(10), ...MORIM_SUB, "end"]),
  ...switchCli("sw1", [...ENTER, ...sw1Vlans, "interface g0/1", "switchport mode trunk", "exit", "interface g0/2", "switchport mode trunk", "end"]),
  ...switchCli("sw2", [...ENTER, "vlan 10", "exit", "vlan 20", "exit", "interface g0/2", "switchport mode trunk", "exit", ...sw2Trunk,
    "interface f0/1", "switchport mode access", "switchport access vlan 20", "end"]),
  ...switchCli("sw3", [...ENTER, "vlan 10", "exit", "interface g0/2", "switchport mode trunk", "exit",
    "interface f0/1", "switchport mode access", "switchport access vlan 10", "end"]),
  ip("pc1", "172.31.10.10", "172.31.10.1"), ip("pc2", "172.31.20.10", "172.31.20.1"),
];
export const VLAN_TRUNK = BUILD({
  kinds: ["router", "switch", "pc"],
  title: "جرّب في المختبر: VLAN في SW1 والمنفذ بين المفتاحين",
  description: "ابنِ شبكة المدرسة بمفاتيحها الثلاثة، واكتب في SW1 قاعدة الـ VLAN (البند أ) وفي SW2 المنفذ الاحتياطي نحو SW3 (البند ب)، ثم اضغط «تحقّق من شبكتي».",
  intro: "أضف R1 أوّلًا، ثم SW1 ثم SW2 ثم SW3، ثم PC1 ثم PC2. PC1 تلميذ على SW3، وPC2 معلّم على SW2. "
    + "الكوابل: `R1 g0/1` بـ `SW1 g0/1`؛ `SW1 g0/2` بـ `SW2 g0/2`؛ `SW2 g0/1` بـ `SW3 g0/2` (هذا هو الرابط الاحتياطي؛ في الامتحان منفذ SW2 هو Gig 0/3، ومفتاح المختبر ليس فيه إلا g0/1 وg0/2)؛ PC1 بـ `SW3 f0/1`؛ PC2 بـ `SW2 f0/1`. "
    + "لا نبني الرابط الرئيسيّ بين S1 وS3، كأنّه انقطع: هكذا يصل التلاميذ إلى الراوتر عبر الرابط الاحتياطي فقط. "
    + "في R1: `interface g0/1` ثم `no shutdown`؛ ثم المنفذ الفرعيّ للمعلّمين كما هو مطبوع في السؤال 29: `interface g0/1.20` و`encapsulation dot1Q 20` و`ip address 172.31.20.1 255.255.255.0`؛ ثم المنفذ الفرعيّ للتلاميذ كما أكملته في السؤال 29 (في المختبر المنفذ `g0/1` مكان Gig 0/0/1). "
    + "المنافذ `SW1 g0/1` و`SW1 g0/2` و`SW2 g0/2` و`SW3 g0/2`: اجعلها في الوضع الذي أكملته في البند «ب» (`switchport mode` ثم الوضع). "
    + "في SW1: المنفذان `g0/1` و`g0/2` في هذا الوضع. "
    + "في SW2: أنشئ الـ VLAN للتلاميذ وللمعلّمين (`vlan` ثم رقمها، الأرقام في الرسم)؛ المنفذ `g0/2` نحو SW1 في هذا الوضع؛ وضع `f0/1` في VLAN المعلّمين (`switchport mode access` ثم `switchport access vlan` ثم رقمها). "
    + "في SW3: `vlan 10`؛ المنفذ `g0/2` في هذا الوضع؛ وضع `f0/1` في VLAN 10. "
    + "`PC1 = 172.31.10.10` وبوّابته `172.31.10.1`، `PC2 = 172.31.20.10` وبوّابته `172.31.20.1` (القناع `255.255.255.0`). "
    + "المطلوب منك: في SW1 قاعدة الـ VLAN كما أكملتها في البند «أ»، وفي SW2 المنفذ `g0/1` نحو SW3 كما أكملته في البند «ب».",
  checks: [
    check("n10", "SW1: اسم الـ VLAN 10 صحيح", "switch.vlanName", { deviceId: "sw1", vlan: 10, value: "talmidim" }),
    check("n20", "SW1: الـ VLAN للمعلّمين موجودة واسمها صحيح", "switch.vlanName", { deviceId: "sw1", vlan: 20, value: "morim" }),
    check("trunk", "SW2: المنفذ `g0/1` نحو SW3 في الوضع الصحيح", "switch.portMode", { deviceId: "sw2", interface: "g0/1", value: "trunk" }),
    reachGoal("far", "PC1 (تلميذ على SW3) يصل إلى PC2 (معلّم على SW2) عبر الرابط الاحتياطي والراوتر", "pc1", "pc2"),
  ],
  hints: [
    "اسم الـ VLAN يُعطى داخل وضع `SW1(config-vlan)#`، أي بعد أمر الـ VLAN نفسه وقبل exit. الأسماء والأرقام في السيناريو وفي الرسم.",
    "SW1 لا يمرّر إلا الـ VLAN الموجودة في قاعدته: بدون VLAN التلاميذ وVLAN المعلّمين في SW1 لا تصل رزمهم إلى الراوتر. جرّب `show vlan brief` في SW1.",
    "المنفذ بين SW2 وSW3 يحمل رزم التلاميذ موسومة برقم الـ VLAN. في المختبر، منفذ لم تكتب فيه وضعه بنفسك لا يحمل رزمًا موسومة. جرّب `show running-config` في SW2 وفي SW3.",
  ],
  explanation: "قاعدة الـ VLAN في كل مفتاح خاصّة به: SW1 ليس فيه حواسيب، لكن الرزم الموسومة بـ 10 و20 تمرّ فيه بين الـ Trunk، فيجب أن يعرف هاتين الـ VLAN. الأمر name يعطي كل VLAN اسمها. "
    + "الرابط بين SW2 وSW3 يحمل رزم التلاميذ موسومة بالرقم 10؛ في المختبر، المنفذ الذي لم نكتب فيه `switchport mode trunk` لا يصبح Trunk وحده، فيرمي الرزم الموسومة؛ لذلك نجعله Trunk في الطرفين.",
  solution: { config: lanNet(), actions: lanActions(SW1_VLANS, SW2_TRUNK) },
});

// ── negative proofs (src/learning/content/791381b/course791381b.test.ts judges each with the real judge): a near-miss network
// reaches every goal EXCEPT exactly `fails` — so each goal really tests what its label says.
export const PROOFS = [
  { of: ACL20, why: "the mask written instead of the wildcard (192.168.1.0 255.255.255.0): PC1's and PC4's addresses do not match, both get through",
    network: { config: aclNet(), actions: aclBase(["access-list 20 deny 192.168.1.0 255.255.255.0", ACL20_PERMIT]) }, fails: ["blocked", "blocked2"] },
  { of: ACL20, why: "ACL 20 without «permit any» (only the exam's line): the implicit deny closes PC3's network to everyone",
    network: { config: aclNet(), actions: aclBase([ACL20_DENY]) }, fails: ["others", "others2"] },
  { of: ACL20, why: "the list near the source (g0/0 in): PC1's network loses everything, not only PC3",
    network: { config: aclNet(), actions: aclBase([ACL20_DENY, ACL20_PERMIT], "g0/0", "in") }, fails: ["pc1out"] },
  { of: ACL20, why: "only PC1 denied (deny host 192.168.1.10) instead of its whole network: PC4, in the same network, still reaches PC3",
    network: { config: aclNet(), actions: aclBase(["access-list 20 deny host 192.168.1.10", ACL20_PERMIT]) }, fails: ["blocked2"] },
  { of: ACL20, why: "the non-contiguous wildcard 0.0.0.254 (even hosts only): PC4 (.201, odd) still reaches PC3 (review RF5)",
    network: { config: aclNet(), actions: aclBase(["access-list 20 deny 192.168.1.0 0.0.0.254", ACL20_PERMIT]) }, fails: ["blocked2"] },
  { of: ACL20, why: "a narrow wildcard 0.0.0.63 (192.168.1.0 – .63 only): PC1 (.10) is stopped, PC4 (.200) gets through",
    network: { config: aclNet(), actions: aclBase(["access-list 20 deny 192.168.1.0 0.0.0.63", ACL20_PERMIT]) }, fails: ["blocked2"] },
  { of: ACL20, why: "a narrow wildcard 0.0.0.31 (192.168.1.0 – .31 only): PC4 (.200) gets through",
    network: { config: aclNet(), actions: aclBase(["access-list 20 deny 192.168.1.0 0.0.0.31", ACL20_PERMIT]) }, fails: ["blocked2"] },
  { of: ACL20, why: "«permit 192.168.2.0 0.0.0.255» (PC2's network only) instead of «permit any»: the implicit deny stops PC5's network 192.168.4.0/24",
    network: { config: aclNet(), actions: aclBase([ACL20_DENY, "access-list 20 permit 192.168.2.0 0.0.0.255"]) }, fails: ["others2"] },
  { of: OSPF8, why: "R1 without the answer's network line: R2 never learns 192.168.8.0/24",
    network: { config: ospfNet(), actions: ospfBase([]) }, fails: ["r2", "ping"] },
  { of: OSPF8, why: "the exam's option b: the mask 255.255.255.0 instead of the wildcard matches no interface",
    network: { config: ospfNet(), actions: ospfBase(["network 192.168.8.0 255.255.255.0 area 0"]) }, fails: ["r2", "ping"] },
  { of: OSPF8, why: "the exam's option a: the /22 wildcard 0.0.3.255 takes 192.168.9.0/24 into OSPF too, R2 learns it and PC2 reaches PC3",
    network: { config: ospfNet(), actions: ospfBase(["network 192.168.8.0 0.0.3.255 area 0"]) }, fails: ["pc2pc9"] },
  { of: OSPF8, why: "the exam's option c typed in both routers: `router ospf` without a process ID is refused, no OSPF runs at all",
    network: { config: ospfNet(), actions: ospfBase(["network 192.168.8.0 0.0.0.255 area 0"], "router ospf") }, fails: ["r2", "r1", "ping"] },
  { of: STUDENTS_DHCP, why: "the students' sub-interface tagged for VLAN 15: their frames never reach it, so no lease, no gateway, no DNS",
    network: { config: schoolNet(), actions: schoolActions(sub10(15), POOL) }, fails: ["s10", "lease", "gw", "dns", "far"] },
  { of: STUDENTS_DHCP, why: "the pool without dns-server: PC1 gets an address and a gateway but no DNS server",
    network: { config: schoolNet(), actions: schoolActions(sub10(10), POOL.filter(l => !l.startsWith("dns-server"))) }, fails: ["dns"] },
  { of: STUDENTS_DHCP, why: "the pool without default-router: PC1 has no gateway and cannot leave VLAN 10",
    network: { config: schoolNet(), actions: schoolActions(sub10(10), POOL.filter(l => !l.startsWith("default-router"))) }, fails: ["gw", "far"] },
  { of: VLAN_TRUNK, why: "SW2's port to SW3 left without «switchport mode trunk»: in the lab such a port never becomes a trunk by itself (no DTP), so the tagged VLAN 10 frames are dropped on the backup link",
    network: { config: lanNet(), actions: lanActions(SW1_VLANS, []) }, fails: ["trunk", "far"] },
  { of: VLAN_TRUNK, why: "no VLAN database on SW1: it forwards neither VLAN 10 nor VLAN 20 between its Trunks",
    network: { config: lanNet(), actions: lanActions([], SW2_TRUNK) }, fails: ["n10", "n20", "far"] },
  { of: VLAN_TRUNK, why: "the VLANs created on SW1 without their names: traffic flows, the names are missing",
    network: { config: lanNet(), actions: lanActions(["vlan 10", "exit", "vlan 20", "exit"], SW2_TRUNK) }, fails: ["n10", "n20"] },
];
