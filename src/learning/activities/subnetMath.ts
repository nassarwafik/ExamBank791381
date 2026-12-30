// NET4 — the arithmetic of «مختبر الشبكات الفرعية» (IPv4 only; the lab accepts /8 to /30). For /31 and /32 `first`, `last` and `hosts` mean nothing: the caller refuses them. Pure.

export type SubnetAnswer = "network" | "broadcast" | "first" | "last" | "hosts";
export interface Subnet { ip: string; prefix: number; mask: string; wildcard: string; network: string; broadcast: string; first: string; last: string; hosts: number; next: string | null; /** the octet the mask cuts (0–3) and its step */ octet: number; block: number }

/** What was typed or pasted, without spaces around it and without the invisible direction marks a copy from the page may carry. */
const plain = (text: string): string => text.replace(/\p{Cf}/gu, "").trim();
/** A dotted address as a number, or null. Leading zeros («010») are refused: devices read them differently. */
export function parseIpv4(text: string): number | null {
  const parts = plain(text).split(".");
  if (parts.length !== 4 || !parts.every(p => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)) return null;
  return parts.reduce((n, p) => n * 256 + Number(p), 0);
}
export const ipv4 = (n: number): string => [24, 16, 8, 0].map(s => Math.floor(n / 2 ** s) % 256).join(".");
export const binary = (octet: number): string => octet.toString(2).padStart(8, "0");
export const maskOf = (prefix: number): number => 2 ** 32 - 2 ** (32 - prefix);

/** A prefix that cuts between two octets (/8, /16, /24): its mask is made of 255 and 0 only. */
export const isWhole = (prefix: number): boolean => prefix % 8 === 0;

/** «/26», «26» or «255.255.255.192» as a prefix length, or null. */
export function parsePrefix(text: string): number | null {
  const bare = plain(text).replace(/^\//, "");
  if (/^\d{1,2}$/.test(bare)) return Number(bare) <= 32 ? Number(bare) : null;
  const mask = parseIpv4(bare);
  if (mask === null) return null;
  for (let p = 0; p <= 32; p++) if (maskOf(p) === mask) return p;
  return null;
}

export function subnetOf(ip: number, prefix: number): Subnet {
  const size = 2 ** (32 - prefix), network = ip - (ip % size), broadcast = network + size - 1, mask = maskOf(prefix);
  const octet = Math.max(0, Math.ceil(prefix / 8) - 1);
  return {
    ip: ipv4(ip), prefix, mask: ipv4(mask), wildcard: ipv4(size - 1), network: ipv4(network), broadcast: ipv4(broadcast), first: ipv4(network + 1), last: ipv4(broadcast - 1),
    hosts: size - 2, next: broadcast + 1 < 2 ** 32 ? ipv4(broadcast + 1) : null, octet, block: 256 - (Math.floor(mask / 2 ** (24 - 8 * octet)) % 256),
  };
}

/** What a wrong answer looks like, so the learner reads WHY and not only «wrong». Null when no known mistake matches. */
export function mistakeOf(s: Subnet, asked: SubnetAnswer, said: string): string | null {
  if (asked === "hosts") {
    const n = Number(plain(said));
    if (n === s.hosts + 2) return "هذا عدد كل العناوين. اطرح 2: عنوان الشبكة وعنوان البث لا يُعطيان لجهاز.";
    if (n === s.hosts + 1) return "اطرح عنوانين لا عنوانًا واحدًا: عنوان الشبكة وعنوان البث.";
    if (n === 2 ** s.prefix || (s.prefix % 8 !== 0 && n === 2 ** (s.prefix % 8))) return "هذا حساب من بِتّات الشبكة. عدد الأجهزة يُحسب من بِتّات الأجهزة: 32 ناقص طول البادئة.";
    return null;
  }
  const n = parseIpv4(said);
  if (n === null) return "هذا ليس عنوان IPv4 صحيحًا: أربعة أعداد بين 0 و255 تفصل بينها نقاط.";
  const text = ipv4(n);
  const names: Record<string, string> = { [s.broadcast]: "عنوان البث (Broadcast)", [s.network]: "عنوان الشبكة", [s.first]: "أول عنوان لجهاز", [s.last]: "آخر عنوان لجهاز" };
  if (names[text]) return `هذا ${names[text]}، وليس المطلوب.`;
  if (text === s.next) return asked === "broadcast" ? "هذا عنوان الشبكة التالية. تراجع عنوانًا واحدًا لتصل إلى عنوان البث." : "هذا عنوان الشبكة التالية، خارج شبكة هذا الجهاز.";
  if (s.prefix !== 24 && (n % 256 === 0 || n % 256 === 255)) return isWhole(s.prefix)
    ? `القناع هنا ليس ‎/24. الأقسام التي تحتها 0 في القناع ${s.mask} تصبح كلها 0 في عنوان الشبكة و255 في عنوان البث.`
    : `القناع هنا ليس ‎/24: الشبكات تقفز في القسم ${s.octet + 1} بمقدار ${s.block}.`;
  return null;
}

/** The next exercise: a private address and one of the page's prefixes, never the network or the broadcast address itself. */
export function exercise(prefixes: readonly number[], random: () => number): { ip: number; prefix: number } {
  const pick = (n: number) => Math.min(n - 1, Math.floor(random() * n));
  const prefix = prefixes[pick(prefixes.length)], size = 2 ** (32 - prefix);
  const base = [[192, 168, pick(256), pick(256)], [172, 16 + pick(16), pick(256), pick(256)], [10, pick(256), pick(256), pick(256)]][prefix >= 24 ? 0 : prefix >= 16 ? 1 : 2];
  const at = base.reduce((n, o) => n * 256 + o, 0), network = at - (at % size);
  return { ip: network + 1 + pick(size - 2), prefix };
}
