// BGB3 (docs/enterprise-bagrut-exam-books.md §12) — «جرّب في المختبر»: a build-the-network exercise beside an exam question.
//
// The student rebuilds the exam's network in the book's network lab, at the exam's own addresses, types the commands the question asks
// for, and «تحقّق من شبكتي» sends the network to the server, which replays it with the lab's own engine and marks every goal ✓ / ✕
// (`simulation` / `network-build` v1, docs/enterprise-network-build-exercises.md). Goals judge behaviour, not typing: a route must
// really be in the routing table, a ping must really arrive or really be stopped.
//
// These are the .mjs twins of src/learning/content/networkBuildAuthoring.ts (data only): the devices carry the builder's own ids and
// labels (pc1 → PC1, r2 → R2), so the student's network and the authored solution name the same devices. Every solution is proven by
// src/learning/lab/networkBuild.contract.test.ts (the empty network earns no goal, the solution reaches every goal).
import { plain } from "./dsl.mjs";

/** A device with the builder's own naming: id `sw2` → label `SW2`. */
export const dev = (id, kind, x, y) => ({ id, kind, label: id.replace(/\d+$/, "").toUpperCase() + id.match(/\d+$/)[0], x, y });
export const cable = (n, a, ap, b, bp) => ({ id: "l" + n, a: { deviceId: a, port: ap }, b: { deviceId: b, port: bp } });
export const net = (devices, links) => ({ v: 2, devices, links });
export const routerCli = (deviceId, lines) => lines.map(command => ({ type: "router.command", deviceId, command }));
export const switchCli = (deviceId, lines) => lines.map(command => ({ type: "switch.command", deviceId, command }));
/** A host's static address. NOTE: the argument order differs from the TypeScript twin's `ip()` (there: gateway, dns, adapter). */
export const ip = (deviceId, address, gateway = "", mask = "255.255.255.0") => ({ type: "host.setStatic", deviceId, adapter: "eth0", address, mask, gateway, dns: "" });
export const ENTER = ["enable", "configure terminal"];
/** The lines that give a router interface its address and bring it up. */
export const iface = (name, address, mask, extra = []) => ["interface " + name, "ip address " + address + " " + mask, ...extra, "no shutdown", "exit"];

// ── goals (each one is a line the student sees, then ✓ / ✕) ─────────────────────────────────────────────────────────────
export const linkGoal = (id, label, a, b) => ({ id, label: plain(label), kind: "build.link", a, b });
/** Plain mode: one host reaches another (by device id). */
export const reachGoal = (id, label, source, destination, value = true) => ({ id, label: plain(label), weight: 1, kind: "reachability", source, destination, value });
/** Lab mode: a two-way exchange from a device to an IPv4 address, through routes and ACLs. */
export const labReach = (id, label, source, destination, value = true) => ({ id, label: plain(label), kind: "lab.reach", source, destination, value });
/** Lab mode: the router's routing table holds the network, learned that way (S static, O OSPF, R RIP, D EIGRP), and — with `via` —
 *  through that next hop (an IPv4 address: a neighbour's address on the shared link). */
export const labRoute = (id, label, deviceId, network, code, via) => ({ id, label: plain(label), kind: "lab.route", deviceId, network, code, ...(via ? { via } : {}) });
export const check = (id, label, kind, fields) => ({ id, label: plain(label), weight: 1, kind, ...fields });

/**
 * One exercise. `lab: true` runs it in the full lab (serial links, static / OSPF routing, ACLs, NAT); without it, the plain builder
 * (switches, VLANs, Trunk, Router-on-a-Stick, DHCP). `kinds`: the devices the builder offers. The goals are the checks' labels.
 */
const FALLBACK = "تمرين بناء شبكة في مختبر الشبكات: ابنِ شبكة السؤال، واكتب الأوامر التي يطلبها، ثم اضغط «تحقّق من شبكتي».";
export const BUILD = e => {
  for (const k of ["title", "description", "intro", "explanation"]) if (typeof e[k] !== "string" || !e[k].trim()) throw new Error("BGB3: an exercise needs its " + k);
  if (e.fallback !== undefined) throw new Error("BGB3: the fallback text is fixed (no solution commands in the served body): " + e.title);
  if (!Array.isArray(e.hints) || !e.hints.length || !e.hints.every(h => typeof h === "string" && h.trim())) throw new Error("BGB3: an exercise needs its hints: " + e.title);
  if (!Array.isArray(e.kinds) || !e.kinds.length) throw new Error("BGB3: an exercise needs the device kinds it offers: " + e.title);
  if (!Array.isArray(e.checks) || e.checks.length < 2) throw new Error("BGB3: an exercise needs its goals: " + e.title);
  if (!e.solution?.config || !Array.isArray(e.solution.actions)) throw new Error("BGB3: an exercise needs its solution network: " + e.title);
  // the served goal ids are opaque, g1 … gN (review RF4: an id such as `blocked`, `errdis` or `trunk` sat in the public JSON and spelled
  // the verdict its neutral label hides); the authored ids stay the source's names, mapped by `goalIds` (not enumerable, never served)
  // for the near-miss proofs
  if (e.waitAlso !== undefined && (!Array.isArray(e.waitAlso) || !e.waitAlso.every(r => typeof r === "string"))) throw new Error("BGB3: waitAlso lists pages: " + e.title);
  const goalIds = Object.fromEntries(e.checks.map((c, i) => [c.id, "g" + (i + 1)]));
  if (Object.keys(goalIds).length !== e.checks.length) throw new Error("BGB3: two goals share an id: " + e.title);
  const checks = e.checks.map(c => ({ ...c, id: goalIds[c.id] }));
  return Object.defineProperty({
    type: "simulation", origin: "teacher-enrichment", simulationType: "network-build", version: 1,
    // checked by the server, never counted (review RF1): as study activities inside the nine modules they would raise each module's
    // eligible count, and a student who already finished a module would lose points without doing anything. Counting them (in the
    // modules, or as a separate module like «ابنِ الشبكة») is the owner's product decision (§12.5).
    studyEligible: false,
    // the exercise follows its page's exam question and would give it away (its hints, its explanation, a network that passes):
    // the server judges a student's check only after the page's questions are answered (review RF3, §12.7) — and those of the
    // earlier pages of its lesson, which the course builder lists as `afterPages` (review RF4, §12.8)
    afterQuestions: true,
    // Review Fix 5 — a later page or another lesson of the same exam whose answer its hints must give (never served: the builder
    // resolves it into `afterPages`, §12.9)
    ...(e.waitAlso ? { _waitAlso: e.waitAlso } : {}),
    title: plain(e.title), description: plain(e.description),
    capabilities: { fullscreen: true, reset: true, interactive: true },
    // the served body's fallback (shown when the lab cannot open): never the solution's commands — they are the answers of the
    // page's own questions (§12.2)
    fallback: { text: FALLBACK },
    config: {
      task: { intro: plain(e.intro), goals: checks.map(c => ({ id: c.id, label: c.label })), kinds: e.kinds, ...(e.lab ? { lab: true } : {}) },
      checks,
      feedback: {
        correctFeedback: "ممتاز! بنيت شبكة السؤال وبرمجتها بنفسك، وهي تعمل كما في الامتحان.",
        incorrectFeedback: "شبكتك لا تحقّق كل الأهداف بعد. انظر إلى الأهداف المعلّمة بـ ✕.",
        hints: e.hints.map(plain), explanation: plain(e.explanation),
      },
      solution: e.solution,
    },
  }, "goalIds", { value: goalIds, enumerable: false });
};
