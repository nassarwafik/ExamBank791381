import { useEffect, useRef, useState } from "react";
import { previewSchemeRepair, saveScheme } from "./gradebookApi";
import type { GbSchemeRepair } from "./gradebookApi";

// Mounted only for the selected class, keyed by classId. An old response
// must never refresh the next class or offer a save under another class.
export default function SchemeRepair({ token, classId, onSaved }: { token: string; classId: string; onSaved: () => void }) {
  const [preview, setPreview] = useState<GbSchemeRepair | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function review() {
    setError("");
    setBusy(true);
    try {
      const result = await previewSchemeRepair(token, classId);
      if (result.classId !== classId || !result.etag || !result.changes?.length ||
          !result.changes.every(change => result.scheme?.categories?.[change.index]?.title)) {
        throw new Error("تغيّر المخطط. أعد تحميل سجل العلامات.");
      }
      if (active.current) setPreview(result);
    } catch (e) {
      if (active.current) setError(e instanceof Error ? e.message : "تعذّرت معاينة الإصلاح.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  async function apply() {
    if (busy || !preview || preview.classId !== classId) return;
    setBusy(true);
    try {
      await saveScheme(token, classId, preview.etag, preview.scheme);
      if (active.current) onSaved();
    } catch (e) {
      if (active.current) {
        setPreview(null);
        setError(e instanceof Error ? e.message : "تعذّر حفظ المخطط.");
        setBusy(false);
      }
    }
  }

  return (
    <div>
      {error && <p role="alert">{error}</p>}
      {preview ? (
        <>
          <p>سيُعطى كل قسم مكرّر معرّفًا مستقلًا. تبقى الأوزان والعلامات المدخلة كما هي، ويُعاد حساب النتائج بعد الحفظ.</p>
          <ul>{preview.changes.map(({ index }) => {
            const category = preview.scheme.categories[index];
            return <li key={index}>القسم {index + 1} — {category.title} ({category.weight}%)</li>;
          })}</ul>
          <button type="button" className="eb-button is-primary is-small" disabled={busy} onClick={() => void apply()}>حفظ إصلاح المعرّفات</button>
          <button type="button" className="eb-button is-small" disabled={busy} onClick={() => setPreview(null)}>إلغاء</button>
        </>
      ) : (
        <button type="button" className="eb-button is-small" disabled={busy} onClick={() => void review()}>معاينة إصلاح المعرّفات</button>
      )}
    </div>
  );
}
