import { useCallback, useState, type ReactNode } from "react";
import Dialog from "../ui/Dialog";
import { SecondFactorCancelled, needsSecondFactor } from "./bagrutApi";
import { SecondFactorCode } from "./BagrutSecondFactor";

// BGR5 — «بجروتي+»: a sensitive action (delete, revert, publish, activate, apply an import) the server refuses with
// BAGRUT_STEP_UP_REQUIRED asks for a fresh code in a dialog and is then sent again, ONCE. Presentation only: the server decides.
/**
 * `run(action)` sends a sensitive action; when the server asks for a fresh factor it opens the dialog, and after a correct code sends
 * the action again (once). A cancelled dialog rejects with SecondFactorCancelled. Render `prompt` once in the component.
 */
export function useSecondFactorRetry(token: string): { run: <T>(action: () => Promise<T>) => Promise<T>; prompt: ReactNode } {
  const [ask, setAsk] = useState<{ settle: (ok: boolean) => void } | null>(null);
  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T> => {
    try { return await action(); } catch (e) {
      if (!needsSecondFactor(e)) throw e;
      const ok = await new Promise<boolean>(settle => setAsk({ settle }));
      setAsk(null);
      if (!ok) throw new SecondFactorCancelled();
      return action();
    }
  }, []);
  const prompt = ask ? (
    <Dialog open title="تأكيد بالتحقق بخطوتين" onClose={() => ask.settle(false)} size="sm">
      <SecondFactorCode token={token} onPassed={() => ask.settle(true)} onCancel={() => ask.settle(false)} intro="هذا إجراء حسّاس: يُطلب له تحقق من آخر عشر دقائق. أدخل رمزًا جديدًا من تطبيق المصادقة." />
    </Dialog>
  ) : null;
  return { run, prompt };
}
