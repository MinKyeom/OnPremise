// src/providers/ThemeProvider.jsx
"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

// 1. Context 생성
const ThemeContext = createContext();

// 2. Custom Hook
export const useTheme = () => useContext(ThemeContext);

// 3. Provider 컴포넌트
function applyThemeClass(dark) {
  const body = document.body;
  body.classList.toggle("dark-mode", dark);
  body.classList.toggle("light-mode", !dark);
}

export const ThemeProvider = ({ children }) => {
  // 서버 HTML을 비우지 않도록 기본값은 다크. 저장값은 마운트 후에만 반영한다.
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [themeReady, setThemeReady] = useState(false);

  const toggleTheme = () => {
    setIsDarkMode((prev) => !prev);
  };

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem("isDarkMode");
      setIsDarkMode(savedTheme !== null ? JSON.parse(savedTheme) : true);
    } catch {
      setIsDarkMode(true);
    }
    setThemeReady(true);
  }, []);

  useEffect(() => {
    if (!themeReady) return;
    localStorage.setItem("isDarkMode", JSON.stringify(isDarkMode));
    applyThemeClass(isDarkMode);
  }, [isDarkMode, themeReady]);

  const value = {
    isDarkMode,
    toggleTheme,
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};