// Phase F4-UI — the images of one question of the project exam form: the thumbnails of what the student attached, the
// button that attaches another one, and the one that removes one. An image has no public address: each thumbnail is read
// with the reader's session and shown from memory. On a read-only form (submitted, closed, archived) only the
// thumbnails remain. The teacher's review shows the same thumbnails, read with the teacher's session (ExamFormImageList).
import { useEffect, useRef, useState } from "react";
import { IconTrash, IconUpload } from "../../icons";
import { IMAGE_ACCEPT, prepareImageFile } from "./imageFile";
import { diagramStartLabel, startIds } from "./diagramStarts";
import type { ExamFormImageRef, ExamFormQuestion } from "./types";

/** Reads the bytes of one image by its id: the student's own read, or the teacher's read of one student's image. */
export type ExamFormImageReader = (imageId: string) => Promise<Blob>;

/** What the form page gives a question so it can take images. Absent while the class has image answers off. */
export type ExamFormImageTools = {
  /** The bytes of one attached image, read with the session. Its identity must be stable across renders. */
  read: ExamFormImageReader;
  add: (questionId: string, dataUrl: string) => Promise<void>;
  remove: (questionId: string, imageId: string) => Promise<void>;
  /** Asks the student before an image is removed; false keeps it. */
  confirmRemove: () => Promise<boolean>;
  /** DG19 — the template the teacher chose for this question («library.erd»), if any, and how to open the diagram editor on it. DG20:
   *  or several (a question asking for two diagrams), in the teacher's order. */
  diagramStartOf?: (questionId: string) => string | readonly string[] | undefined;
  drawDiagram?: (questionId: string, templateId: string) => void;
};

type Props = { question: ExamFormQuestion; images: ExamFormImageRef[]; disabled: boolean; tools: ExamFormImageTools };

/** «نظام مدرسة» of «school.erd» (the project part of a template's name). */
const TEMPLATE_PROJECT_OF = (id: string) => diagramStartLabel(id).split(" — ")[0];

const messageOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

function requirement(min: number, max: number): string {
  if (min > 0 && min === max) return min === 1 ? "المطلوب صورة واحدة." : "المطلوب " + min + " صور.";
  if (min > 0) return "المطلوب " + (min === 1 ? "صورة واحدة" : min + " صور") + " على الأقل، وحتى " + max + ".";
  return max === 1 ? "يمكن إرفاق صورة واحدة." : "يمكن إرفاق حتى " + max + " صور.";
}

// One attached image, read with the session. `large` shows it at the width of the question instead of a thumbnail.
function Thumbnail({ image, index, read }: { image: ExamFormImageRef; index: number; read: ExamFormImageReader }) {
  const [shown, setShown] = useState<{ id: string; address: string } | null>(null);
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [large, setLarge] = useState(false);
  useEffect(() => {
    let alive = true, created = "";
    read(image.id)
      .then(blob => {
        if (!alive) return;
        created = URL.createObjectURL(blob);
        setShown({ id: image.id, address: created });
        setFailed("");
      })
      .catch(() => { if (alive) setFailed(image.id); });
    return () => { alive = false; if (created) URL.revokeObjectURL(created); };
  }, [read, image.id, attempt]);

  const number = index + 1;
  if (shown && shown.id === image.id) {
    return (
      <button type="button" className={"eb-sp-form-image-view" + (large ? " is-large" : "")} aria-expanded={large}
        aria-label={(large ? "تصغير الصورة " : "تكبير الصورة ") + number} onClick={() => setLarge(v => !v)}>
        <img src={shown.address} alt={"الصورة " + number + " المرفقة"} width={image.width} height={image.height} />
      </button>
    );
  }
  if (failed === image.id) {
    return (
      <span className="eb-sp-form-image-wait">
        تعذر عرض الصورة <span dir="ltr">{number}</span>.{" "}
        <button type="button" className="eb-button is-small is-quiet" onClick={() => { setFailed(""); setAttempt(n => n + 1); }}>إعادة المحاولة</button>
      </span>
    );
  }
  return <span className="eb-sp-form-image-wait" role="status">جارٍ تحميل الصورة <span dir="ltr">{number}</span>...</span>;
}

/** The attached images of one question, to look at only: the teacher's review of a student's form. */
export function ExamFormImageList({ images, read }: { images: ExamFormImageRef[]; read: ExamFormImageReader }) {
  return (
    <ul className="eb-sp-form-images-list" data-testid="exam-form-image-list">
      {images.map((image, index) => <li key={image.id} className="eb-sp-form-image"><Thumbnail image={image} index={index} read={read} /></li>)}
    </ul>
  );
}

export default function ExamFormImages({ question, images, disabled, tools }: Props) {
  const min = question.images?.min ?? 0, max = question.images?.max ?? 0;
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const input = useRef<HTMLInputElement | null>(null);
  const room = Math.max(0, max - images.length);

  async function attach(picked: File[]) {
    setError(""); setNote("");
    const files = picked.slice(0, room);
    if (!files.length) return;
    if (picked.length > files.length) setNote("أُرفق من الصور المختارة ما يسعه السؤال فقط (" + files.length + ").");
    try {
      for (let i = 0; i < files.length; i += 1) {
        setBusy(files.length > 1 ? "جارٍ رفع الصورة " + (i + 1) + " من " + files.length + "..." : "جارٍ رفع الصورة...");
        await tools.add(question.questionId, await prepareImageFile(files[i]));
      }
    } catch (e) {
      setError(messageOf(e, "تعذر رفع الصورة."));
    } finally {
      setBusy("");
      if (input.current) input.current.value = "";
    }
  }
  async function remove(image: ExamFormImageRef) {
    setError(""); setNote("");
    if (!(await tools.confirmRemove())) return;
    try {
      setBusy("جارٍ حذف الصورة...");
      await tools.remove(question.questionId, image.id);
    } catch (e) {
      setError(messageOf(e, "تعذر حذف الصورة."));
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="eb-sp-form-images" data-testid="exam-form-images">
      <p className="eb-sp-form-images-count">
        {images.length ? <>الصور المرفقة: <span dir="ltr">{images.length}</span> من <span dir="ltr">{max}</span>. </> : disabled ? "لم تُرفق صورة." : "لم تُرفق صورة بعد. "}
        {!disabled && requirement(min, max)}
      </p>
      {images.length > 0 && (
        <ul className="eb-sp-form-images-list">
          {images.map((image, index) => (
            <li key={image.id} className="eb-sp-form-image">
              <Thumbnail image={image} index={index} read={tools.read} />
              {!disabled && (
                <button type="button" className="eb-button is-small is-quiet" disabled={!!busy} aria-label={"حذف الصورة " + (index + 1)} onClick={() => void remove(image)}>
                  <IconTrash size={14} aria-hidden="true" />حذف
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && room > 0 && (
        <div className="eb-sp-form-images-add">
          <input ref={input} type="file" accept={IMAGE_ACCEPT} multiple={room > 1} className="eb-visually-hidden-input" tabIndex={-1} disabled={!!busy}
            aria-label="ملف الصورة" onChange={e => { const files = Array.from(e.target.files || []); if (files.length) void attach(files); }} />
          <button type="button" className="eb-button is-small" disabled={!!busy} onClick={() => input.current?.click()}>
            <IconUpload size={14} aria-hidden="true" />{images.length ? "إرفاق صورة أخرى" : "إرفاق صورة"}
          </button>
          <span className="eb-muted eb-sp-form-images-hint">JPEG أو PNG أو WebP.</span>
        </div>
      )}
      {(() => {
        // DG19 — the teacher chose a ready-made diagram for this question: draw it in the editor, from that template. DG20: one button
        // per template when the question asks for several diagrams.
        const starts = !disabled && room > 0 && tools.drawDiagram ? startIds(tools.diagramStartOf?.(question.questionId)).filter(id => diagramStartLabel(id)) : [];
        if (!starts.length) return null;
        const one = starts.length === 1;
        return (
          <div className="eb-sp-form-images-add" data-testid="exam-form-draw-diagram">
            {starts.map(id => (
              <button key={id} type="button" className="eb-button is-small" disabled={!!busy} onClick={() => tools.drawDiagram!(question.questionId, id)}
                data-testid={"exam-form-draw-" + question.questionId + "-" + id}>{one ? "ارسم في محرّر المخططات" : "ارسم: " + diagramStartLabel(id).split(" — ")[1]}</button>
            ))}
            <span className="eb-muted eb-sp-form-images-hint">
              {one ? <>يبدأ من نموذج اختاره معلمك: {diagramStartLabel(starts[0])}. ثم «أرفق بالاستمارة».</>
                : <>يبدأ كل مخطط من نموذج اختاره معلمك{new Set(starts.map(TEMPLATE_PROJECT_OF)).size === 1 ? " (" + TEMPLATE_PROJECT_OF(starts[0]) + ")" : ""}. ارسم كل واحد، ثم «أرفق بالاستمارة».</>}
            </span>
          </div>
        );
      })()}
      {busy && <p className="eb-muted eb-sp-form-images-state" role="status">{busy}</p>}
      {note && !busy && <p className="eb-muted eb-sp-form-images-state" role="status">{note}</p>}
      {error && <p className="eb-sp-form-missing-mark" role="alert">{error}</p>}
    </div>
  );
}
