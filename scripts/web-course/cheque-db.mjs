// WL (docs/enterprise-883589-web-languages-plan.md §7) — the TRAINING database «ChequeDB» of the SQL editor.
//
// The owner gave an Access database (cheque · Persons · business, with the two relations business → cheque and Persons → cheque) and
// asked for two more tables. That file holds REAL records (an identity number, names, a private cheque ledger), so it is NOT in the
// repository and none of its rows is here. What is kept is its SHAPE: the three tables with their names and columns, the two
// relations, and the look of the values (7-digit cheque numbers, round amounts with a median near 1000, most cheques repaid, a few
// cheques with no bank). Every row below is INVENTED by this deterministic generator:
//   • person identity numbers are 9 digits that FAIL the identity-number check digit on purpose, so none can be a real one;
//   • names are common first / family names put together at random.
// The two added tables are lookups the original kept as free text: «Banks» (cheque.bank → cheque.bankCode) and «WorkKinds»
// (business.workKind → business.kindCode). Five tables — like a student's own project.
//
//   node scripts/web-course/cheque-db.mjs          writes src/learning/webLab/sql/chequeDb.ts
//   node scripts/web-course/cheque-db.mjs --check  exit 1 when the committed file differs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const TARGET = "src/learning/webLab/sql/chequeDb.ts";

// A small seeded generator (mulberry32): the same rows on every machine.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The identity-number check (weights 1,2,1,2 …, digits of each product added): a real number gives a multiple of 10. */
export function passesIdCheck(id) {
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const p = Number(id[i]) * (i % 2 === 0 ? 1 : 2);
    sum += p > 9 ? p - 9 : p;
  }
  return sum % 10 === 0;
}

const WORK_KINDS = [
  [1, "مواد بناء"], [2, "تصليح سيارات"], [3, "محاماة"], [4, "كهرباء"], [5, "طب أسنان"],
  [6, "مطعم"], [7, "أثاث"], [8, "هندسة"], [9, "تأمين"],   // «تأمين» has no business yet (for LEFT JOIN)
];
// Public bank names with their public bank codes.
const BANKS = [
  [10, "بنك لئومي", "الناصرة"], [11, "بنك ديسكونت", "سخنين"], [12, "بنك هبوعليم", "عرابة"],
  [17, "بنك مركنتيل", "طمرة"], [20, "بنك مزراحي طفحوت", "حيفا"], [46, "بنك مساد", "شفاعمرو"],   // 20: no cheque yet
];
const VILLAGES = ["عرابة", "سخنين", "دير حنا", "طمرة", "شفاعمرو", "الناصرة", "المغار"];
const FIRST = ["أحمد", "سارة", "محمد", "ليلى", "يوسف", "نور", "خالد", "رنا", "عمر", "هبة", "سامي", "دينا", "رامي", "مريم", "باسل", "لينا", "طارق", "سلمى", "ماهر", "جنى"];
const LAST = ["حداد", "خوري", "عثمان", "ياسين", "سلامة", "زعبي", "عواد", "بشارة", "شحادة", "حلبي", "منصور", "دراوشة"];
// how many businesses of each kind (kind 9 has none)
const BUSINESS_PER_KIND = [[1, 5], [2, 5], [3, 3], [4, 4], [5, 3], [6, 4], [7, 3], [8, 3]];
const AMOUNTS = [100, 150, 200, 250, 300, 350, 400, 500, 500, 600, 700, 750, 800, 900, 1000, 1000, 1000, 1200, 1200, 1500, 1500, 1800, 2000, 2000, 2500, 3000, 3500, 4000, 5000, 6000, 7500, 10000, 12000, 15000, 27500];

export function buildData() {
  const r = rng(883589);
  const pick = xs => xs[Math.floor(r() * xs.length)];
  const usedNames = new Set();
  const name = () => {
    for (;;) {
      const f = pick(FIRST), l = pick(LAST);
      if (!usedNames.has(f + " " + l)) { usedNames.add(f + " " + l); return [f, l]; }
    }
  };
  const fakeId = lead => {
    for (;;) {
      let id = lead;
      while (id.length < 9) id += Math.floor(r() * 10);
      if (!passesIdCheck(id)) return id;
    }
  };

  // Persons: 10 people. One has no age (NULL), one has no cheque at all.
  const persons = [];
  for (let i = 0; i < 10; i++) {
    const [f, l] = name();
    persons.push({ PersonID: fakeId(i < 4 ? "0" : String(1 + Math.floor(r() * 3))), PersonFirstName: f, PersonLastName: l, PersonAge: i === 6 ? null : 22 + Math.floor(r() * 40), PersonVillage: VILLAGES[i % VILLAGES.length] });
  }

  // business: 30 owners. Two businesses have no cheque at all.
  const business = [];
  let code = 1;
  for (const [kind, n] of BUSINESS_PER_KIND) for (let i = 0; i < n; i++) { const [f, l] = name(); business.push({ businessCode: code++, nameOwner: f + " " + l, kindCode: kind }); }
  const order = business.map((_, i) => i).sort((a, b) => ((a * 11 + 7) % business.length) - ((b * 11 + 7) % business.length));
  const shuffled = order.map((i, at) => ({ ...business[i], businessCode: at + 1 }));

  // cheque: 220 cheques, 2023-01 … 2025-12. Each person writes from one or two banks; the last person writes none.
  const cheques = [];
  const writers = persons.slice(0, 9);
  const banksOf = writers.map((_, i) => [BANKS[[0, 1, 2, 3, 5][i % 5]][0], BANKS[[2, 5, 0, 1, 3][i % 5]][0]]);
  const book = writers.map((_, i) => 1333000 + i * 4100 + Math.floor(r() * 300));
  const payees = shuffled.slice(0, 28);   // the last two businesses get no cheque
  for (let n = 0; n < 220; n++) {
    const w = Math.min(writers.length - 1, Math.floor(Math.pow(r(), 1.6) * writers.length));   // some people write many more cheques
    const year = 2023 + Math.floor(r() * 3), month = 1 + Math.floor(r() * 12), day = pick([1, 5, 10, 10, 15, 15, 20, 20, 25, 28]);
    const date = year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
    book[w] += 1 + Math.floor(r() * 3);
    const noBank = n % 37 === 5;                                    // a few cheques were recorded without their bank
    const unpaid = date >= "2025-10-01" ? r() < 0.6 : r() < 0.05;   // the newest cheques are often not repaid yet
    cheques.push({
      chequeCode: String(book[w]), chequeDate: date, chequeAmount: pick(AMOUNTS), repay: unpaid ? 0 : 1,
      PersonID: writers[w].PersonID, businessCode: payees[Math.floor(Math.pow(r(), 1.4) * payees.length)].businessCode,
      bankCode: noBank ? null : banksOf[w][r() < 0.75 ? 0 : 1],
    });
  }
  cheques.sort((a, b) => (a.chequeDate < b.chequeDate ? -1 : a.chequeDate > b.chequeDate ? 1 : a.chequeCode < b.chequeCode ? -1 : 1));
  return {
    WorkKinds: WORK_KINDS.map(([kindCode, kindName]) => ({ kindCode, kindName })),
    Banks: BANKS.map(([bankCode, bankName, bankCity]) => ({ bankCode, bankName, bankCity })),
    Persons: persons,
    business: shuffled,
    cheque: cheques,
  };
}

const SCHEMA = `CREATE TABLE WorkKinds (
  kindCode INT PRIMARY KEY,
  kindName NVARCHAR(50) NOT NULL
);

CREATE TABLE Banks (
  bankCode INT PRIMARY KEY,
  bankName NVARCHAR(50) NOT NULL,
  bankCity NVARCHAR(50)
);

CREATE TABLE Persons (
  PersonID NVARCHAR(9) PRIMARY KEY,
  PersonFirstName NVARCHAR(50) NOT NULL,
  PersonLastName NVARCHAR(50) NOT NULL,
  PersonAge INT,
  PersonVillage NVARCHAR(50)
);

CREATE TABLE business (
  businessCode INT PRIMARY KEY,
  nameOwner NVARCHAR(50) NOT NULL,
  kindCode INT FOREIGN KEY REFERENCES WorkKinds(kindCode)
);

CREATE TABLE cheque (
  chequeCode NVARCHAR(10) PRIMARY KEY,
  chequeDate DATE NOT NULL,
  chequeAmount DECIMAL(10,2) NOT NULL,
  repay BIT NOT NULL,
  PersonID NVARCHAR(9) FOREIGN KEY REFERENCES Persons(PersonID),
  businessCode INT FOREIGN KEY REFERENCES business(businessCode),
  bankCode INT FOREIGN KEY REFERENCES Banks(bankCode)
);
`;

const lit = v => (v === null ? "NULL" : typeof v === "number" ? String(v) : /^[\x20-\x7e]*$/.test(v) ? "'" + v + "'" : "N'" + v + "'");

/** The whole database as a SQL Server script: the five CREATE TABLE statements, then the rows. */
export function buildScript() {
  const data = buildData();
  let sql = SCHEMA;
  for (const [table, rows] of Object.entries(data)) {
    const cols = Object.keys(rows[0]);
    sql += "\nINSERT INTO " + table + " (" + cols.join(", ") + ") VALUES\n" + rows.map(row => "  (" + cols.map(c => lit(row[c])).join(", ") + ")").join(",\n") + ";\n";
  }
  return sql;
}

export function render() {
  const script = buildScript();
  return `// WL — the training database «ChequeDB» of the SQL editor, as ONE SQL Server script (five tables, their keys, their rows).
//
// GENERATED by scripts/web-course/cheque-db.mjs (do not edit by hand: change the generator and re-run it). Every row is invented:
// see the generator's header. The SQL editor builds the database by RUNNING this script in the teaching engine.

export const CHEQUE_DB_SCRIPT = ${JSON.stringify(script).replace(/\\n/g, "\\n\" +\n  \"").replace(/ \+\n {2}""$/, "")};
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = render();
  const abs = join(ROOT, TARGET);
  const now = existsSync(abs) ? readFileSync(abs, "utf8") : null;
  if (process.argv.includes("--check")) {
    if (now !== text) { console.error("stale: " + TARGET); process.exit(1); }
    console.log("up to date");
  } else {
    mkdirSync(dirname(abs), { recursive: true });
    if (now !== text) writeFileSync(abs, text);
    console.log(TARGET + (now === text ? " unchanged" : " written") + " (" + Math.round(text.length / 1024) + " KB)");
  }
}
