// WL-B (docs/enterprise-883589-web-languages-plan.md §18) — a count written in Arabic with its noun in the right form: «صف واحد»,
// «صفّان», «3 صفوف», «11 صفًّا», «100 صفّ», «103 صفوف». Pure. (Zero is said by the caller: «لا صفوف», «لم يتغيّر أيّ صف».)
export type CountForms = Readonly<{ one: string; two: string; few: string; many: string; hundred: string }>;

export const ROWS: CountForms = Object.freeze({ one: "صف واحد", two: "صفّان", few: "صفوف", many: "صفًّا", hundred: "صفّ" });
export const ELEMENTS: CountForms = Object.freeze({ one: "عنصر واحد", two: "عنصران", few: "عناصر", many: "عنصرًا", hundred: "عنصر" });

export function countWord(n: number, forms: CountForms): string {
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  const r = n % 100;
  const noun = r >= 3 && r <= 10 ? forms.few : r >= 11 ? forms.many : forms.hundred;   // r 0, 1, 2 only from 100 on
  return n + " " + noun;
}
