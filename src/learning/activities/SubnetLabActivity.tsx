import { useMemo, useState } from "react";
import type { LearningActivityProps } from "./engine";
import { binary, exercise, ipv4, isWhole, maskOf, mistakeOf, parseIpv4, parsePrefix, subnetOf, type Subnet, type SubnetAnswer } from "./subnetMath";
import "./netLab.css";

/**
 * NET4 (docs/enterprise-net4-simulators.md) — `simulation / subnet-lab / v1`, «مختبر الشبكات الفرعية»: an address and a mask, solved one
 * step at a time with the reason of each step, then a challenge with new numbers whose feedback names the mistake. Local practice: the
 * numbers are made on the device, nothing is stored, sent or marked. `config`: { ip, prefix, prefixes, wildcard } — the ready example, the
 * prefixes of the challenge, and `wildcard: false` for a page that comes before the wildcard mask is taught (its step is then left out).
 */
const ASK: [SubnetAnswer, string][] = [["network", "عنوان الشبكة"], ["first", "أول عنوان لجهاز"], ["last", "آخر عنوان لجهاز"], ["broadcast", "عنوان البث"], ["hosts", "عدد الأجهزة الممكن"]];
const L = ({ children }: { children: string | number }) => <code dir="ltr" className="netlab-code">{children}</code>;

function readConfig(config: unknown) {
  const c = (config ?? {}) as Record<string, unknown>;
  const ok = (p: unknown): p is number => Number.isInteger(p) && (p as number) >= 8 && (p as number) <= 30;
  const ip = typeof c.ip === "string" && parseIpv4(c.ip) !== null ? c.ip : "192.168.1.70";
  const prefixes = Array.isArray(c.prefixes) ? c.prefixes.filter(ok) : [];
  return { ip, prefix: ok(c.prefix) ? c.prefix : 26, prefixes: prefixes.length ? prefixes : [24, 25, 26, 27, 28], wildcard: c.wildcard !== false };
}

export default function SubnetLabActivity({ block, commands, emit }: LearningActivityProps) {
  const cfg = useMemo(() => readConfig(block.config), [block.config]);
  const [tab, setTab] = useState<"solve" | "try">("solve");
  return (
    <div className="netlab" dir="rtl">
      <div className="netlab-row" role="group" aria-label="اختر العمل">
        <button type="button" className="learning-trace-btn" aria-pressed={tab === "solve"} onClick={() => setTab("solve")}>احسب معي</button>
        <button type="button" className="learning-trace-btn" aria-pressed={tab === "try"} onClick={() => setTab("try")}>جرّب وحدك</button>
      </div>
      {tab === "solve"
        ? <Solve key={"s" + commands.reset} cfg={cfg} onStep={n => emit({ type: "interaction", activityId: block.id, name: "subnet-step", detail: { step: n } })} />
        : <Try key={"t" + commands.reset} prefixes={cfg.prefixes} wildcard={cfg.wildcard} onCheck={ok => emit({ type: "interaction", activityId: block.id, name: "subnet-check", detail: { correct: ok } })} />}
    </div>
  );
}

function Solve({ cfg, onStep }: { cfg: ReturnType<typeof readConfig>; onStep: (n: number) => void }) {
  const [ipText, setIp] = useState(cfg.ip), [maskText, setMask] = useState("/" + cfg.prefix), [shown, setShown] = useState(0);
  const ip = parseIpv4(ipText), prefix = parsePrefix(maskText);
  const usable = prefix !== null && prefix >= 8 && prefix <= 30;
  const s = ip !== null && usable ? subnetOf(ip, prefix) : null;
  const steps = s && ip !== null ? explain(s, ip, cfg.wildcard) : [];
  const show = (n: number) => { setShown(n); onStep(n); };
  return (
    <>
      <div className="netlab-row">
        <label className="netlab-field">عنوان IP<input dir="ltr" inputMode="decimal" autoComplete="off" spellCheck={false} value={ipText} aria-invalid={ip === null} onChange={e => { setIp(e.target.value); setShown(0); }} /></label>
        <label className="netlab-field">القناع أو طول البادئة<input dir="ltr" autoComplete="off" spellCheck={false} value={maskText} aria-invalid={!usable} onChange={e => { setMask(e.target.value); setShown(0); }} /></label>
      </div>
      {!s && <p className="learning-trace-said is-wrong" role="alert">{ip === null ? "اكتب عنوان IPv4 صحيحًا: أربعة أعداد بين 0 و255 تفصل بينها نقاط." : "اكتب بادئة بين ‎/8 و‎/30 أو قناعًا صحيحًا مثل 255.255.255.192."}</p>}
      {s && (
        <>
          <ol className="netlab-solve" aria-live="polite">{steps.slice(0, shown).map((x, i) => <li key={i}><strong>{x.title}</strong><div>{x.body}</div></li>)}</ol>
          <div className="netlab-row">
            <button type="button" className="learning-trace-btn is-next" disabled={shown >= steps.length} onClick={() => show(shown + 1)}>{shown ? "الخطوة التالية" : "ابدأ الحل"}</button>
            <button type="button" className="learning-trace-btn" disabled={shown >= steps.length} onClick={() => show(steps.length)}>اعرض الحل كاملًا</button>
            <button type="button" className="learning-trace-btn" disabled={!shown} onClick={() => show(0)}>من البداية</button>
            <span className="learning-trace-counter">{shown} من {steps.length}</span>
          </div>
        </>
      )}
    </>
  );
}

function explain(s: Subnet, ip: number, wildcard: boolean) {
  const whole = isWhole(s.prefix);   // a mask of 255 and 0 only: no jump to count
  const o = s.octet, value = Number(s.ip.split(".")[o]), start = Number(s.network.split(".")[o]), hostBits = 32 - s.prefix, maskOctet = Number(s.mask.split(".")[o]);
  const order = ["الأول", "الثاني", "الثالث", "الرابع"][o];
  return [
    { title: "القناع", body: <>البادئة <L>{"/" + s.prefix}</L> تعني أن عدد بِتّات الشبكة {s.prefix} وعدد بِتّات الأجهزة {hostBits}. القناع <L>{s.mask}</L>.</> },
    whole
      ? { title: "اقرأ القناع", body: <>القناع هنا 255 أو 0 فقط. القسم الذي تحته 255 يبقى كما هو، والقسم الذي تحته 0 يصبح 0 في عنوان الشبكة و255 في عنوان البث.</> }
      : { title: "القسم المهمّ", body: <>هو القسم {order}، وقيمة القناع فيه <L>{maskOctet}</L>. القفزة بين الشبكات: <L>{`256 - ${maskOctet} = ${s.block}`}</L>.</> },
    { title: "عنوان الشبكة", body: <>{whole
      ? <>نبقي أول {s.prefix === 8 ? "قسم" : s.prefix === 16 ? "قسمين" : "ثلاثة أقسام"} من العنوان، ونكتب 0 في الباقي: <L>{s.network}</L>.</>
      : <>في القسم {order} القيمة <L>{value}</L>. أكبر مضاعف للعدد {s.block} لا يزيد عنها هو <L>{start}</L>، والأقسام التي بعده أصفار: <L>{s.network}</L>.</>}
      <div className="netlab-scroll" dir="ltr" role="region" aria-label="الحساب بالثنائي" tabIndex={0}><table className="netlab-table" dir="ltr"><tbody>
        {[["IP", ip], ["Mask", maskOf(s.prefix)], ["AND", parseIpv4(s.network)!]].map(([name, n]) => <tr key={name}><th scope="row">{name}</th><td>{ipv4(n as number).split(".").map(x => binary(Number(x))).join(".")}</td></tr>)}
      </tbody></table></div></> },
    { title: "عنوان البث", body: whole
      ? <>نكتب 255 في كل قسم تحته 0: <L>{s.broadcast}</L>.</>
      : s.next ? <>الشبكة التالية تبدأ من <L>{s.next}</L>. العنوان الذي قبلها هو عنوان البث: <L>{s.broadcast}</L>.</> : <>هذه آخر شبكة في IPv4. نملأ بِتّات الأجهزة بـ 1 فنحصل على عنوان البث: <L>{s.broadcast}</L>.</> },
    { title: "عناوين الأجهزة", body: <>من <L>{s.first}</L> إلى <L>{s.last}</L>: كل ما بين عنوان الشبكة وعنوان البث.</> },
    { title: "عدد الأجهزة", body: <><L>{`2^${hostBits} - 2 = ${s.hosts}`}</L>. نطرح عنوان الشبكة وعنوان البث.</> },
    ...(wildcard ? [{ title: "القناع المعكوس (Wildcard)", body: <><L>{`255.255.255.255 - ${s.mask} = ${s.wildcard}`}</L>. نستعمله في OSPF وفي ACL.</> }] : []),
  ];
}

function Try({ prefixes, wildcard, onCheck }: { prefixes: readonly number[]; wildcard: boolean; onCheck: (ok: boolean) => void }) {
  const [task, setTask] = useState(() => exercise(prefixes, Math.random));
  const [said, setSaid] = useState<Partial<Record<SubnetAnswer, string>>>({});
  const [checked, setChecked] = useState(false);
  const [open, setOpen] = useState(false);
  const s = subnetOf(task.ip, task.prefix);
  const right = (k: SubnetAnswer) => { const v = (said[k] ?? "").trim(); return k === "hosts" ? /^\d+$/.test(v) && Number(v) === s.hosts : parseIpv4(v) !== null && ipv4(parseIpv4(v)!) === s[k]; };
  const score = ASK.filter(([k]) => right(k)).length;
  const fresh = () => { setTask(exercise(prefixes, Math.random)); setSaid({}); setChecked(false); setOpen(false); };
  return (
    <>
      <p className="learning-trace-note">الجهاز عنوانه <L>{s.ip}</L> وبادئته <L>{"/" + s.prefix}</L>. احسب:</p>
      <div className="netlab-answers">
        {ASK.map(([k, name]) => {
          const v = (said[k] ?? "").trim(), ok = right(k);
          return (
            <div key={k}>
              <label className="netlab-field">{name}<input dir="ltr" inputMode="decimal" autoComplete="off" spellCheck={false} value={said[k] ?? ""} onChange={e => { setSaid({ ...said, [k]: e.target.value }); setChecked(false); }} /></label>
              {checked && v && <p className={"learning-trace-said " + (ok ? "is-right" : "is-wrong")}>{ok ? "✓ صحيح" : <>✕ {mistakeOf(s, k, v) ?? (k === "hosts" ? <>احسبه من بِتّات الأجهزة: عددها <L>{`32 − ${s.prefix} = ${32 - s.prefix}`}</L>. ارفع 2 إلى هذا العدد ثم اطرح 2، واكتب الناتج بالأرقام فقط.</> : isWhole(s.prefix) ? "راجع القناع: القسم الذي تحته 255 يبقى كما هو." : "راجع القفزة بين الشبكات: " + s.block + " في القسم " + (s.octet + 1) + ".")}</>}</p>}
            </div>
          );
        })}
      </div>
      <div className="netlab-row">
        <button type="button" className="learning-trace-btn is-next" disabled={!ASK.some(([k]) => said[k]?.trim())} onClick={() => { setChecked(true); onCheck(score === ASK.length); }}>تحقّق</button>
        <button type="button" className="learning-trace-btn" disabled={!checked && !open} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "أخفِ الحل" : "أرِني الحل"}</button>
        <button type="button" className="learning-trace-btn" onClick={fresh}>أعداد جديدة</button>
      </div>
      <p role="status" className="learning-trace-counter">{checked ? `${score} من ${ASK.length} صحيحة` : ""}</p>
      {open && <ol className="netlab-solve">{explain(s, task.ip, wildcard).map((x, i) => <li key={i}><strong>{x.title}</strong><div>{x.body}</div></li>)}</ol>}
    </>
  );
}
