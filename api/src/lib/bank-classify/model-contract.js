// H2-7 — moved unchanged from functions/classify-bank-batch.js: the instructions and the answer's schema, and the check of what the model answered.


// ==========================================================
// CLASSIFICATION SCHEMA
// ==========================================================

function classificationItemSchema(
  topicCodes,
  questionIds
) {

  return {

    type:
      "object",

    additionalProperties:
      false,


    properties: {

      questionId: {

        type:
          "string",

        enum:
          questionIds
      },


      section: {

        type:
          "string",

        enum: [
          "BASIC",
          "INFRASTRUCTURE"
        ]
      },


      primaryTopic: {

        type:
          "string",

        enum:
          topicCodes
      },


      secondaryTopics: {

        type:
          "array",

        items: {

          type:
            "string",

          enum:
            topicCodes
        },

        maxItems:
          3
      },


      difficulty: {

        type:
          "integer",

        minimum:
          1,

        maximum:
          5
      },


      difficultyReason: {

        type:
          "string"
      },


      difficultyConfidence: {

        type:
          "number",

        minimum:
          0,

        maximum:
          1
      },


      familyKey: {

        type:
          "string"
      },


      hasCLI: {

        type:
          "boolean"
      },


      requiresCalculation: {

        type:
          "boolean"
      },


      needsReview: {

        type:
          "boolean"
      },


      reviewReason: {

        type:
          "string"
      }
    },


    required: [

      "questionId",

      "section",

      "primaryTopic",

      "secondaryTopics",

      "difficulty",

      "difficultyReason",

      "difficultyConfidence",

      "familyKey",

      "hasCLI",

      "requiresCalculation",

      "needsReview",

      "reviewReason"
    ]
  };
}


// ==========================================================
// BATCH SCHEMA
// ==========================================================

function buildBatchSchema(
  topicCodes,
  questionIds
) {

  return {

    type:
      "object",

    additionalProperties:
      false,


    properties: {

      classifications: {

        type:
          "array",

        minItems:
          questionIds.length,

        maxItems:
          questionIds.length,

        items:
          classificationItemSchema(
            topicCodes,
            questionIds
          )
      }
    },


    required: [
      "classifications"
    ]
  };
}


// ==========================================================
// PROMPT
// ==========================================================

function buildInstructions(
  topicsConfig,
  difficultyConfig
) {

  return `

أنت خبير في تصنيف أسئلة شبكات الاتصال
للامتحان 791381.

ستصنف عدة أسئلة في الطلب نفسه.

يجب أن تعيد تصنيفًا واحدًا بالضبط
لكل questionId.

لا تحذف سؤالًا.
لا تكرر سؤالًا.

==================================================
SECTION
==================================================

القيم المسموحة فقط:

BASIC

INFRASTRUCTURE


إذا كان Current section هو:

BASIC

أو

INFRASTRUCTURE

أعد نفس القيمة بالضبط
ولا تغيّرها.

لأنها مأخوذة من بنية امتحان رسمي.


إذا كان Current section هو:

LEGACY

أو

UNKNOWN

أو فارغًا

صنفه وفق طبيعة السؤال.


BASIC:

- أنظمة العد والتحويلات.

- IPv4 و IPv6.

- Class.

- Private / Public IP.

- APIPA.

- Subnet Mask.

- CIDR.

- الحسابات الأساسية.

- أجهزة الشبكة.

- Topologies.

- MAC.

- OSI.

- TCP/IP.

- البروتوكولات والخدمات.

- المعلومات النظرية المباشرة.


INFRASTRUCTURE:

- Cisco Configuration.

- Cisco CLI المتقدم.

- VLAN.

- VTP.

- Trunk.

- 802.1Q.

- Router-on-a-Stick.

- Port Security.

- DHCP Configuration.

- Routing.

- Static Routing.

- OSPF.

- RIP.

- EIGRP.

- ACL.

- NAT / PAT.

- WAN / Metro.

- Topology يحتاج إعدادات
  أو استنتاجات بنيوية.


وجود كلمة Cisco وحدها
لا يجعل السؤال INFRASTRUCTURE.


مثال:

سؤال بسيط عن وظيفة ping
يمكن أن يكون BASIC.


==================================================
TOPIC
==================================================

اختر primaryTopic واحدًا فقط.

يمكن اختيار حتى 3 secondaryTopics.

استخدم التصنيف الأكثر تخصصًا.


التصنيفات:

${JSON.stringify(
  topicsConfig.topics,
  null,
  2
)}


أمثلة:

OSPF
-> OSPF

وليس ROUTING فقط.


CIDR

أو

Subnet Mask

-> SUBNET_CIDR


DHCP

-> DHCP


==================================================
DIFFICULTY
==================================================

استخدم نفس معيار 2025.


المعيار:

${JSON.stringify(
  difficultyConfig,
  null,
  2
)}


قيّم الصعوبة بالنسبة لطلاب:

ضعفاء إلى دون المتوسط.


الامتحان:

مفتوح المادة.


الطلاب لديهم:

أمثلة محلولة مشابهة.


صيغة السؤال
جزء أساسي من الصعوبة.


==================================================
FAMILY KEY
==================================================

أنشئ familyKey إنجليزيًا
قصيرًا وثابتًا.

يصف المهارة الأساسية
وليس الأرقام الخاصة بالسؤال.


استخدم:

lowercase

و

-


أمثلة:

dhcp-purpose

ospf-network-command

subnet-host-range

ipv4-valid-router-address

nvram-startup-config


الهدف:

منع اختيار سؤالين
يختبران نفس المهارة
في امتحان واحد.


==================================================
FLAGS
==================================================

hasCLI = true

فقط عندما يحتاج الطالب إلى:

قراءة

أو

تمييز

أو

كتابة

Cisco CLI / IOS.


requiresCalculation = true

إذا احتاج السؤال إلى حساب فعلي مثل:

binary conversion

CIDR

subnetting

host calculations


==================================================
REVIEW
==================================================

needsReview = true

فقط إذا كان:

السؤال

أو الصورة

أو التصنيف

ملتبسًا فعلًا.


إذا:

needsReview = false

يجب أن يكون:

reviewReason = ""


==================================================
IMPORTANT
==================================================

لا تخترع معلومات غير موجودة.

استخدم الصور إذا كانت موجودة وصالحة.

إذا كانت الصورة غير متوفرة
لا تخترع محتواها.

difficultyReason
بالعربية.

اجعله قصيرًا وواضحًا.

secondaryTopics
لا تكرر primaryTopic.

`;
}


function selectBatch(
  pendingSourceQuestions,
  batchSize
) {

  const textOnly =
    pendingSourceQuestions
      .filter(

        question =>

          !Array.isArray(
            question.assets
          )

          ||

          question.assets.length
            === 0
      );


  const withImages =
    pendingSourceQuestions
      .filter(

        question =>

          Array.isArray(
            question.assets
          )

          &&

          question.assets.length
            > 0
      );


  /*
   * Text questions are processed in batches.
   *
   * Image questions are processed one at a time.
   *
   * This guarantees that each image belongs
   * to one specific question.
   */

  const selected =
    textOnly.length > 0

      ? textOnly.slice(
          0,
          batchSize
        )

      : withImages.slice(
          0,
          1
        );


  return selected;
}


function readClassifications(
  response,
  selected,
  selectedIds
) {

  // =================================================
  // MODEL RESPONSE
  // =================================================

  if (
    !response.output_text
  ) {

    throw new Error(
      "OpenAI returned no output_text"
    );
  }


  const parsed =
    JSON.parse(
      response.output_text
    );


  const rawClassifications =
    Array.isArray(
      parsed.classifications
    )

      ? parsed.classifications

      : [];


  if (
    rawClassifications.length
    !== selected.length
  ) {

    throw new Error(

      `Classification count mismatch: expected ${selected.length}, got ${rawClassifications.length}`
    );
  }


  // =================================================
  // VALIDATE QUESTION IDS
  // =================================================

  const byQuestionId =
    new Map();


  for (
    const raw
    of rawClassifications
  ) {

    if (
      !selectedIds.includes(
        raw.questionId
      )
    ) {

      throw new Error(
        `Unexpected questionId from model: ${raw.questionId}`
      );
    }


    if (
      byQuestionId.has(
        raw.questionId
      )
    ) {

      throw new Error(
        `Duplicate questionId from model: ${raw.questionId}`
      );
    }


    byQuestionId.set(

      raw.questionId,

      raw
    );
  }


  for (
    const questionId
    of selectedIds
  ) {

    if (
      !byQuestionId.has(
        questionId
      )
    ) {

      throw new Error(
        `Missing classification for questionId: ${questionId}`
      );
    }
  }


  return byQuestionId;
}


module.exports = {
  buildBatchSchema,
  buildInstructions,
  selectBatch,
  readClassifications
};
