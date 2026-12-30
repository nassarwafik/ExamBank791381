// Learning Materials — «أوراق تلخيص للمراجعة» (791381s), introduction «أوراق تلخيص للمراجعة».
//
// Verbatim conversion of the booklet COVER (PDF page 1): every printed text item in reading order, the network drawing
// (a crop of the booklet itself), the six batch chips and the four study steps. The contents pages (PDF pages 2–3) are not
// converted. Every block is origin:"book": nothing is added, removed or reworded.

import type { ContentModule, ContentSource } from "../../types";

const CID = "791381s";
const src = (pdf: number, end?: number): ContentSource =>
  end ? { kind: "book", sourceId: CID, pdfPageStart: pdf, pdfPageEnd: end } : { kind: "book", sourceId: CID, pdfPageStart: pdf };

const m00: ContentModule = {
  id: "791381s-m00",
  title: "أوراق تلخيص للمراجعة",
  order: 0,
  lessons: [
    {
      id: "791381s-m00-l01",
      title: "أوراق تلخيص للمراجعة",
      order: 1,
      pages: [
        {
          id: "791381s-m00-l01-p01",
          title: "شبكات الاتصال — أوراق تلخيص للمراجعة",
          order: 1,
          source: src(1),
          blocks: [
            {
              id: "m00-l01-p01-topline", type: "text", origin: "book",
              spans: [{ text: "أنظمة محوسبة · شبكات الاتصال", style: "strong" }],
            },
            {
              id: "m00-l01-p01-year", type: "text", origin: "book",
              spans: [{ text: "2026–2027", style: "strong" }],
            },
            { id: "m00-l01-p01-title", type: "heading", origin: "book", level: 3, text: "شبكات الاتصال" },
            { id: "m00-l01-p01-subtitle", type: "heading", origin: "book", level: 3, text: "أوراق تلخيص للمراجعة" },
            {
              id: "m00-l01-p01-model", type: "text", origin: "book",
              spans: [{ text: "نموذج ", style: "strong" }, { text: "791381", style: "code" }],
            },
            {
              id: "m00-l01-p01-scope", type: "text", origin: "book",
              spans: [{ text: "تلخيص الكتاب كاملًا · الصفحات 1–264", style: "strong" }],
            },
            {
              id: "m00-l01-p01-drawing", type: "diagram", origin: "book",
              src: "/learning-assets/791381s/c74762bdc9f9119d.png",
              alt: "رسم شبكة: سحابة «Internet» متصلة بخط مكتوب عليه «WAN» بجهاز «Router»؛ الراوتر متصل بجهازي «Switch»: الأول متصل بثلاثة حواسيب مكتوب تحتها «LAN»، والثاني متصل بنقطة وصول لاسلكية «Wi-Fi» يتصل بها حاسوب محمول وهاتف، وبخادم «Server».",
            },
            {
              id: "m00-l01-p01-batches", type: "list", origin: "book", variant: "cards",
              items: [
                { id: "m00-l01-p01-b1", term: "الأولى", text: [{ text: "الأساسيات وعناوين IP" }] },
                { id: "m00-l01-p01-b2", term: "الثانية", text: [{ text: "الأجهزة والرسائل" }] },
                { id: "m00-l01-p01-b3", term: "الثالثة", text: [{ text: "النماذج والبروتوكولات" }] },
                { id: "m00-l01-p01-b4", term: "الرابعة", text: [{ text: "برمجة السويتش و VLAN" }] },
                { id: "m00-l01-p01-b5", term: "الخامسة", text: [{ text: "اللاسلكي و DHCP" }] },
                { id: "m00-l01-p01-b6", term: "السادسة", text: [{ text: "التوجيه و ACL" }] },
              ],
            },
            {
              id: "m00-l01-p01-clar1", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "الدفعة الأولى: الوحدات 1–4. الثانية: 5–8. الثالثة: 9–14. الرابعة: 15–19. الخامسة: 20–25. السادسة: 26–30. وبعدها الوحدات 31–36 تلخيص شامل." }],
            },
            {
              id: "m00-l01-p01-final", type: "text", origin: "book",
              spans: [{ text: "+ الملخّص الشامل: مراجعة نهائية لكل الوحدات في جداول", style: "strong" }],
            },
            {
              id: "m00-l01-p01-by", type: "text", origin: "book",
              spans: [{ text: "إعداد وتلخيص" }],
            },
            {
              id: "m00-l01-p01-author", type: "text", origin: "book",
              spans: [{ text: "الأستاذ وفيق نصار", style: "strong" }],
            },
            {
              id: "m00-l01-p01-grade", type: "text", origin: "book",
              spans: [{ text: "للصف العاشر / الحادي عشر", style: "strong" }],
            },
          ],
        },
        {
          id: "791381s-m00-l01-p02",
          title: "كيف أدرس من هذه الأوراق؟",
          order: 2,
          source: src(1),
          blocks: [
            {
              id: "m00-l01-p02-steps", type: "list", origin: "book", variant: "ordered",
              items: [
                { id: "m00-l01-p02-s1", text: [{ text: "اقرأ " }, { text: "الفكرة", style: "strong" }, { text: " في بداية كل موضوع" }] },
                { id: "m00-l01-p02-s2", text: [{ text: "افهم " }, { text: "المثال", style: "strong" }, { text: " خطوة خطوة" }] },
                { id: "m00-l01-p02-s3", text: [{ text: "احفظ صندوق " }, { text: "تذكّر", style: "strong" }] },
                { id: "m00-l01-p02-s4", text: [{ text: "راجع " }, { text: "الجداول", style: "strong" }, { text: " قبل الامتحان" }] },
              ],
            },
            {
              id: "m00-l01-p02-rv1", origin: "teacher-enrichment", revision: true, type: "list", variant: "plain", title: "من أين أبدأ؟", items: [
                { id: "i1", text: [{ text: "مراجعة موضوع واحد بسرعة: ابدأ بأول بطاقة" }], pageId: "791381s-m39-l01-p01" },
                { id: "i2", text: [{ text: "أوامر Cisco جاهزة للنسخ" }], pageId: "791381s-m40-l01-p01" },
                { id: "i3", text: [{ text: "بطاقات تذكّر وتدريب سريع" }], pageId: "791381s-m41-l01-p01" },
                { id: "i4", text: [{ text: "مسار حسب وقتك قبل الامتحان" }], pageId: "791381s-m42-l01-p01" },
              ],
            },
            {
              id: "m00-l01-p02-clar1", origin: "teacher-enrichment", revision: true, type: "callout", kind: "clarification", spans: [{ text: "ترتيب مقترح لكل وحدة:", style: "strong" }, { text: " اقرأ بطاقة المراجعة السريعة، ثم حلّ تدريبات الوحدة، ثم افتح سؤال البجروت. إذا أخطأت، ارجع إلى درس الوحدة." }],
            },
          ],
        },
      ],
    },
  ],
};

export default m00;
