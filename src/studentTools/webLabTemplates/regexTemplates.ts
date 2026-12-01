import type { EditorTemplate } from "./types";

// WL-R (docs/enterprise-883589-web-languages-plan.md §19) — «قوالب جاهزة» of the tool bar's «محرّر Regex»: validation patterns the
// project needs, each with values it must ACCEPT and values it must REJECT (loaded into the two test lists). `text` is the pattern.
// Every template is proven (regexTemplates.wl.test.ts): the simulator reads it, it accepts every «accept» and rejects every «reject»,
// JavaScript's RegExp agrees, and its HTML form (without ^ $) is a valid `pattern` (the browser compiles it with the «v» flag).
export type RegexTemplate = EditorTemplate & Readonly<{ accept: readonly string[]; reject: readonly string[] }>;

const t = (group: string, id: string, title: string, note: string, text: string, accept: string[], reject: string[]): RegexTemplate =>
  ({ id, group, title, note, text, accept, reject });

const ID = "هوية واتصال", NUM = "أرقام ومبالغ", TIME = "تواريخ وأوقات", TEXT = "أسماء وحسابات", CODE = "رموز وصيغ";

export const REGEX_TEMPLATES: readonly RegexTemplate[] = Object.freeze([
  t(ID, "id", "رقم هوية", "تسعة أرقام بالضبط (الشكل فقط؛ رقم التحقّق يُفحص في C#)", "^\\d{9}$", ["123456782", "000000018"], ["12345678", "1234567890", "12345678a"]),
  t(ID, "mobile", "هاتف نقّال", "05 ثم ثمانية أرقام", "^05\\d{8}$", ["0501234567", "0549876543"], ["050123456", "0601234567", "05-1234567"]),
  t(ID, "mobile-dash", "هاتف نقّال بشرطة اختيارية", "050-1234567 أو 0501234567", "^05\\d-?\\d{7}$", ["050-1234567", "0501234567"], ["05-01234567", "050--1234567", "0601234567"]),
  t(ID, "landline", "هاتف أرضي", "02 / 03 / 04 / 08 / 09 ثم سبعة أرقام", "^0[2-489]\\d{7}$", ["041234567", "098765432"], ["051234567", "04123456", "0412345678"]),
  t(ID, "email", "بريد إلكتروني", "اسم، ثم @، ثم نطاق ينتهي بنقطة وحرفين أو أكثر", "^[A-Za-z0-9._%+]+@[A-Za-z0-9]+(\\.[A-Za-z0-9]+)*\\.[A-Za-z]{2,}$",
    ["sara@mail.com", "ali.k@school.org.il"], ["sara@mail", "sara.mail.com", "sara@@mail.com", "sa ra@mail.com"]),
  t(ID, "url", "عنوان موقع", "يبدأ بـ http:// أو https://", "^https?://[A-Za-z0-9.]+\\.[A-Za-z]{2,}(/\\S*)?$",
    ["https://www.example.com", "http://site.org/page"], ["www.example.com", "https//site.com", "https://site"]),

  t(NUM, "whole", "عدد صحيح موجب", "أرقام فقط، رقم واحد على الأقل", "^\\d+$", ["7", "2025"], ["-3", "3.5", "abc"]),
  t(NUM, "signed", "عدد صحيح بإشارة", "سالب أو موجب", "^-?\\d+$", ["-15", "42"], ["--4", "4-", "+5"]),
  t(NUM, "amount", "مبلغ", "حتى خانتين بعد النقطة", "^\\d+(\\.\\d{1,2})?$", ["12", "12.5", "199.90"], ["12.", "12.345", ".5"]),
  t(NUM, "percent", "نسبة / علامة 0–100", "عدد من 0 إلى 100", "^(100|[1-9]?\\d)$", ["0", "7", "59", "100"], ["101", "007", "-1"]),

  t(TIME, "date", "تاريخ يوم/شهر/سنة", "يوم 01–31، شهر 01–12، وسنة من أربعة أرقام", "^(0[1-9]|[12]\\d|3[01])/(0[1-9]|1[0-2])/\\d{4}$",
    ["14/05/2008", "31/12/2025"], ["32/01/2025", "14/13/2025", "1/5/2025"]),
  t(TIME, "iso-date", "تاريخ بصيغة SQL", "سنة-شهر-يوم، مثل 2008-05-14", "^\\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])$", ["2008-05-14", "2025-12-31"], ["2008-5-14", "2008-13-01", "14-05-2008"]),
  t(TIME, "time", "ساعة 24", "من 00:00 إلى 23:59", "^([01]\\d|2[0-3]):[0-5]\\d$", ["08:30", "23:59"], ["24:00", "8:30", "12:60"]),

  t(TEXT, "arabic-name", "اسم بالعربية", "حروف عربية ومسافات، 2–30", "^[ء-ي ]{2,30}$", ["محمد", "سارة أحمد"], ["Ahmad", "محمد1", "م"]),
  t(TEXT, "english-name", "اسم بالإنجليزية", "حروف إنجليزية ومسافات، 2–30", "^[A-Za-z ]{2,30}$", ["Sara", "Ali Khalil"], ["سارة", "Sara2", "S"]),
  t(TEXT, "username", "اسم مستخدم", "يبدأ بحرف، ثم حروف وأرقام و _، من 3 إلى 16", "^[A-Za-z][A-Za-z0-9_]{2,15}$", ["sara_2025", "Ali"], ["2sara", "al", "sara!"]),
  t(TEXT, "password", "كلمة مرور: 8 أو أكثر", "حروف إنجليزية وأرقام فقط", "^[A-Za-z0-9]{8,}$", ["Sara2025", "abcdefgh"], ["abc123", "sara 2025"]),
  t(TEXT, "password-mix", "كلمة مرور: حرف ورقم معًا", "فيها حرف إنجليزي ورقم على الأقل", "^(?:[A-Za-z]+\\d|\\d+[A-Za-z])[A-Za-z\\d]*$",
    ["sara2025", "2025sara", "a1"], ["sarasara", "20252025", "sara-2025"]),

  t(CODE, "postal", "رمز بريدي", "سبعة أرقام", "^\\d{7}$", ["3000100", "2001234"], ["300010", "30001000", "30a0100"]),
  t(CODE, "plate", "رقم سيارة", "12-345-67 أو 123-45-678", "^(\\d{2}-\\d{3}-\\d{2}|\\d{3}-\\d{2}-\\d{3})$", ["12-345-67", "123-45-678"], ["1234567", "12-34-567"]),
  t(CODE, "hex-color", "لون CSS", "# ثم 3 أو 6 خانات ست عشرية", "^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$", ["#fff", "#1A2B3C"], ["fff", "#ggg", "#12345"]),
  t(CODE, "ipv4", "عنوان IPv4 (الشكل)", "أربعة أعداد بينها نقاط (لا يفحص أن كل عدد ≤ 255)", "^(\\d{1,3}\\.){3}\\d{1,3}$", ["192.168.1.10", "10.0.0.1"], ["192.168.1", "192.168.1.1000"]),
]);
