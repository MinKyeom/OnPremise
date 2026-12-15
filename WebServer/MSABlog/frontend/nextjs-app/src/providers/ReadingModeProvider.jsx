"use client";

import { createContext, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "msaReadingMode";
const ReadingModeContext = createContext({
  mode: "blog",
  setMode: () => {},
});

export function useReadingMode() {
  return useContext(ReadingModeContext);
}

function applyMode(mode) {
  document.documentElement.classList.toggle("reading-library", mode === "library");
}

export function ReadingModeProvider({ children }) {
  const [mode, setModeState] = useState("blog");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "library" || saved === "blog") setModeState(saved);
    } catch {
      /* 저장소를 못 읽으면 블로그 모드를 유지한다 */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      /* 저장 실패여도 이번 화면의 모드는 유지한다 */
    }
    applyMode(mode);
  }, [mode, ready]);

  const setMode = (next) => {
    const value = next === "library" ? "library" : "blog";
    setModeState(value);
    applyMode(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      /* ignore */
    }
  };

  return (
    <ReadingModeContext.Provider value={{ mode, setMode }}>
      {children}
    </ReadingModeContext.Provider>
  );
}
