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
} from "lucide-react";
import { quizzesAPI } from "../api/client";

export default function StudyWorkspace({ doc, onBack }) {
  const [activeTab, setActiveTab] = useState("guide"); // "guide" | "quiz" | "flashcards"
  const [numQuestions, setNumQuestions] = useState(5);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quizData, setQuizData] = useState(null); // { attempt_id, questions }
  const [selectedAnswers, setSelectedAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [error, setError] = useState("");
  const [history, setHistory] = useState([]);
  const [copied, setCopied] = useState(false);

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

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800 print:hidden">
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-sm text-slate-300 hover:text-white px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Lectures
        </button>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("guide")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition ${
              activeTab === "guide"
                ? "bg-indigo-600 text-white"
                : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            <BookOpenCheck className="w-4 h-4" /> Study Guide
          </button>

          <button
            onClick={() => setActiveTab("quiz")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition ${
              activeTab === "quiz"
                ? "bg-indigo-600 text-white"
                : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            <BrainCircuit className="w-4 h-4" /> Practice Quiz
          </button>

          <button
            onClick={() => setActiveTab("flashcards")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition ${
              activeTab === "flashcards"
                ? "bg-indigo-600 text-white"
                : "bg-slate-900 text-slate-400 hover:text-slate-200"
            }`}
          >
            <Layers className="w-4 h-4" /> Flashcards
          </button>
        </div>
      </div>

      {/* Title + Export Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-slate-100">{doc.title}</h2>

        {activeTab === "guide" && (
          <div className="flex items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className="px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 hover:border-indigo-500 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy Markdown
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition"
            >
              <Printer className="w-3.5 h-3.5" /> Save as PDF
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
          {error}
        </div>
      )}

      {/* TAB 1: STUDY GUIDE */}
      {activeTab === "guide" && (
        <div className="space-y-6">
          {/* Summary */}
          <section className="p-6 rounded-2xl bg-slate-900 border border-slate-800">
            <h3 className="text-lg font-semibold text-indigo-400 mb-3 flex items-center gap-2">
              <Sparkles className="w-5 h-5" /> Executive Summary
            </h3>
            <div className="prose prose-invert max-w-none text-slate-300 text-sm leading-relaxed space-y-2">
              <ReactMarkdown>
                {guide?.summary_markdown || "No summary available."}
              </ReactMarkdown>
            </div>
          </section>

          {/* Key Concepts */}
          {concepts.length > 0 && (
            <section className="p-6 rounded-2xl bg-slate-900 border border-slate-800">
              <h3 className="text-lg font-semibold text-emerald-400 mb-4">
                Key Concepts ({concepts.length})
              </h3>
              <div className="grid gap-3 md:grid-cols-2">
                {concepts.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-slate-950/70 border border-slate-800"
                  >
                    <h4 className="font-semibold text-slate-100 text-sm mb-1">
                      {item.term || item.concept || `Concept ${idx + 1}`}
                    </h4>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {item.definition || item.explanation || JSON.stringify(item)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Exam Tips */}
          {examTips.length > 0 && (
            <section className="p-6 rounded-2xl bg-slate-900 border border-slate-800">
              <h3 className="text-lg font-semibold text-amber-400 mb-3">
                Exam Preparation Tips
              </h3>
              <ul className="space-y-2 text-sm text-slate-300 list-disc pl-5">
                {examTips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </section>
          )}

          {/* CTA to Generate Quiz */}
          <div className="p-6 rounded-2xl bg-indigo-950/40 border border-indigo-500/30 flex flex-wrap items-center justify-between gap-4 print:hidden">
            <div>
              <h4 className="font-semibold text-indigo-300">
                Ready to test your understanding?
              </h4>
              <p className="text-xs text-slate-400">
                Generate exam-style MCQs directly from this lecture.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <select
                value={numQuestions}
                onChange={(e) => setNumQuestions(Number(e.target.value))}
                className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-sm"
              >
                <option value={3}>3 Questions</option>
                <option value={5}>5 Questions</option>
                <option value={8}>8 Questions</option>
              </select>
              <button
                onClick={handleGenerateQuiz}
                disabled={generating}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-medium text-sm flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Generating...
                  </>
                ) : (
                  <>
                    <BrainCircuit className="w-4 h-4" /> Start Quiz
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE QUIZ */}
      {activeTab === "quiz" && (
        <div className="space-y-6">
          {!quizData ? (
            <div className="p-10 rounded-2xl bg-slate-900 border border-slate-800 text-center space-y-4">
              <BrainCircuit className="w-10 h-10 text-indigo-400 mx-auto" />
              <h3 className="text-lg font-semibold">No Active Quiz Yet</h3>
              <p className="text-sm text-slate-400 max-w-md mx-auto">
                Click below to generate fresh AI multiple-choice questions for{" "}
                <span className="text-slate-200 font-medium">{doc.title}</span>.
              </p>
              <button
                onClick={handleGenerateQuiz}
                disabled={generating}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 font-medium text-sm inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {generating && <Loader2 className="w-4 h-4 animate-spin" />}
                {generating ? "Generating MCQs..." : "Generate 5 MCQs"}
              </button>
            </div>
          ) : (
            <>
              {/* Score Banner after Submission */}
              {quizResult && (
                <div className="p-6 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
                      Quiz Completed
                    </p>
                    <h3 className="text-2xl font-bold text-white mt-1">
                      Score: {quizResult.score_percentage}% ({quizResult.correct_count}/
                      {quizResult.total_questions} Correct)
                    </h3>
                  </div>
                  <button
                    onClick={handleGenerateQuiz}
                    disabled={generating}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-sm font-medium cursor-pointer"
                  >
                    {generating ? "Generating..." : "Take New Quiz"}
                  </button>
                </div>
              )}

              {/* Questions List */}
              <div className="space-y-5">
                {quizData.questions.map((q, qIdx) => {
                  const fb = quizResult?.feedback?.[qIdx];
                  return (
                    <div
                      key={qIdx}
                      className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h4 className="font-semibold text-slate-100">
                          <span className="text-indigo-400 mr-2">
                            Q{qIdx + 1}.
                          </span>
                          {q.question}
                        </h4>
                        {fb &&
                          (fb.is_correct ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-5 h-5 text-red-400 shrink-0" />
                          ))}
                      </div>

                      <div className="space-y-2.5">
                        {q.options.map((opt, optIdx) => {
                          const isSelected = selectedAnswers[qIdx] === optIdx;
                          let style =
                            "bg-slate-950/60 border-slate-800 hover:border-slate-600 text-slate-300";

                          if (fb) {
                            if (optIdx === fb.correct_index) {
                              style =
                                "bg-emerald-500/15 border-emerald-500 text-emerald-200";
                            } else if (isSelected && !fb.is_correct) {
                              style =
                                "bg-red-500/15 border-red-500 text-red-200";
                            }
                          } else if (isSelected) {
                            style =
                              "bg-indigo-600/20 border-indigo-500 text-white";
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() => handleSelectOption(qIdx, optIdx)}
                              className={`w-full text-left p-3.5 rounded-xl border text-sm transition flex items-center gap-3 cursor-pointer ${style}`}
                            >
                              <span className="w-6 h-6 rounded-full border border-current flex items-center justify-center text-xs font-semibold shrink-0">
                                {String.fromCharCode(65 + optIdx)}
                              </span>
                              <span>{opt}</span>
                            </button>
                          );
                        })}
                      </div>

                      {fb && (
                        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300">
                          <span className="font-semibold text-indigo-400">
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
                  onClick={handleSubmitQuiz}
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {submitting ? "Grading Answers..." : "Submit Quiz Answers"}
                </button>
              )}
            </>
          )}

          {/* Quiz History */}
          {history.length > 0 && (
            <section className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <h3 className="text-base font-semibold text-indigo-400 flex items-center gap-2">
                <History className="w-4 h-4" /> Past Quiz Attempts ({history.length})
              </h3>
              <div className="divide-y divide-slate-800">
                {history.map((item) => (
                  <div
                    key={item.attempt_id}
                    className="py-3 flex items-center justify-between text-sm"
                  >
                    <div>
                      <p className="text-slate-200 font-medium">
                        {item.total_questions} Questions
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.attempted_at
                          ? new Date(item.attempted_at).toLocaleString()
                          : "Recent attempt"}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        item.score >= 70
                          ? "bg-emerald-500/15 text-emerald-400"
                          : item.score >= 40
                          ? "bg-amber-500/15 text-amber-400"
                          : "bg-red-500/15 text-red-400"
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

      {/* TAB 3: FLASHCARDS */}
      {activeTab === "flashcards" && <FlashcardsView concepts={concepts} />}
    </div>
  );
}