// H2-7 — moved unchanged from functions/import-html-exam.js: the answers kept with the code for the 2024 exam.


// Pilot answer map embedded for the 2024 exam.
// Future exams can use external JSON files under
// api/src/data/answer-maps/<sourceId>.json.
const BUILTIN_DERIVED_ANSWER_MAPS = {
  "791381-2024": {
  "schemaVersion": 1,
  "sourceId": "791381-2024",
  "examCode": "791381",
  "year": 2024,
  "provenance": {
    "kind": "ai-derived",
    "model": "GPT-5.6 Sol",
    "official": false,
    "note": "Answers derived by reviewing the 2024 exam HTML/PDF. ready entries may be merged automatically; needsReview entries should not become official answers without review."
  },
  "summary": {
    "questionCount": 41,
    "ready": 37,
    "needsReview": 4
  },
  "answers": {
    "1": {
      "answer": {
        "mode": "anyAccepted",
        "values": [
          "11000001"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "2": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "b",
        "values": [
          "b"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "3": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "صحيح",
          "غير صحيح",
          "غير صحيح",
          "صحيح"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "4": {
      "suggestedAnswer": {
        "mode": "anyAccepted",
        "values": [
          "b",
          "c"
        ]
      },
      "confidence": 0.45,
      "status": "needsReview",
      "reason": "سؤال APIPA ملتبس شبكيًا؛ يلزم اعتماد مفتاح/معيار المنهاج قبل التصحيح الآلي."
    },
    "5": {
      "suggestedAnswer": {
        "mode": "exactSequence",
        "values": [
          "configure terminal",
          "hostname EXAM"
        ]
      },
      "confidence": 0.9,
      "status": "needsReview",
      "reason": "الـPDF يظهر Router>enable مكتملًا وسطرين فارغين فقط، بينما HTML يحتوي 3 حقول إدخال."
    },
    "6": {
      "answer": {
        "mode": "anyAccepted",
        "values": [
          "ping 192.168.1.2"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "7": {
      "answer": {
        "mode": "anyAccepted",
        "values": [
          "47"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "8": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "c",
        "values": [
          "c"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "9": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "غير صحيح",
          "غير صحيح"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "10": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "b",
        "values": [
          "b"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "11": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "a",
        "values": [
          "a"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "12": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "c",
        "values": [
          "c"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "13": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "c",
        "values": [
          "c"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "14": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "a",
        "values": [
          "a"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "15": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "a",
        "values": [
          "a"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "16": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "c",
        "values": [
          "c"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "17": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "غير صحيح",
          "صحيح",
          "غير صحيح",
          "غير صحيح"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "18": {
      "answer": {
        "mode": "anyAccepted",
        "values": [
          "10.0.0.0"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "19": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "c",
        "values": [
          "c"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "20": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "d",
        "values": [
          "d"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "21": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "b",
        "values": [
          "b"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "22": {
      "answer": {
        "mode": "anyAccepted",
        "values": [
          "254"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "23": {
      "suggestedAnswer": {
        "mode": "exactSequence",
        "values": [
          "غير صحيح",
          "صحيح",
          "غير صحيح"
        ]
      },
      "confidence": 0.6,
      "status": "needsReview",
      "reason": "العبارة الثالثة حول مسطح الأمان تحتاج اعتماد تعليمات المختبر/المفتاح الرسمي."
    },
    "24": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "b",
        "values": [
          "b"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "25": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "d",
        "values": [
          "d"
        ]
      },
      "confidence": 0.99,
      "status": "ready"
    },
    "أ": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "c",
        "values": [
          "c"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 26
    },
    "ب": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "d",
        "values": [
          "d"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 27
    },
    "ج": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "صحيح",
          "غير صحيح",
          "صحيح",
          "صحيح"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 28
    },
    "د": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "c",
        "values": [
          "c"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 29
    },
    "هـ": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "a",
        "values": [
          "a"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 30
    },
    "و": {
      "answer": {
        "mode": "anyAccepted",
        "values": [
          "tikshuv5",
          "Tikshuv5",
          "TIKSHUV5"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 31
    },
    "ز": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "غير صحيح",
          "صحيح"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 32
    },
    "ح": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "صحيح",
          "غير صحيح"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 33
    },
    "ط": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "d",
        "values": [
          "d"
        ]
      },
      "confidence": 0.98,
      "status": "ready",
      "ordinal": 34
    },
    "ي": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "b",
        "values": [
          "b"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 35
    },
    "ي أ": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "network 192.168.10.0 0.0.0.255 area 0",
          "network 172.16.0.0 0.0.255.255 area 0"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 36
    },
    "ي ب": {
      "answer": {
        "mode": "singleChoice",
        "correctOptionValue": "c",
        "values": [
          "c"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 37
    },
    "ي ج": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "254",
          "255.255.255.0"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 38
    },
    "ي د": {
      "suggestedAnswer": {
        "mode": "exactSequence",
        "values": [
          "deny host 192.16.2.1",
          "permit",
          "fa0/0"
        ]
      },
      "acceptedPerField": [
        [
          "deny host 192.16.2.1",
          "deny 192.16.2.1 0.0.0.0"
        ],
        [
          "permit"
        ],
        [
          "fa0/0",
          "FastEthernet0/0"
        ]
      ],
      "confidence": 0.7,
      "status": "needsReview",
      "ordinal": 39,
      "reason": "الرسم الرسمي يضع تسمية Fa0/0 على وصلتي R1، لذلك واجهة تطبيق ACL ملتبسة."
    },
    "ط و": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "صحيح",
          "غير صحيح"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 40
    },
    "ط ز": {
      "answer": {
        "mode": "exactSequence",
        "values": [
          "غير صحيح",
          "صحيح",
          "غير صحيح",
          "صحيح"
        ]
      },
      "confidence": 0.99,
      "status": "ready",
      "ordinal": 41
    }
  }
}
};


module.exports = {
  BUILTIN_DERIVED_ANSWER_MAPS
};
