// BGR1 — «بجروتي+»: the SEED rule set — the weights of the owner's brief (section 6), copied from the school's workbook.
//
// It is a starting point a layer coordinator copies into a cohort and CONFIRMS; nothing here is official until the coordinator does.
//   • weights exactly as the brief's table gives them (per mille), the pass mark 55, rounding half up, the highest attempt, magen 70 / 30;
//   • no track plan (the brief names five majors but not their requirements): an open point for the coordinator (design record §13)
//     — until BGR14.1, which adds one ready track at the owner's request (below);
//   • `headers` on two questionnaires: the column texts the school's workbook uses for them where it writes neither a code nor the
//     label (BGR4, the Excel import).
//
// BGR11 (owner, 2026-12-06: the Ministry's questionnaire booklet «QuestionaireBooklet» updated 1.9.2026, design record §25) adds what
// the booklet states and the brief did not, WITHOUT changing a weight or a questionnaire:
//   • the units of every subject the booklet gives them for (a project's «5 יח"ל» is also in its own name), and its main number;
//   • each questionnaire's numbers: the current one, the one it replaces, and the booklet's «או» alternatives (an exam in place of
//     the alternative assessment) — one grade either way;
//   • the magen ratio («משקל ציון שנתי») where the booklet gives one: 30 %, 50 % (the new mathematics), 50 % (a final project).
//     A grade entered without a magen still counts as it is (grades.ts), so nothing already entered changes.
//   Left for the coordinator: «השכלה כללית א'/ב'» and «מבוא למדעים» carry hours, not units (30 / 90 שע in the booklet), and the
//   booklet's weights where they differ from the brief's (listed in §25) — the brief's stay until the coordinator changes them.
// BGR12 (owner, 2026-12-06, design record §26): Computer Science is learnt at two levels, and each student takes ONE of them.
//   • 3 units (899380): 899371 and 899373 — the brief's subject, its weights unchanged (70 % / 30 %; the booklet gives 60 / 40);
//   • 5 units (899580): the same two plus 899271 (magen 40 %) — at BGR12 built on the 3-unit grade (60 % + 40 % 899271); BGR14
//     below replaces that weighting with the school's table.
// BGR14 (owner, 2026-12-07: the school's corrected questionnaire table, design record §28) — Computer Science and the two projects:
//   • 5 units (899580) is its OWN weighting, not the 3-unit grade: 899371 30 %, 899373 30 %, 899271 40 % (magen 30 / — / 40);
//   • 3 units (899380) unchanged: 899371 70 % (magen 30 %), 899373 30 %; a student still takes ONE of the two levels;
//   • the numbers shown first are the current ones (899371, 899373); the older ones stay accepted as alternatives;
//   • «פרויקט מדעי המחשב» is 883589 and «פרוייקט מערכות תקשוב» 794589: defense («הגנה») 70 %, magen 30 %.
// BGR16 (owner, 2026-12-07: the physics split of the final, design record §30) — the weights were already the owner's (36361
// mechanics 30 %, 36371 electricity 25 %, 36376 / 36386 lab 15 %, 36283 school assessment 30 %, final 36580); the names now say
// what each part is: the lab is «מעבדה רגילה או מעבדת חקר» (36376 shown first), the school assessment «קרינה וחומר או חלופה
// מאושרת». The numbers accepted are unchanged.
// BGR17 (owner, 2026-12-08: «نعم» to adding it, design record §31): «מורשת ודת» (47180, 1 unit) is a requirement of the ready track,
// after Civics — a student must take it and pass it like the other compulsory subjects.
// (owner request 2026-12-09) Physical education («חינוך גופני», questionnaire 041083) gets a GRADE like any subject: it is a subject
// of its own (1 unit, the owner's decision of 2026-12-10) and a requirement of the ready track, so a student without a passing grade in
// it has no full certificate. It is no longer a «done / not done» school item. Social involvement stays one (it is «حصل / لم يحصل»).
// Subject and questionnaire names are the workbook's own (Hebrew); they are data, shown as they are.
import type { QuestionnaireKind, QuestionnaireRule, RuleSet, SubjectRule } from "./engine/rules";

const q = (key: string, he: string, kind: QuestionnaireKind, ...codes: string[]): QuestionnaireRule => ({ key, labels: { he }, codes, kind, magen: null });
/** BGR11 — the subject's MAIN questionnaire number in the Ministry's booklet («סמל ראשי», BGR10's `mainCode`). */
const withMain = (mainCode: string, rule: SubjectRule): SubjectRule => ({ ...rule, mainCode });
/** BGR11 — the share of the school's annual grade («משקל ציון שנתי») the Ministry's booklet gives the questionnaire, per mille. */
const m = (rule: QuestionnaireRule, ratioPermille: number): QuestionnaireRule => ({ ...rule, magen: { ratioPermille } });
type Part = readonly [questionnaireOrSubject: string, weightPermille: number];
const subject = (subjectId: string, he: string, units: number | null, ...parts: Part[]): SubjectRule => ({
  subjectId, labels: { he }, units,
  components: parts.map(([ref, weightPermille]) => (ref.startsWith("subject:") ? { fromSubject: ref.slice(8), weightPermille } : { questionnaire: ref, weightPermille }))
});

export const SEED_RULE_SET: RuleSet = Object.freeze({
  schemaVersion: 1,
  ruleSetId: "seed-2026-12",
  label: "بذرة الأوزان من مصنّف المدرسة — بانتظار تأكيد المركّز",
  passMark: 55,
  rounding: "halfUp",
  retakePolicy: "highest",
  questionnaireRounding: "none",
  defaultMagenRatioPermille: 300,
  exemptPolicy: "needsDecision",
  questionnaires: [
    q("history.ext1", "היסטוריה (הערכה חיצונית) 1", "external"),
    q("history.ext2", "היסטוריה (הערכה חיצונית) 2", "external"),
    q("history.alt", "היסטוריה (הערכה חלופית)", "alternative", "23283", "23282"),
    q("civics.ext1", "אזרחות (הערכה חיצונית) 1", "external", "34211", "34221"),
    q("civics.ext2", "אזרחות (הערכה חיצונית) 2", "external", "34212", "34222"),
    { ...q("civics.ext", "אזרחות (הערכה חיצונית)", "external", "34215", "34214", "34225", "34224"), headers: ["אזרחות (הערכה חיצונית) 35"] },
    q("civics.alt", "אזרחות (הערכה חלופית)", "alternative", "34273", "34262"),
    m(q("heritage.ext", "מורשת ודת (הערכה חיצונית)", "external", "47181", "47281"), 300),
    q("heritage.alt", "מורשת ודת (הערכה חלופית)", "alternative", "47183", "47283"),
    m(q("hebrew.language", "עברית (הערכה חיצונית) - לשון", "external", "14371", "14377", "14331"), 300),
    m(q("hebrew.oral", "עברית (הערכה חיצונית) - בע\"פ מתוקשב", "oral", "14386", "14375"), 300),
    q("hebrew.alt", "עברית (הערכה חלופית)", "alternative", "14383", "14382"),
    m(q("arabic.grammar", "ערבית דקדוק (הערכה חיצונית)", "external", "20381", "20341"), 300),
    m(q("arabic.literature", "ערבית ספרות (הערכה חיצונית)", "external", "20181"), 300),
    q("arabic.alt", "ערבית (הערכה חלופית)", "alternative", "20383", "20382"),
    m(q("arabic.20271", "عربي 20271", "external", "20271", "20281"), 300),
    q("arabic.20273", "عربي 20273", "external", "20273", "20283", "20282"),
    m(q("english.oral3", "אנגלית בחינה בעל פה - 3 יח\"ל", "oral", "16387", "16385"), 300),
    m(q("english.a", "אנגלית A", "external", "16381"), 300),
    q("english.b", "אנגלית (הערכה חלופית) B", "alternative", "16383"),
    m(q("english.c", "אנגלית C", "external", "16382"), 300),
    m(q("english.oral4", "אנגלית בחינה בעל פה - 4 יח\"ל", "oral", "16486", "16485", "16487"), 300),
    q("english.d", "אנגלית (הערכה חלופית) D", "alternative", "16483"),
    m(q("english.e", "אנגלית (הערכה חיצונית) E", "external", "16471"), 300),
    q("english.f", "אנגלית (הערכה חלופית) F", "alternative", "16583"),
    m(q("english.g", "אנגלית (הערכה חיצונית) G", "external", "16582"), 300),
    m(q("english.oral5", "אנגלית בחינה בעל פה - 5 יח\"ל", "oral", "16586", "16585", "16587"), 300),
    q("math.35183", "מתמטיקה 3 יח\"ל (הערכה חלופית)", "alternative", "35183", "35173", "35172"),
    m(q("math.35381", "מתמטיקה 3 יח\"ל (הערכה חיצונית)", "external", "35381", "35371"), 500),
    m(q("math.35382", "מתמטיקה 3 יח\"ל (הערכה חיצונית)", "external", "35382", "35372"), 500),
    m(q("math.35481", "מתמטיקה 4 יח\"ל", "external", "35481", "35471"), 500),
    m(q("math.35482", "מתמטיקה 4 יח\"ל", "external", "35482", "35472"), 500),
    m(q("math.35581", "מתמטיקה 5 יח\"ל", "external", "35581", "35571"), 500),
    m(q("math.35582", "מתמטיקה 5 יח\"ל", "external", "35582", "35572"), 500),
    m(q("physics.mechanics", "פיזיקה מכניקה (הערכה חיצונית)", "external", "36361"), 300),
    m(q("physics.electricity", "פיזיקה חשמל (הערכה חיצונית)", "external", "36371"), 300),
    m(q("physics.lab", "פיזיקה מעבדה רגילה או מעבדת חקר (הערכה חיצונית)", "lab", "36376", "36386"), 300),
    q("physics.alt", "פיזיקה קרינה וחומר או חלופה מאושרת (הערכה בית ספרית)", "alternative", "36283", "36282"),
    m(q("biology.ext", "ביולוגיה (הערכה חיצונית)", "external", "43381", "43387", "43371"), 300),
    m(q("biology.lab", "ביולוגיה מעבדה (הערכה חיצונית)", "lab", "43386"), 300),
    q("biology.alt", "ביולוגיה (הערכה חלופית)", "alternative", "43283", "43282"),
    m(q("cs.ext", "מדעי המחשב (הערכה חיצונית)", "external", "899371", "899381"), 300),
    q("cs.alt", "מדעי המחשב (הערכה חלופית)", "alternative", "899373", "899283", "899372"),
    m(q("cs.ext5", "מדעי המחשב 5 יח\"ל (הערכה חיצונית)", "external", "899271"), 400),
    m(q("cs.project", "פרויקט מדעי המחשב - 5 יח\"ל", "project", "883589", "899589"), 300),
    m(q("ict.ext", "מערכות תקשוב (הערכה חיצונית)", "external", "791381"), 300),
    q("ict.alt", "מערכות תקשוב (הערכה חלופית)", "alternative", "791283", "791282"),
    m(q("ict.project", "פרוייקט מערכות תקשוב - 5 יח\"ל", "project", "794589"), 300),
    m(q("management.ext", "מנהל וכלכלה (הערכה חיצונית)", "external", "839381"), 300),
    q("management.alt", "מנהל וכלכלה (הערכה חלופית)", "alternative", "839283", "839282"),
    m(q("health.ext", "מדעי בריאות (הערכה חיצונית)", "external", "802381"), 300),
    q("health.internal", "מדעי בריאות (הערכה פנימית)", "internal", "802283", "802282"),
    m(q("health.project", "מערכות רפואיות פרוייקט 5 יח\"ל", "project", "806589"), 500),
    m(q("agriculture.animals", "חקלאות תחום בע\"ח (הערכה חיצונית)", "external", "46381"), 300),
    q("agriculture.alt", "חקלאות (הערכה חלופית)", "alternative", "46283", "46288", "46282"),
    { ...q("agriculture.thesis", "חקלאות עבודת גמר 5 יח\"ל", "project", "46589"), headers: ["חקלאות - עבודת גמר (הערכה חיצונית)"] },
    q("general.a", "השכלה כללית א'", "school"),
    q("general.b", "השכלה כללית ב'", "school"),
    q("sciences.intro", "מבוא למדעים", "school"),
    q("pe.school", "חינוך גופני", "school", "041083")
  ],
  subjects: [
    withMain("23250", subject("history", "היסטוריה", 2, ["history.ext1", 350], ["history.ext2", 350], ["history.alt", 300])),
    withMain("34250", subject("civics", "אזרחות", 2, ["civics.ext1", 175], ["civics.ext2", 175], ["civics.ext", 350], ["civics.alt", 300])),
    withMain("47180", subject("heritage", "מורשת ודת", 1, ["heritage.ext", 700], ["heritage.alt", 300])),
    withMain("14380", subject("hebrew", "עברית", 3, ["hebrew.language", 500], ["hebrew.oral", 200], ["hebrew.alt", 300])),
    withMain("20380", subject("arabic3", "ערבית 3 יח\"ל", 3, ["arabic.grammar", 500], ["arabic.literature", 200], ["arabic.alt", 300])),
    withMain("20580", subject("arabic5", "ערבית 5 יח\"ל", 5, ["subject:arabic3", 600], ["arabic.20271", 200], ["arabic.20273", 200])),
    withMain("16380", subject("english3", "אנגלית 3 יח\"ל", 3, ["english.oral3", 200], ["english.a", 270], ["english.b", 260], ["english.c", 270])),
    withMain("16480", subject("english4", "אנגלית 4 יח\"ל", 4, ["english.c", 270], ["english.oral4", 200], ["english.d", 260], ["english.e", 270])),
    withMain("16580", subject("english5", "אנגלית 5 יח\"ל", 5, ["english.e", 270], ["english.f", 260], ["english.g", 270], ["english.oral5", 200])),
    withMain("35380", subject("math3", "מתמטיקה 3 יח\"ל", 3, ["math.35183", 250], ["math.35381", 350], ["math.35382", 400])),
    withMain("35480", subject("math4", "מתמטיקה 4 יח\"ל", 4, ["math.35481", 650], ["math.35482", 350])),
    withMain("35580", subject("math5", "מתמטיקה 5 יח\"ל", 5, ["math.35581", 600], ["math.35582", 400])),
    withMain("36580", subject("physics", "פיזיקה", 5, ["physics.mechanics", 300], ["physics.electricity", 250], ["physics.lab", 150], ["physics.alt", 300])),
    withMain("43580", subject("biology", "ביולוגיה", 5, ["biology.ext", 550], ["biology.lab", 150], ["biology.alt", 300])),
    withMain("899380", subject("cs", "מדעי המחשב 3 יח\"ל", 3, ["cs.ext", 700], ["cs.alt", 300])),
    withMain("899580", subject("cs5", "מדעי המחשב 5 יח\"ל", 5, ["cs.ext", 300], ["cs.alt", 300], ["cs.ext5", 400])),
    withMain("883589", subject("cs.project", "פרויקט מדעי המחשב", 5, ["cs.project", 1000])),
    withMain("791580", subject("ict", "מערכות תקשוב", 5, ["ict.ext", 700], ["ict.alt", 300])),
    withMain("794589", subject("ict.project", "פרוייקט מערכות תקשוב", 5, ["ict.project", 1000])),
    withMain("839580", subject("management", "מנהל וכלכלה", 5, ["management.ext", 700], ["management.alt", 300])),
    withMain("802580", subject("health", "מדעי בריאות", 5, ["health.ext", 700], ["health.internal", 300])),
    withMain("806589", subject("health.project", "מערכות רפואיות פרוייקט", 5, ["health.project", 1000])),
    withMain("46580", subject("agriculture", "חקלאות", 5, ["agriculture.animals", 600], ["agriculture.alt", 400])),
    withMain("46590", subject("agriculture.thesis", "חקלאות עבודת גמר", 5, ["agriculture.thesis", 1000])),
    subject("general.a", "השכלה כללית א'", null, ["general.a", 1000]),
    subject("general.b", "השכלה כללית ב'", null, ["general.b", 1000]),
    subject("sciences.intro", "מבוא למדעים", null, ["sciences.intro", 1000]),
    withMain("041083", subject("physicalEducation", "חינוך גופני", 1, ["pe.school", 1000]))
  ],
  // BGR14.1 (owner, 2026-12-07, design record §28.5): ONE ready track — a requirement for each compulsory subject and one for the
  // major. The brief's certificate (5.4) checks the track's requirements; a subject outside them only adds units, so without this a
  // failed History left a student «eligible» when his units sufficed. The coordinator edits it in a draft like any other rule.
  tracks: [{
    trackId: "main", labels: { he: "מקצועות חובה ומגמה", ar: "المواضيع الإلزامية والتخصّص" },
    slots: [
      { slotId: "history", labels: { he: "היסטוריה", ar: "التاريخ" }, anyOf: ["history"] },
      { slotId: "civics", labels: { he: "אזרחות", ar: "المدنيات" }, anyOf: ["civics"] },
      { slotId: "heritage", labels: { he: "מורשת ודת", ar: "التراث والدين" }, anyOf: ["heritage"] },
      { slotId: "hebrew", labels: { he: "עברית", ar: "العبرية" }, anyOf: ["hebrew"] },
      { slotId: "english", labels: { he: "אנגלית", ar: "الإنجليزية" }, anyOf: ["english3", "english4", "english5"] },
      { slotId: "math", labels: { he: "מתמטיקה", ar: "الرياضيات" }, anyOf: ["math3", "math4", "math5"] },
      { slotId: "arabic", labels: { he: "ערבית", ar: "العربية" }, anyOf: ["arabic3", "arabic5"] },
      { slotId: "major", labels: { he: "מגמה", ar: "التخصّص" }, anyOf: ["physics", "biology", "cs5", "ict", "management", "health", "agriculture"] },
      { slotId: "physicalEducation", labels: { he: "חינוך גופני", ar: "التربية البدنية" }, anyOf: ["physicalEducation"] }
    ]
  }],
  eligibility: {
    minUnits: 21,
    minFiveUnitSubjects: 1,
    schoolItems: [
      { itemId: "socialInvolvement", labels: { he: "מעורבות חברתית", ar: "التداخل الاجتماعي" } }
    ],
    atRiskRequiredGrade: null
  }
});
