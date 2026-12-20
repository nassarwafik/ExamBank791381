import { promptVisibility } from "./promptVisibility";

type Props = { text: string; disabled?: boolean; apply: (text: string) => void };

export default function PromptVisibilityAssist({ text, disabled, apply }: Props) {
  const advice = promptVisibility(text);
  if (!advice) return null;
  const next = advice.replacement;
  return (
    <div className="sb-hint rc-host-note">
      <p role="status">
        قد يختفي نص من السطر {advice.line} عند عرض السؤال للطالب بالنص العادي.
        ضع التعليمات قبل الجدول، وأبقِ الأمر أو الشرط في سطر واحد.
      </p>
      {next !== null && (
        <details>
          <summary>راجع الصياغة المقترحة قبل تطبيقها</summary>
          <pre dir="auto" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", unicodeBidi: "plaintext" }}>{next}</pre>
          <button type="button" className="sb-mini-btn" disabled={disabled} onClick={() => apply(next)}>
            تطبيق الصياغة على نص السؤال
          </button>
        </details>
      )}
    </div>
  );
}
