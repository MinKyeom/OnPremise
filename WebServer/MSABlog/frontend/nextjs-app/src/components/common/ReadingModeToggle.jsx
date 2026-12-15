"use client";

import { useReadingMode } from "../../providers/ReadingModeProvider";

export default function ReadingModeToggle() {
  const { mode, setMode } = useReadingMode();

  return (
    <div className="reading-mode-toggle" role="group" aria-label="보기 모드">
      <button
        type="button"
        aria-pressed={mode === "blog"}
        onClick={() => setMode("blog")}
      >
        Blog
      </button>
      <button
        type="button"
        aria-pressed={mode === "library"}
        onClick={() => setMode("library")}
      >
        Library
      </button>
    </div>
  );
}
