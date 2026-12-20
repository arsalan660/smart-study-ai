import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCw, Layers } from "lucide-react";

export default function FlashcardsView({ concepts = [] }) {
  const safeConcepts = Array.isArray(concepts)
    ? concepts.filter((item) => item && typeof item === "object")
    : [];

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  // Reset index if concepts list changes
  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
  }, [safeConcepts.length]);

  if (safeConcepts.length === 0) {
    return (
      <div className="p-8 rounded-2xl bg-slate-900 border border-slate-800 text-center text-slate-400">
        No key concepts available to generate flashcards for this lecture.
      </div>
    );
  }

  const validIndex =
    currentIndex >= safeConcepts.length ? 0 : currentIndex;
  const card = safeConcepts[validIndex];

  const term = card?.term || card?.concept || `Concept ${validIndex + 1}`;
  const explanation =
    card?.explanation || card?.definition || "No explanation available.";

  const handleNext = () => {
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % safeConcepts.length);
  };

  const handlePrev = () => {
    setIsFlipped(false);
    setCurrentIndex(
      (prev) => (prev - 1 + safeConcepts.length) % safeConcepts.length
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between text-sm text-slate-400">
        <span className="flex items-center gap-2 text-indigo-400 font-medium">
          <Layers className="w-4 h-4" /> Flashcards
        </span>
        <span>
          Card {validIndex + 1} of {safeConcepts.length}
        </span>
      </div>

      {/* Flip Card */}
      <button
        type="button"
        onClick={() => setIsFlipped(!isFlipped)}
        className="w-full min-h-[260px] p-8 rounded-2xl border border-slate-700 bg-slate-900 hover:border-indigo-500/60 transition-all duration-200 flex flex-col items-center justify-center text-center cursor-pointer shadow-lg"
      >
        <span className="text-xs uppercase tracking-wider text-slate-500 mb-3">
          {isFlipped ? "Explanation" : "Term (Click to flip)"}
        </span>

        {!isFlipped ? (
          <h3 className="text-2xl font-bold text-white leading-snug">
            {term}
          </h3>
        ) : (
          <p className="text-base text-slate-200 leading-relaxed max-w-2xl">
            {explanation}
          </p>
        )}

        <span className="mt-6 text-xs text-indigo-400 flex items-center gap-1.5">
          <RotateCw className="w-3.5 h-3.5" />
          {isFlipped ? "Show term" : "Reveal answer"}
        </span>
      </button>

      {/* Controls */}
      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={handlePrev}
          className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm flex items-center gap-1.5 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" /> Previous
        </button>
        <button
          type="button"
          onClick={handleNext}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm flex items-center gap-1.5 cursor-pointer"
        >
          Next <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}