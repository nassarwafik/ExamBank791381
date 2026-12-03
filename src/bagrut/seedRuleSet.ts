// BGR1 — «بجروتي+»: the SEED rule set — the weights of the owner's brief (section 6), copied from the school's workbook.
//
// It is a starting point a layer coordinator copies into a cohort and CONFIRMS; it is not Ministry data and nothing here is official.
// Only what the brief states is written down:
//   • weights exactly as its table gives them (per mille), the pass mark 55, rounding half up, the highest attempt, magen 70 / 30;
//   • units only where the table names them — every other subject has `units: null` and is reported «unconfirmed»;
//   • no track plan (the brief names five majors but not their requirements) and no «Hebrew 5 units» (weights without a formula):
//     both are open points for the coordinator (design record §13);
//   • no questionnaire has a magen rule: the workbook holds one grade per component. The coordinator turns the magen on per
//     questionnaire; the default ratio then applies;
//   • `headers` on two questionnaires: the column texts the school's workbook uses for them where it writes neither a code nor the
//     label (BGR4, the Excel import).
// Subject and questionnaire names are the workbook's own (Hebrew); they are data, shown as they are.
import type { QuestionnaireKind, QuestionnaireRule, RuleSet, SubjectRule } from "./engine/rules";

const q = (key: string, he: string, kind: QuestionnaireKind, ...codes: string[]): QuestionnaireRule => ({ key, labels: { he }, codes, kind, magen: null });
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
    q("history.alt", "היסטוריה (הערכה חלופית)", "alternative", "23283"),
    q("civics.ext1", "אזרחות (הערכה חיצונית) 1", "external"),
    q("civics.ext2", "אזרחות (הערכה חיצונית) 2", "external"),
    { ...q("civics.ext", "אזרחות (הערכה חיצונית)", "external"), headers: ["אזרחות (הערכה חיצונית) 35"] },
    q("civics.alt", "אזרחות (הערכה חלופית)", "alternative"),
    q("heritage.ext", "מורשת ודת (הערכה חיצונית)", "external", "47181", "47281"),
    q("heritage.alt", "מורשת ודת (הערכה חלופית)", "alternative", "47183", "47283"),
    q("hebrew.language", "עברית (הערכה חיצונית) - לשון", "external", "14371", "14377"),
    q("hebrew.oral", "עברית (הערכה חיצונית) - בע\"פ מתוקשב", "oral", "14386"),
    q("hebrew.alt", "עברית (הערכה חלופית)", "alternative", "14383"),
    q("arabic.grammar", "ערבית דקדוק (הערכה חיצונית)", "external", "20381"),
    q("arabic.literature", "ערבית ספרות (הערכה חיצונית)", "external", "20181"),
    q("arabic.alt", "ערבית (הערכה חלופית)", "alternative", "20383"),
    q("arabic.20271", "عربي 20271", "external", "20271"),
    q("arabic.20273", "عربي 20273", "external", "20273"),
    q("english.oral3", "אנגלית בחינה בעל פה - 3 יח\"ל", "oral", "16385"),
    q("english.a", "אנגלית A", "external", "16381"),
    q("english.b", "אנגלית (הערכה חלופית) B", "alternative", "16383"),
    q("english.c", "אנגלית C", "external", "16382"),
    q("english.oral4", "אנגלית בחינה בעל פה - 4 יח\"ל", "oral", "16485", "16487"),
    q("english.d", "אנגלית (הערכה חלופית) D", "alternative", "16483"),
    q("english.e", "אנגלית (הערכה חיצונית) E", "external", "16471"),
    q("english.f", "אנגלית (הערכה חלופית) F", "alternative", "16583"),
    q("english.g", "אנגלית (הערכה חיצונית) G", "external", "16582"),
    q("english.oral5", "אנגלית בחינה בעל פה - 5 יח\"ל", "oral", "16585", "16587"),
    q("math.35183", "מתמטיקה 3 יח\"ל (הערכה חלופית)", "alternative", "35183"),
    q("math.35381", "מתמטיקה 3 יח\"ל (הערכה חיצונית)", "external", "35381"),
    q("math.35382", "מתמטיקה 3 יח\"ל (הערכה חיצונית)", "external", "35382"),
    q("math.35481", "מתמטיקה 4 יח\"ל", "external", "35481"),
    q("math.35482", "מתמטיקה 4 יח\"ל", "external", "35482"),
    q("math.35581", "מתמטיקה 5 יח\"ל", "external", "35581"),
    q("math.35582", "מתמטיקה 5 יח\"ל", "external", "35582"),
    q("physics.mechanics", "פיזיקה מכניקה (הערכה חיצונית)", "external", "36361"),
    q("physics.electricity", "פיזיקה חשמל (הערכה חיצונית)", "external", "36371"),
    q("physics.lab", "פיזיקה מעבדת חקר (הערכה חיצונית)", "lab", "36386"),
    q("physics.alt", "פיזיקה (הערכה חלופית)", "alternative", "36283"),
    q("biology.ext", "ביולוגיה (הערכה חיצונית)", "external", "43381"),
    q("biology.lab", "ביולוגיה מעבדה (הערכה חיצונית)", "lab", "43386"),
    q("biology.alt", "ביולוגיה (הערכה חלופית)", "alternative", "43283"),
    q("cs.ext", "מדעי המחשב (הערכה חיצונית)", "external", "899381"),
    q("cs.alt", "מדעי המחשב (הערכה חלופית)", "alternative", "899283"),
    q("cs.project", "פרויקט מדעי המחשב - 5 יח\"ל", "project"),
    q("ict.ext", "מערכות תקשוב (הערכה חיצונית)", "external", "791381"),
    q("ict.alt", "מערכות תקשוב (הערכה חלופית)", "alternative", "791283"),
    q("ict.project", "פרוייקט מערכות תקשוב - 5 יח\"ל", "project"),
    q("management.ext", "מנהל וכלכלה (הערכה חיצונית)", "external", "839381"),
    q("management.alt", "מנהל וכלכלה (הערכה חלופית)", "alternative", "839283"),
    q("health.ext", "מדעי בריאות (הערכה חיצונית)", "external", "802381"),
    q("health.internal", "מדעי בריאות (הערכה פנימית)", "internal"),
    q("health.project", "מערכות רפואיות פרוייקט 5 יח\"ל", "project"),
    q("agriculture.animals", "חקלאות תחום בע\"ח (הערכה חיצונית)", "external", "46381"),
    q("agriculture.alt", "חקלאות (הערכה חלופית)", "alternative"),
    { ...q("agriculture.thesis", "חקלאות עבודת גמר 5 יח\"ל", "project", "46589"), headers: ["חקלאות - עבודת גמר (הערכה חיצונית)"] },
    q("general.a", "השכלה כללית א'", "school"),
    q("general.b", "השכלה כללית ב'", "school"),
    q("sciences.intro", "מבוא למדעים", "school")
  ],
  subjects: [
    subject("history", "היסטוריה", 2, ["history.ext1", 350], ["history.ext2", 350], ["history.alt", 300]),
    subject("civics", "אזרחות", 2, ["civics.ext1", 175], ["civics.ext2", 175], ["civics.ext", 350], ["civics.alt", 300]),
    subject("heritage", "מורשת ודת", 1, ["heritage.ext", 700], ["heritage.alt", 300]),
    subject("hebrew", "עברית", null, ["hebrew.language", 500], ["hebrew.oral", 200], ["hebrew.alt", 300]),
    subject("arabic3", "ערבית 3 יח\"ל", 3, ["arabic.grammar", 500], ["arabic.literature", 200], ["arabic.alt", 300]),
    subject("arabic5", "ערבית 5 יח\"ל", 5, ["subject:arabic3", 600], ["arabic.20271", 200], ["arabic.20273", 200]),
    subject("english3", "אנגלית 3 יח\"ל", 3, ["english.oral3", 200], ["english.a", 270], ["english.b", 260], ["english.c", 270]),
    subject("english4", "אנגלית 4 יח\"ל", 4, ["english.c", 270], ["english.oral4", 200], ["english.d", 260], ["english.e", 270]),
    subject("english5", "אנגלית 5 יח\"ל", 5, ["english.e", 270], ["english.f", 260], ["english.g", 270], ["english.oral5", 200]),
    subject("math3", "מתמטיקה 3 יח\"ל", 3, ["math.35183", 250], ["math.35381", 350], ["math.35382", 400]),
    subject("math4", "מתמטיקה 4 יח\"ל", 4, ["math.35481", 650], ["math.35482", 350]),
    subject("math5", "מתמטיקה 5 יח\"ל", 5, ["math.35581", 600], ["math.35582", 400]),
    subject("physics", "פיזיקה", null, ["physics.mechanics", 300], ["physics.electricity", 250], ["physics.lab", 150], ["physics.alt", 300]),
    subject("biology", "ביולוגיה", null, ["biology.ext", 550], ["biology.lab", 150], ["biology.alt", 300]),
    subject("cs", "מדעי המחשב", null, ["cs.ext", 700], ["cs.alt", 300]),
    subject("cs.project", "פרויקט מדעי המחשב", null, ["cs.project", 1000]),
    subject("ict", "מערכות תקשוב", null, ["ict.ext", 700], ["ict.alt", 300]),
    subject("ict.project", "פרוייקט מערכות תקשוב", null, ["ict.project", 1000]),
    subject("management", "מנהל וכלכלה", null, ["management.ext", 700], ["management.alt", 300]),
    subject("health", "מדעי בריאות", null, ["health.ext", 700], ["health.internal", 300]),
    subject("health.project", "מערכות רפואיות פרוייקט", null, ["health.project", 1000]),
    subject("agriculture", "חקלאות", null, ["agriculture.animals", 600], ["agriculture.alt", 400]),
    subject("agriculture.thesis", "חקלאות עבודת גמר", null, ["agriculture.thesis", 1000]),
    subject("general.a", "השכלה כללית א'", null, ["general.a", 1000]),
    subject("general.b", "השכלה כללית ב'", null, ["general.b", 1000]),
    subject("sciences.intro", "מבוא למדעים", null, ["sciences.intro", 1000])
  ],
  tracks: [],
  eligibility: {
    minUnits: 21,
    minFiveUnitSubjects: 1,
    schoolItems: [
      { itemId: "physicalEducation", labels: { he: "חינוך גופני", ar: "التربية البدنية" } },
      { itemId: "socialInvolvement", labels: { he: "מעורבות חברתית", ar: "التداخل الاجتماعي" } }
    ],
    atRiskRequiredGrade: null
  }
});
