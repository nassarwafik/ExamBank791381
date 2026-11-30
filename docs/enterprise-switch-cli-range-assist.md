# CLI-R1 / CLI-R2 — `interface range`, «هل تقصد…؟», Tab and «?» in the switch and router CLI (networkTopology@2)

Status: implemented on branch `claude/kind-bardeen-vyrqv3`, baseline `0a0235e7`. Owner request (2026-11-30): configuring two ports
for VLAN 10 meant typing the same lines once per port, and the attempts `interface range fastethernet f0/1-2`,
`interface range fastethernet0/1-2` and `interface FastEthernet0/1-2` all ended in a generic syntax line. Asked for: (1) `interface
range` with every IOS spelling, (2) a checked «هل تقصد…؟» suggestion with «استخدمها», (3) Tab completion and context help with `?`.

## 1. Why a second grammar (the grading constraint)

A networkTopology@2 answer **is its action list**: the server re-plays every `switch.command` to grade it, to show the teacher's review
and in the book's server-judged labs («ابنِ الشبكة», `network-lab`). Stored answers contain `interface range …` lines today: the old
grammar refused them, and the lines after them configured the port selected **before**. Teaching the old lines a new meaning would
change the replayed state, and so the grade, of answers already submitted (and show a teacher a review the student never saw).

So the switch CLI gets a **second grammar, chosen per stored action**:

| Action | Grammar | Behaviour |
|---|---|---|
| `{ type: "switch.command", deviceId, command }` | 1 | **Frozen**: byte-for-byte the baseline (`src/net2SwitchGrammar1Freeze.test.ts` pins a SHA-256 of a corpus replay captured on `0a0235e7`, including the refused `interface range` lines). |
| `{ type: "switch.command", deviceId, command, grammar: 2 }` | 2 | `interface range` + suggestions. |

`normalizeNet2Action` (the one normalizer of the client, the server ingest, the grader and the review) accepts `grammar` only on a switch
line and only the value `2`; anything else stays `NET2_ACTION_INVALID`. Every line the switch terminal sends from now on carries
`grammar: 2` (`CliPanel`); content solutions, older answers, lab files and the teacher's stored sandboxes keep grammar 1. The router
CLI, networkCli@1 and networkTopology@1 are unchanged.

## 2. `interface range` (grammar 2)

* Spellings: `interface range f0/1-2`, `int range fa0/1 - 2`, `interface range FastEthernet0/1 - 2, GigabitEthernet0/1 - 2`,
  `int range f0/1-4, f0/10`, a single port. Up to five comma-separated parts; physical ports of the device only (an SVI, a port
  outside the inventory, a reversed range or leading zeros are refused with `% Invalid interface range: …` and change nothing).
* Prompt `Switch(config-if-range)#`; the terminal's mode label «وضع إعداد مجموعة منافذ (Interface range configuration)». The session
  keeps `mode: "interface"` plus `selectedRange` (navigation only, rebuilt by replay); `net2Modes` reports `interface-range`.
* The interface commands (`switchport …`, port security, `ip address`, `shutdown` …) run **on each port in order**, each on the state
  the previous port left. A port that refuses keeps its state and is named in the hint («طُبّق الأمر على 1 من 2 منافذ، ولم يُطبَّق على:
  Fa0/2»); when every port refuses, the line is `invalid`. Messages are printed once (`Creating vlan 30` once for three ports).
* Navigation, show and global commands behave as anywhere: another `interface`, `exit`, `end`, `vlan`, `hostname` leave the range;
  `show` / `do show` keep it.

## 3. «هل تقصد…؟» (grammar 2)

On an `unknown` or `invalid` line the engine tries a repair: each keyword-like word becomes its unique completion (`sw` → `switchport`)
or the one keyword one or two letters away (`swithcport`, `acess`, `vlna`); the interface argument drops a duplicated type word
(`fastethernet f0/1-2`) and becomes a range when it has `-` or `,` (`interface FastEthernet0/1-2` → `interface range f0/1-2`). Values
(numbers, names, passwords, addresses) are never changed. The repair is offered **only when it parses and would run in the current
mode**. It is a field of the result (`suggestion`), carried in the replayed transcript; it is never executed. «استخدمها» (on the latest
line only, never in a read-only card) just puts it on the input line.

## 4. Tab and «?» (view only)

`src/networkTopology2/switchCliAssist.ts` reads the switch CLI's own command table (`SWITCH2_COMMANDS`, grammar 2) for the session's
mode. Nothing is recorded, nothing reaches the server, and the 300-command budget is untouched.

* **Tab** completes the word being typed or the next one, and rewrites typed abbreviations to full keywords (`sh vtp st` →
  `show vtp status`) so a completed line always parses; when several words fit it completes their common part and lists them. On an
  empty line, or when there is nothing to complete, Tab moves focus as usual (no keyboard trap). Literal values are completed too
  (`switchport mode a` → `access`, `vtp mode s` → `server`, interface type words).
* **«?»** shows what may come next (IOS behaviour: the character is not typed): the next words, the command's syntax once its keywords
  are complete, or the mode's commands on an empty line. A phone keyboard that inserts `?` instead of sending a key event gets the same
  help.
* Two buttons under the input, «إكمال Tab» and «الخيارات ?», do the same for touch screens (44 px targets).
* The shared 18C / 20B terminal surface (`src/networkCli/CliTerminalSurface.tsx`) is frozen with networkCli@1 / networkTopology@1
  (`src/networkTopologyV1Freeze.20c.test.ts` pins its bytes), so the v2 switch and router terminals render
  `src/networkTopology2/Net2CliTerminal.tsx`: the same markup and classes, plus the optional help. Its styles are layout only
  (`net2.css`); every colour is the terminal's own `ncli-*` class (no new colour literal, `scripts/ux-color-inventory.test.mjs`).
  The host Command Prompt keeps the frozen surface.

## 5. Evidence

| Test | What it proves |
|---|---|
| `src/net2SwitchGrammar1Freeze.test.ts` | Grammar 1 replays byte-for-byte as on `0a0235e7` (four corpus sessions, SHA-256 of state, transcripts, prompts, modes). |
| `src/net2SwitchRange.cliR1.test.ts` | Range spellings and refusals, per-port execution and partial refusal, leaving the range, forwarding, help, the action contract, the **server grade** of a range answer (and grammar 1 scoring 0 on the same lines), suggestions offered only when they run, never executed. |
| `api/tests/learning-lab.test.js` (CLI-R1 case) | The book's server-judged network lab judges a grammar-2 range answer right, the same lines without the marker keep grammar 1, an unknown grammar is an invalid action. |
| `src/questionTypes/networkTopology2Cli.cliR1.test.tsx` | The exam card: lines stored with `grammar: 2`, the range prompt and label, Tab (focus kept / released), «?» by key, phone keyboard and button, «استخدمها», read-only card, router terminal unchanged. |

## 6. Not in CLI-R1

`interface range vlan …` (SVI ranges) and `macro` are refused; the parser still accepts only the abbreviations it accepted before (Tab
writes the full words instead). The router followed in CLI-R2 (§7).

## 7. CLI-R2 — the router (owner request 2026-11-30: «اضفها للراوتر»)

Status: implemented on branch `claude/kind-bardeen-vyrqv3`, baseline `b59a61ff` (CLI-R1 merged as #808, the capture-harness hotfix as
#809).

**The same constraint, one more place.** A router line is replayed by the exam grader (`net2RouterCli`) and, in the network lab, first by
the lab layer (`src/studentTools/netLabCli.ts`: serial WAN, static / RIP / OSPF / EIGRP routing, ACL, NAT / PAT, IPv6), which is also
compiled into the API: «ابنِ الشبكة» in lab mode is judged on the server with the lab's replay. So the router gets its own **second
grammar per stored action** (`{ type: "router.command", …, grammar: 2 }`), and the first grammar is frozen in **both** replays:
`src/net2RouterGrammar1Freeze.test.ts` pins a SHA-256 of an exam corpus and of a lab corpus (serial, routing, ACL, NAT, IPv6, refused
ranges, typos) captured on `b59a61ff` before any change. `normalizeNet2Action` accepts `grammar: 2` on switch and router lines only.

**Grammar 2 on the router:**
* `interface range g0/0-1`, `int range gi0/0 - 3`, `interface range GigabitEthernet0/0 - 1, g0/3` — physical ports g0/0–g0/3 only
  (sub-interfaces, serial ports and other slots are refused). Prompt `Router(config-if-range)#`.
* `ip address`, `no ip address`, `shutdown`, `no shutdown` run on each port in order; a port that refuses keeps its state and is named
  (one address on two ports: the second overlaps and is refused, as on IOS).
* In the lab, the lab's interface commands — `ip access-group`, `ip nat inside | outside`, `ipv6 address`, `ipv6 enable` — run on each
  port of the range the same way (`labRouterCommand` takes the action's grammar; grammar 1 never has a range).
* «هل تقصد…؟» from the exam router's table (typos, abbreviations, `interface GigabitEthernet0/0-1` → `interface range g0/0-1`),
  offered only when it parses and runs in the current mode. The lab's own commands get no suggestion (the exam table cannot check them).

**Shared code.** The range parser and the suggestion repair moved from the switch CLI to `src/net2CliCommon.ts` (shared build) and
take each CLI's port naming and checks; the switch's behaviour is unchanged (its freeze and CLI-R1 tests are green).

**Typing help.** `src/networkTopology2/cliAssist.ts` is the generic, view-only Tab / «?» engine with three instances: the switch, the
exam router, and the lab router (the exam router's table plus `LAB_ROUTER_SPECS`: `ip route`, `router rip | ospf | eigrp`, `access-list`,
`ip nat inside source`, `ipv6 unicast-routing | route`, `interface serial…`, the interface commands, the `(config-router)#` mode's
`network` / `version` / `no auto-summary` / `default-information originate` / `router-id` / `passive-interface`, and the lab's show
commands). The lab tool passes `labCommands` only outside an exercise's plain mode; the panel recognises `(config-router)#` from the
prompt. The router footnote now reads «… و `interface range`؛ `Tab` يكمل الأمر و `?` يعرض الخيارات».

| Test | What it proves |
|---|---|
| `src/net2RouterGrammar1Freeze.test.ts` | Router grammar 1 replays byte-for-byte as on `b59a61ff`, in the exam replay and in the lab replay. |
| `src/net2RouterRange.cliR2.test.ts` | Router range spellings and refusals, overlap on a range, leaving the range, help, the **server grade** (and grammar 1 scoring 0), the action contract, suggestions; the lab: NAT / ACL / `no shutdown` on each port, an IPv6 overlap refused on one port, the lab's own lines unchanged, lab grammar 1 without a range. |
| `api/tests/learning-network-build.test.js` (CLI-R2 case) | The server's lab-mode judge (m30) replays router grammar 2: a range `shutdown` breaks the ping goal; the same lines in grammar 1 do not. |
| `src/questionTypes/networkTopology2RouterCli.cliR2.test.tsx` | Exam card and network lab: grammar 2 stored, range prompt and label, Tab, «?», suggestion with «استخدمها»; the lab's `router ospf`, `(config-router)#` help and a NAT range line. |
