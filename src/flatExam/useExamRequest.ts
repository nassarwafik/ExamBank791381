// H2-5 (docs/enterprise-h2-5-page-components.md) — the request an exam is made from: its analysis, the bank's filters and availability, and the
// creation of the exam. Moved out of App.tsx as it was. What a new exam replaces on the page is App's: startNewExam / openCreated.
import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { ExamDraft, ExamPlan } from "../App";
import type { ComposerPrefill, ExamRoute, ExamRouteDecision } from "../examRequestRouting";
import { defaultExamMetadata } from "./flatExamModel";
import type { AiProvider, ApiRequest } from "./tools";

export type TopicOption = { code: string; name: string; parent: string | null };
type FacetCount = { topic?: string; difficulty?: number; type?: string; count: number };
type ExamAvailability = {
  availableCount: number;
  topicFacets: FacetCount[];
  difficultyFacets: FacetCount[];
  typeFacets: FacetCount[];
  preview?: Array<{ id: string; text: string; topic: string; difficulty: number; type: string }>;
};

export type ExamRequestOptions = {
  apiRequest: ApiRequest;
  setBuilderError: Dispatch<SetStateAction<string>>;
  /** A new analysis lets the open exam go. */
  closeExam: () => void;
  /** An exam is about to be created: the open one, flat or structured, lets go. */
  startNewExam: () => void;
  openCreated: (exam: ExamDraft) => void;
};

export function useExamRequest({ apiRequest, setBuilderError, closeExam, startNewExam, openCreated }: ExamRequestOptions) {
  const [examPrompt, setExamPrompt] = useState("");
  const [aiProvider, setAiProvider] = useState<AiProvider>("glm");
  const [plan, setPlan] = useState<ExamPlan | null>(null);
  // Phase 21I — where the analysed request is built: the classified bank (networking) or the AI Full Exam Composer (any subject).
  // `examRoute` is the server's decision (re-checked by parseExamRouteDecision), `activeRoute` the teacher's current choice among the
  // decision's allowed routes. A missing / malformed decision keeps the bank flow exactly as before this phase.
  const [examRoute, setExamRoute] = useState<ExamRouteDecision | null>(null);
  const [composerPrefill, setComposerPrefill] = useState<ComposerPrefill | null>(null);
  const [activeRoute, setActiveRoute] = useState<ExamRoute>("bank");
  const [generateBusy, setGenerateBusy] = useState(false);
  const [analyzeBusy, setAnalyzeBusy] = useState(false);
  const [topicsCatalog, setTopicsCatalog] = useState<TopicOption[]>([]);
  const [availability, setAvailability] = useState<ExamAvailability | null>(null);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [selectedDifficulties, setSelectedDifficulties] = useState<number[]>([]);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [manualQuestionCount, setManualQuestionCount] = useState(0);
  const [previewBusy, setPreviewBusy] = useState(false);
  // Guards against out-of-order responses when the teacher toggles filters faster than the
  // network round-trip: only the response to the most recently issued request is ever applied.
  const availabilityRequestId = useRef(0);

  async function fetchAvailability(
    topics: string[],
    difficulties: number[],
    types: string[],
    preview = false
  ) {
    const requestId = ++availabilityRequestId.current;
    if (preview) setPreviewBusy(true); else setAvailabilityBusy(true);

    // A teacher can uncheck every topic. Treating that as "no restriction" would silently allow
    // every topic in the bank, which is exactly the accidental behavior this feature exists to
    // prevent — so it is never sent to the backend as an unrestricted request.
    if (topicsCatalog.length > 0 && topics.length === 0) {
      if (availabilityRequestId.current === requestId) {
        setAvailability(prev => ({
          availableCount: 0,
          topicFacets: prev?.topicFacets ?? [],
          difficultyFacets: [],
          typeFacets: [],
          preview: preview ? [] : prev?.preview
        }));
        if (preview) setPreviewBusy(false); else setAvailabilityBusy(false);
      }
      return;
    }

    try {
      const result = await apiRequest<{ ok: true } & ExamAvailability>(
        "/api/exam-question-availability",
        {
          method: "POST",
          body: JSON.stringify({
            selectedTopics: topics,
            allowedDifficulties: difficulties,
            allowedTypes: types,
            preview
          })
        }
      );
      // Discard this response if a newer request has been issued since (out-of-order network
      // replies from rapid filter toggling must never overwrite a more recent filter's result).
      if (availabilityRequestId.current !== requestId) {
        return;
      }
      setAvailability(prev => ({
        availableCount: result.availableCount,
        topicFacets: result.topicFacets,
        difficultyFacets: result.difficultyFacets,
        typeFacets: result.typeFacets,
        preview: preview ? result.preview : prev?.preview
      }));
    }
    catch (error) {
      if (availabilityRequestId.current !== requestId) {
        return;
      }
      setBuilderError(
        error instanceof Error
          ? error.message
          : "تعذر حساب الأسئلة المتاحة حاليًا."
      );
    }
    finally {
      if (availabilityRequestId.current === requestId) {
        if (preview) setPreviewBusy(false); else setAvailabilityBusy(false);
      }
    }
  }

  async function handleAnalyzeRequest() {
    if (!examPrompt.trim() || analyzeBusy) {
      return;
    }

    setAnalyzeBusy(true);
    setBuilderError("");
    setPlan(null);
    setExamRoute(null);
    setComposerPrefill(null);
    setActiveRoute("bank");
    closeExam();
    setAvailability(null);

    try {
      const interpreted = await apiRequest<{
        ok: true;
        plan: ExamPlan;
        topics: TopicOption[];
        route?: unknown;
        composerPrefill?: unknown;
      }>("/api/interpret-exam-request", {
        method: "POST",
        body: JSON.stringify({
          prompt: examPrompt.trim(),
          provider: aiProvider
        })
      });

      setPlan(interpreted.plan);
      setTopicsCatalog(interpreted.topics);
      setManualQuestionCount(interpreted.plan.totalQuestions);

      // Phase 21I — a request the code routed to the composer (any subject but networking, or new networking questions) never searches
      // the networking bank: the route card offers «فتح المؤلف الذكي» instead. The bank stays one click away when the decision allows it.
      const { parseExamRouteDecision, parseComposerPrefill } = await import("../examRequestRouting");
      const decision = parseExamRouteDecision(interpreted.route);
      const composerRoute = !!decision && decision.route === "composer";
      setExamRoute(decision);
      setComposerPrefill(parseComposerPrefill(interpreted.composerPrefill));
      setActiveRoute(composerRoute ? "composer" : "bank");

      // Only topics/difficulty/type the AI actually detected in the prompt start checked — never
      // auto-select anything the teacher didn't ask for. Any topic code the AI returned that
      // isn't a real, known topic (possible with providers that don't strictly enforce the
      // schema) is silently dropped rather than invented as a new topic or left as an invisible
      // selection with no matching checkbox.
      const knownTopicCodes = new Set(interpreted.topics.map(topic => topic.code));
      const initialTopics = interpreted.plan.topicTargets
        .map(item => item.topic)
        .filter(topic => knownTopicCodes.has(topic));
      const initialDifficulties = Object.entries(interpreted.plan.difficultyTargets)
        .filter(([, count]) => Number(count) > 0)
        .map(([level]) => Number(level));
      const initialTypes = Object.entries(interpreted.plan.typeTargets)
        .filter(([, count]) => Number(count) > 0)
        .map(([type]) => type);

      setSelectedTopics(initialTopics);
      setSelectedDifficulties(initialDifficulties);
      setSelectedTypes(initialTypes);

      if (!composerRoute) {
        await fetchAvailability(initialTopics, initialDifficulties, initialTypes);
      }

      window.setTimeout(() => {
        document
          .getElementById(composerRoute ? "exam-route-panel" : "exam-availability-panel")
          ?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
      }, 80);
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "حدث خطأ أثناء تحليل الطلب."
      );
    }
    finally {
      setAnalyzeBusy(false);
    }
  }

  function toggleTopic(code: string) {
    const next = selectedTopics.includes(code)
      ? selectedTopics.filter(t => t !== code)
      : [...selectedTopics, code];
    setSelectedTopics(next);
    void fetchAvailability(next, selectedDifficulties, selectedTypes);
  }

  function toggleDifficulty(level: number) {
    const next = selectedDifficulties.includes(level)
      ? selectedDifficulties.filter(d => d !== level)
      : [...selectedDifficulties, level];
    setSelectedDifficulties(next);
    void fetchAvailability(selectedTopics, next, selectedTypes);
  }

  function toggleType(type: string) {
    const next = selectedTypes.includes(type)
      ? selectedTypes.filter(t => t !== type)
      : [...selectedTypes, type];
    setSelectedTypes(next);
    void fetchAvailability(selectedTopics, selectedDifficulties, next);
  }

  // Phase 21I — the teacher switches the analysed request between the bank and the composer (only among the decision's allowed routes).
  function changeExamRoute(next: ExamRoute) {
    if (!examRoute || !examRoute.allowedRoutes.includes(next) || next === activeRoute) return;
    setActiveRoute(next);
    if (next === "bank" && !availability) void fetchAvailability(selectedTopics, selectedDifficulties, selectedTypes);
  }

  async function handlePreviewQuestions() {
    await fetchAvailability(selectedTopics, selectedDifficulties, selectedTypes, true);
  }

  async function handleCreateExam() {
    if (!plan || generateBusy) {
      return;
    }

    setGenerateBusy(true);
    setBuilderError("");
    startNewExam();

    try {
      const excludedTopics = selectedTopics.length
        ? topicsCatalog
            .map(topic => topic.code)
            .filter(code => !selectedTopics.includes(code))
        : [];

      const finalPlan: ExamPlan = {
        ...plan,
        totalQuestions: Math.min(40, Math.max(1, manualQuestionCount || plan.totalQuestions)),
        excludedTopics,
        allowedDifficulties: selectedDifficulties,
        allowedTypes: selectedTypes
      };

      const generated = await apiRequest<{
        ok: true;
        exam: ExamDraft;
      }>("/api/generate-exam", {
        method: "POST",
        body: JSON.stringify({
          plan: finalPlan
        })
      });

      openCreated({ ...generated.exam, metadata: { ...defaultExamMetadata(), ...(generated.exam.metadata || {}) } });

      window.setTimeout(() => {
        document
          .getElementById("generated-exam")
          ?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
      }, 80);
    }
    catch (error) {
      setBuilderError(
        error instanceof Error
          ? error.message
          : "حدث خطأ أثناء بناء الامتحان."
      );
    }
    finally {
      setGenerateBusy(false);
    }
  }

  return {
    examPrompt, setExamPrompt, aiProvider, setAiProvider, plan, setPlan, examRoute, composerPrefill, activeRoute, generateBusy, analyzeBusy, topicsCatalog,
    availability, availabilityBusy, selectedTopics, selectedDifficulties, selectedTypes, manualQuestionCount, setManualQuestionCount, previewBusy,
    handleAnalyzeRequest, toggleTopic, toggleDifficulty, toggleType, changeExamRoute, handlePreviewQuestions, handleCreateExam
  };
}
