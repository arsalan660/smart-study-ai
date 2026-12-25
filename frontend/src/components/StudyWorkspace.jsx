import FlashcardsView from "./FlashcardsView";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  ArrowLeft,
  BrainCircuit,
  CheckCircle2,
  XCircle,
  Loader2,
  Sparkles,
  BookOpenCheck,
  History,
  Layers,
  Copy,
  Check,
  Printer,
  MessageSquare,
  Send,
} from "lucide-react";
import { documentsAPI, quizzesAPI } from "../api/client";

const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E3B341] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0A0B]";

const primaryButton = `inline-flex items-center justify-center gap-2 rounded-lg bg-[#E3B341] px-4 py-2.5 text-sm font-semibold text-[#0A0A0B] transition-colors hover:bg-[#EDC462] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${focusRing}`;

const secondaryButton = `inline-flex items-center justify-center gap-2 rounded-lg border border-[#2A2A2E] bg-[#141416] px-4 py-2.5 text-sm font-medium text-neutral-200 transition-colors hover:border-[#3F3F46] hover:bg-[#1C1C1F] cursor-pointer ${focusRing}`;

const cardClass =
  "rounded-xl border border-[#232326] bg-[#141416] p-5 sm:p-6 print:border-neutral-300 print:bg-white";

const sectionHeadingClass =
  "flex items-center gap-2.5 text-lg font-semibold tracking-tight text-neutral-50 print:text-black";

// Styles rendered markdown with or without the Tailwind typography plugin.
const markdownClass = [
  "prose prose-invert max-w-none break-words text-sm leading-relaxed text-neutral-300 print:text-black",
  "[&>*:first-child]:mt-0 [&>*:last-child]:mb-0",
  "[&_h1]:mb-2 [&_h1]:mt-6 [&_h1]:text-lg [&_h1]:font-semibold [&_h1]:tracking-tight [&_h1]:text-neutral-50",
  "[&_h2]:mb-2 [&_h2]:mt-6 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-neutral-50",
  "[&_h3]:mb-2 [&_h3]:mt-5 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-neutral-50",
  "[&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-1.5 [&_li]:marker:text-neutral-500",
  "[&_strong]:font-semibold [&_strong]:text-neutral-50 [&_a]:text-[#E3B341] [&_a]:underline [&_a]:underline-offset-4",
  "[&_code]:rounded [&_code]:bg-[#232326] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-neutral-100",
  "[&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-[#232326] [&_pre]:bg-[#0A0A0B] [&_pre]:p-4 [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:border-[#3F3F46] [&_blockquote]:pl-4 [&_blockquote]:text-neutral-400 [&_hr]:my-6 [&_hr]:border-[#232326]",
  "print:[&_*]:!text-black print:[&_code]:!bg-white print:[&_pre]:!bg-white",
].join(" ");

const getTabClass = (active) =>
  `inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${focusRing} ${
    active
      ? "border-[#E3B341]/60 bg-[#E3B341]/10 text-[#E3B341]"
      : "border-[#2A2A2E] bg-[#141416] text-neutral-300 hover:border-[#3F3F46] hover:text-neutral-100"
  }`;

export default function StudyWorkspace({ doc, onBack }) {
  const [activeTab, setActiveTab] = useState("guide"); // "guide" | "quiz" | "flashcards" | "ask"
  const [numQuestions, setNumQuestions] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quizData, setQuizData] = useState(null); // { attempt_id, questions }
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const [copied, setCopied] = useState(false);

  // Ask AI state
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [qaMessages, setQaMessages] = useState([]); // [{ role: "user" | "ai", text }]
  const [askError, setAskError] = useState("");

  const loadHistory = async () => {
    try {
      const res = await quizzesAPI.history(doc.id);
      setHistory(res.data);
    } catch {
      setHistory([]);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [doc.id]);

  const guide = doc.study_guide;
  const concepts = Array.isArray(guide?.key_concepts)
    ? guide.key_concepts
    : guide?.key_concepts?.concepts || [];
  const examTips =
    guide?.exam_tips || guide?.key_concepts?.exam_tips || [];

  const handleCopyMarkdown = async () => {
    const conceptsMd = concepts
      .map(
        (c) =>
          `- **${c.term || c.concept || "Concept"}**: ${
            c.explanation || c.definition || ""
          }`
      )
      .join("\n");

    const tipsMd = examTips.map((t) => `- ${t}`).join("\n");

    const fullMarkdown = [
      `# ${doc.title}`,
      "",
      guide?.summary_markdown || "",
      concepts.length ? `\n## Key Concepts\n${conceptsMd}` : "",
      examTips.length ? `\n## Exam Preparation Tips\n${tipsMd}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    try {
      await navigator.clipboard.writeText(fullMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Could not copy to clipboard.");
    }
  };

  const handleExportPDF = () => {
    window.print();
  };

  const handleGenerateQuiz = async () => {
    setError("");
    setGenerating(true);
    setQuizResult(null);
    setSelectedAnswers({});

    try {
      const res = await quizzesAPI.generate(doc.id, numQuestions);
      setQuizData(res.data);
      setActiveTab("quiz");
    } catch (err) {
      setError(
        err.response?.data?.detail || "Failed to generate quiz. Try again."
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSelectOption = (qIndex, optIndex) => {
    if (quizResult) return; // Lock choices after submission
    setSelectedAnswers((prev) => ({ ...prev, [qIndex]: optIndex }));
  };

  const handleSubmitQuiz = async () => {
    if (!quizData) return;
    const total = quizData.questions.length;
    const answersArray = [];

    for (let i = 0; i < total; i++) {
      if (selectedAnswers[i] === undefined) {
        setError(`Please answer Question ${i + 1} before submitting.`);
        return;
      }
      answersArray.push(selectedAnswers[i]);
    }

    setError("");
    setSubmitting(true);

    try {
      const res = await quizzesAPI.submit(quizData.attempt_id, answersArray);
      setQuizResult(res.data);
      loadHistory();
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to submit quiz.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleAskQuestion = async (customQuestion) => {
    const q = (customQuestion ?? question).trim();
    if (!q || asking) return;

    setAskError("");
    setAsking(true);
    setQuestion("");
    setQaMessages((prev) => [...prev, { role: "user", text: q }]);

    try {
      const res = await documentsAPI.ask(doc.id, q);
      setQaMessages((prev) => [
        ...prev,
        { role: "ai", text: res.data.answer },
      ]);
    } catch (err) {
      setAskError(
        err.response?.data?.detail ||
          "Could not get an answer. Please try again."
      );
    } finally {
      setAsking(false);
    }
  };

  const quickPrompts = concepts
    .slice(0, 3)
    .map((c) => `Explain ${c.term || c.concept} simply`);

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-4 border-b border-[#232326] pb-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between print:hidden">
        <button
          type="button"
          onClick={onBack}
          className={`${secondaryButton} self-start`}
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Back to Lectures
        </button>

        <div
          role="group"
          aria-label="Study mode"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0"
        >
          <button
            type="button"
            aria-pressed={activeTab === "guide"}
            onClick={() => setActiveTab("guide")}
            className={getTabClass(activeTab === "guide")}
          >
            <BookOpenCheck aria-hidden="true" className="h-4 w-4" /> Study Guide
          </button>

          <button
            type="button"
            aria-pressed={activeTab === "ask"}
            onClick={() => setActiveTab("ask")}
            className={getTabClass(activeTab === "ask")}
          >
            <MessageSquare aria-hidden="true" className="h-4 w-4" /> Ask AI
          </button>

          <button
            type="button"
            aria-pressed={activeTab === "quiz"}
            onClick={() => setActiveTab("quiz")}
            className={getTabClass(activeTab === "quiz")}
          >
            <BrainCircuit aria-hidden="true" className="h-4 w-4" /> Practice Quiz
          </button>

          <button
            type="button"
            aria-pressed={activeTab === "flashcards"}
            onClick={() => setActiveTab("flashcards")}
            className={getTabClass(activeTab === "flashcards")}
          >
            <Layers aria-hidden="true" className="h-4 w-4" /> Flashcards
          </button>
        </div>
      </div>

      {/* Title + Export Buttons */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="min-w-0 break-words text-2xl font-semibold tracking-tight text-neutral-50 sm:text-3xl print:text-black">
          {doc.title}
        </h1>

        {activeTab === "guide" && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className={secondaryButton}
            >
              {copied ? (
                <>
                  <Check
                    aria-hidden="true"
                    className="h-4 w-4 text-emerald-400"
                  />{" "}
                  Copied!
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="h-4 w-4" /> Copy Markdown
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className={secondaryButton}
            >
              <Printer aria-hidden="true" className="h-4 w-4" /> Save as PDF
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="break-words rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm leading-relaxed text-red-300 print:hidden"
        >
          {error}
        </div>
      )}

      {/* TAB 1: STUDY GUIDE */}
      {activeTab === "guide" && (
        <div className="space-y-6">
          {/* Summary */}
          <section className={cardClass}>
            <h2 className={`${sectionHeadingClass} mb-4`}>
              <Sparkles aria-hidden="true" className="h-5 w-5 text-[#E3B341]" />{" "}
              Executive Summary
            </h2>
            <div className={markdownClass}>
              <ReactMarkdown>
                {guide?.summary_markdown || "No summary available."}
              </ReactMarkdown>
            </div>
          </section>

          {/* Key Concepts */}
          {concepts.length > 0 && (
            <section className={cardClass}>
              <h2 className={`${sectionHeadingClass} mb-4`}>
                Key Concepts
                <span className="font-medium tabular-nums text-neutral-400">
                  ({concepts.length})
                </span>
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {concepts.map((item, idx) => (
                  <div
                    key={idx}
                    className="min-w-0 break-words rounded-lg border border-[#232326] bg-[#0A0A0B] p-4 print:break-inside-avoid print:border-neutral-300 print:bg-white"
                  >
                    <h3 className="mb-1.5 text-sm font-semibold text-neutral-50 print:text-black">
                      {item.term || item.concept || `Concept ${idx + 1}`}
                    </h3>
                    <p className="text-sm leading-relaxed text-neutral-400 print:text-black">
                      {item.definition || item.explanation || JSON.stringify(item)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Exam Tips */}
          {examTips.length > 0 && (
            <section className={cardClass}>
              <h2 className={`${sectionHeadingClass} mb-4`}>
                Exam Preparation Tips
              </h2>
              <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-neutral-300 marker:text-neutral-500 print:text-black">
                {examTips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </section>
          )}

          {/* CTA to Generate Quiz */}
          <div
            className={`${cardClass} flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between print:hidden`}
          >
            <div>
              <h2 className="text-base font-semibold tracking-tight text-neutral-50">
                Ready to test your understanding?
              </h2>
              <p className="mt-1 text-sm text-neutral-400">
                Generate exam-style MCQs directly from this lecture.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <select
                aria-label="Number of questions"
                value={numQuestions}
                onChange={(e) => setNumQuestions(Number(e.target.value))}
                className="min-w-0 flex-1 rounded-lg border border-[#2A2A2E] bg-[#0A0A0B] px-3 py-2.5 text-base text-neutral-100 transition-colors hover:border-[#3F3F46] focus:border-[#E3B341] focus:outline-none focus:ring-1 focus:ring-[#E3B341] sm:flex-none sm:text-sm"
              >
                <option value={3}>3 Questions</option>
                <option value={5}>5 Questions</option>
                <option value={8}>8 Questions</option>
              </select>
              <button
                type="button"
                onClick={handleGenerateQuiz}
                disabled={generating}
                className={`${primaryButton} shrink-0`}
              >
                {generating ? (
                  <>
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />{" "}
                    Generating...
                  </>
                ) : (
                  <>
                    <BrainCircuit aria-hidden="true" className="h-4 w-4" /> Start
                    Quiz
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ASK AI */}
      {activeTab === "ask" && (
        <section className={`${cardClass} space-y-5`}>
          <div>
            <h2 className={sectionHeadingClass}>
              <MessageSquare
                aria-hidden="true"
                className="h-5 w-5 text-[#E3B341]"
              />
              Ask About This Lecture
            </h2>
            <p className="mt-1 text-sm text-neutral-400">
              Ask a quick question about any topic or concept from{" "}
              <span className="font-medium text-neutral-200">{doc.title}</span>.
            </p>
          </div>

          {/* Quick Prompt Chips */}
          {quickPrompts.length > 0 && qaMessages.length === 0 && (
            <div className="flex flex-wrap gap-2">
              {quickPrompts.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={asking}
                  onClick={() => handleAskQuestion(chip)}
                  className={`rounded-lg border border-[#2A2A2E] bg-[#0A0A0B] px-3 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:border-[#E3B341]/50 hover:text-[#E3B341] disabled:opacity-50 cursor-pointer ${focusRing}`}
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          {/* Conversation */}
          <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
            {qaMessages.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#2F2F34] px-4 py-10 text-center text-sm text-neutral-500">
                Type a question below or pick a quick topic above to get a brief explanation.
              </div>
            ) : (
              qaMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg border p-4 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "border-[#E3B341]/40 bg-[#E3B341]/10 text-neutral-50"
                      : "border-[#232326] bg-[#0A0A0B] text-neutral-300"
                  }`}
                >
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">
                    {msg.role === "user" ? "You" : "AI Tutor"}
                  </p>
                  {msg.role === "ai" ? (
                    <div className={markdownClass}>
                      <ReactMarkdown>{msg.text}</ReactMarkdown>
                    </div>
                  ) : (
                    <p className="break-words">{msg.text}</p>
                  )}
                </div>
              ))
            )}
            {asking && (
              <div className="flex items-center gap-2 rounded-lg border border-[#232326] bg-[#0A0A0B] p-4 text-sm text-neutral-400">
                <Loader2 className="h-4 w-4 animate-spin text-[#E3B341]" />
                Thinking...
              </div>
            )}
          </div>

          {askError && (
            <div
              role="alert"
              className="break-words rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
            >
              {askError}
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAskQuestion();
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask anything about this lecture..."
              disabled={asking}
              className="min-w-0 flex-1 rounded-lg border border-[#2A2A2E] bg-[#0A0A0B] px-3.5 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-500 transition-colors focus:border-[#E3B341] focus:outline-none focus:ring-1 focus:ring-[#E3B341] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className={`${primaryButton} shrink-0`}
            >
              {asking ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : (
                <Send aria-hidden="true" className="h-4 w-4" />
              )}
              Ask
            </button>
          </form>
        </section>
      )}

      {/* TAB 3: INTERACTIVE QUIZ */}
      {activeTab === "quiz" && (
        <div className="space-y-6">
          {!quizData ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-[#2F2F34] px-6 py-16 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#2A2A2E] bg-[#141416]">
                <BrainCircuit
                  aria-hidden="true"
                  className="h-5 w-5 text-neutral-300"
                />
              </div>
              <h2 className="mt-5 text-lg font-semibold tracking-tight text-neutral-50">
                No Active Quiz Yet
              </h2>
              <p className="mt-2 max-w-md break-words text-sm leading-relaxed text-neutral-400">
                Click below to generate fresh AI multiple-choice questions for{" "}
                <span className="font-medium text-neutral-200">{doc.title}</span>.
              </p>
              <button
                type="button"
                onClick={handleGenerateQuiz}
                disabled={generating}
                className={`${primaryButton} mt-6`}
              >
                {generating && (
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                  />
                )}
                {generating
                  ? "Generating MCQs..."
                  : `Generate ${numQuestions} MCQs`}
              </button>
            </div>
          ) : (
            <>
              {/* Score Banner after Submission */}
              {quizResult && (
                <div
                  role="status"
                  className={`${cardClass} flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between`}
                >
                  <div>
                    <p className="text-sm font-medium text-neutral-400">
                      Quiz Completed
                    </p>
                    <h2 className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-neutral-50">
                      Score: {quizResult.score_percentage}% (
                      {quizResult.correct_count}/{quizResult.total_questions}{" "}
                      Correct)
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateQuiz}
                    disabled={generating}
                    className={`${primaryButton} shrink-0`}
                  >
                    {generating ? "Generating..." : "Take New Quiz"}
                  </button>
                </div>
              )}

              {/* Questions List */}
              <div className="space-y-4">
                {quizData.questions.map((q, qIdx) => {
                  const fb = quizResult?.feedback?.[qIdx];
                  return (
                    <div key={qIdx} className={`${cardClass} space-y-4`}>
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="min-w-0 break-words text-base font-semibold leading-snug text-neutral-50">
                          <span className="mr-2 tabular-nums text-neutral-400">
                            Q{qIdx + 1}.
                          </span>
                          {q.question}
                        </h3>
                        {fb &&
                          (fb.is_correct ? (
                            <CheckCircle2
                              role="img"
                              aria-label="Answered correctly"
                              className="h-5 w-5 shrink-0 text-emerald-400"
                            />
                          ) : (
                            <XCircle
                              role="img"
                              aria-label="Answered incorrectly"
                              className="h-5 w-5 shrink-0 text-red-400"
                            />
                          ))}
                      </div>

                      <div className="space-y-2.5">
                        {q.options.map((opt, optIdx) => {
                          const isSelected = selectedAnswers[qIdx] === optIdx;
                          let style = fb
                            ? "border-[#232326] bg-[#0A0A0B] text-neutral-400 cursor-default"
                            : "border-[#2A2A2E] bg-[#0A0A0B] text-neutral-300 hover:border-[#3F3F46] hover:text-neutral-100 cursor-pointer";

                          if (fb) {
                            if (optIdx === fb.correct_index) {
                              style =
                                "border-emerald-500/60 bg-emerald-500/10 text-emerald-200 cursor-default";
                            } else if (isSelected && !fb.is_correct) {
                              style =
                                "border-red-500/60 bg-red-500/10 text-red-200 cursor-default";
                            }
                          } else if (isSelected) {
                            style =
                              "border-[#E3B341]/60 bg-[#E3B341]/10 text-neutral-50 cursor-pointer";
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => handleSelectOption(qIdx, optIdx)}
                              className={`flex w-full items-center gap-3 rounded-lg border p-3.5 text-left text-sm leading-relaxed transition-colors ${focusRing} ${style}`}
                            >
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-current text-xs font-semibold">
                                {String.fromCharCode(65 + optIdx)}
                              </span>
                              <span className="min-w-0 break-words">{opt}</span>
                              {fb && optIdx === fb.correct_index && (
                                <span className="ml-auto shrink-0 text-xs font-medium">
                                  Correct
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {fb && (
                        <div className="break-words rounded-lg border border-[#232326] bg-[#0A0A0B] p-4 text-sm leading-relaxed text-neutral-300">
                          <span className="font-semibold text-neutral-50">
                            Explanation:{" "}
                          </span>
                          {fb.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!quizResult && (
                <button
                  type="button"
                  onClick={handleSubmitQuiz}
                  disabled={submitting}
                  className={`${primaryButton} w-full`}
                >
                  {submitting && (
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                  )}
                  {submitting ? "Grading Answers..." : "Submit Quiz Answers"}
                </button>
              )}
            </>
          )}

          {/* Quiz History */}
          {history.length > 0 && (
            <section className={cardClass}>
              <h2 className={sectionHeadingClass}>
                <History aria-hidden="true" className="h-5 w-5 text-neutral-400" />
                Past Quiz Attempts
                <span className="font-medium tabular-nums text-neutral-400">
                  ({history.length})
                </span>
              </h2>
              <div className="mt-3 divide-y divide-[#232326]">
                {history.map((item) => (
                  <div
                    key={item.attempt_id}
                    className="flex items-center justify-between gap-4 py-3.5 text-sm last:pb-0"
                  >
                    <div>
                      <p className="font-medium text-neutral-200">
                        {item.total_questions} Questions
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-400">
                        {item.attempted_at
                          ? new Date(item.attempted_at).toLocaleString()
                          : "Recent attempt"}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums ${
                        item.score >= 70
                          ? "bg-emerald-500/10 text-emerald-400"
                          : item.score >= 40
                          ? "bg-[#E3B341]/10 text-[#E3B341]"
                          : "bg-red-500/10 text-red-400"
                      }`}
                    >
                      {item.score}%
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 4: FLASHCARDS */}
      {activeTab === "flashcards" && <FlashcardsView concepts={concepts} />}
    </div>
  );
}