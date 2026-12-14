"use client";

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  getAuthUser,
  setOnUnauthorized,
  extendSession,
  fetchAuthMe,
  logoutUser,
} from "../services/api/auth";
import { fetchMe } from "../services/api/user";
import { useToast } from "../hooks/useToast";

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

/** 백엔드 액세스 토큰 30분과 맞춤: 로그인·연장 시점부터 30분 후 만료 */
const ACCESS_SESSION_MS = 30 * 60 * 1000;
/** 만료 5분 전(연장 없을 때) 알림 1회 */
const WARN_REMAINING_MS = 5 * 60 * 1000;
const SESSION_TICK_MS = 15 * 1000;
const SESSION_ENDS_KEY = "auth_session_ends_at";

function readSessionEndsAt() {
  if (typeof window === "undefined") return 0;
  const value = Number(localStorage.getItem(SESSION_ENDS_KEY));
  return Number.isFinite(value) ? value : 0;
}

function writeSessionEndsAt(timestamp) {
  localStorage.setItem(SESSION_ENDS_KEY, String(timestamp));
}

function clearSessionEndsAt() {
  localStorage.removeItem(SESSION_ENDS_KEY);
}

export const AuthProvider = ({ children }) => {
  const router = useRouter();
  const { showToast } = useToast();
  const [authState, setAuthState] = useState({
    isAuthenticated: false,
    id: null,
    nickname: null,
    isAdmin: false,
  });
  const [isAuthInitialized, setIsAuthInitialized] = useState(false);
  const [sessionExpiringSoon, setSessionExpiringSoon] = useState(false);
  const [sessionEndsAt, setSessionEndsAt] = useState(0);
  const sessionTimerRef = useRef(null);
  const sessionEndsAtRef = useRef(0);
  const warnShownRef = useRef(false);
  const endingSessionRef = useRef(false);
  const manualLogoutRef = useRef(() => {});
  const routerRef = useRef(router);
  const showToastRef = useRef(showToast);
  routerRef.current = router;
  showToastRef.current = showToast;

  const resetSessionDeadline = useCallback(() => {
    const endsAt = Date.now() + ACCESS_SESSION_MS;
    writeSessionEndsAt(endsAt);
    sessionEndsAtRef.current = endsAt;
    setSessionEndsAt(endsAt);
    warnShownRef.current = false;
    endingSessionRef.current = false;
    setSessionExpiringSoon(false);
  }, []);

  const manualLogout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("currentUserId");
      localStorage.removeItem("currentUserNickname");
      clearSessionEndsAt();
      sessionStorage.setItem("auth_logout", "1");
    }
    sessionEndsAtRef.current = 0;
    warnShownRef.current = false;
    endingSessionRef.current = false;
    setSessionExpiringSoon(false);
    if (sessionTimerRef.current) {
      clearInterval(sessionTimerRef.current);
      sessionTimerRef.current = null;
    }
    setAuthState({ isAuthenticated: false, id: null, nickname: null, isAdmin: false });
  };
  manualLogoutRef.current = manualLogout;

  const endSession = useCallback(async () => {
    if (endingSessionRef.current) return;
    endingSessionRef.current = true;
    try {
      await logoutUser();
    } catch (_) {
      /* 쿠키 삭제가 실패해도 화면 세션은 끊는다 */
    }
    manualLogoutRef.current();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("auth:session-ended"));
      try {
        routerRef.current.refresh();
      } catch (_) {
        /* ignore */
      }
    }
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => manualLogoutRef.current());
  }, []);

  const fetchAndApplySessionUser = async () => {
    const [serverUser, authMe] = await Promise.all([fetchMe(), fetchAuthMe().catch(() => null)]);
    if (serverUser && serverUser.id) {
      const isAdmin = authMe?.role === "ROLE_ADMIN";
      const updatedState = {
        isAuthenticated: true,
        id: serverUser.id,
        nickname: serverUser.nickname ?? serverUser.username ?? "",
        isAdmin,
      };
      setAuthState(updatedState);
      localStorage.setItem("currentUserId", serverUser.id);
      localStorage.setItem("currentUserNickname", updatedState.nickname);
      return true;
    }
    return false;
  };

  /** 로그인 유지 중: 저장된 만료 시각만 본다. 화면 이동으로 30분을 다시 주지 않는다. */
  useEffect(() => {
    if (!authState.isAuthenticated) {
      if (sessionTimerRef.current) {
        clearInterval(sessionTimerRef.current);
        sessionTimerRef.current = null;
      }
      return undefined;
    }

    const stored = sessionEndsAt || readSessionEndsAt();
    if (stored && stored <= Date.now()) {
      endSession();
      return undefined;
    }
    if (!stored) return undefined;
    sessionEndsAtRef.current = stored;

    const tick = () => {
      const end = readSessionEndsAt();
      if (!end) return;
      const remaining = end - Date.now();
      if (remaining <= 0) {
        if (sessionTimerRef.current) {
          clearInterval(sessionTimerRef.current);
          sessionTimerRef.current = null;
        }
        endSession();
        return;
      }
      if (remaining <= WARN_REMAINING_MS && !warnShownRef.current) {
        warnShownRef.current = true;
        setSessionExpiringSoon(true);
        showToastRef.current({
          message:
            "로그인 세션 만료까지 약 5분 남았습니다. 상단에서 세션 연장(Extend session)을 눌러 주세요.",
          type: "warning",
          durationMs: 10000,
        });
      }
    };

    tick();
    sessionTimerRef.current = setInterval(tick, SESSION_TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (sessionTimerRef.current) clearInterval(sessionTimerRef.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [authState.isAuthenticated, sessionEndsAt, endSession]);

  useEffect(() => {
    const initializeAuth = async () => {
      if (typeof window !== "undefined" && sessionStorage.getItem("auth_logout")) {
        setAuthState({ isAuthenticated: false, id: null, nickname: null, isAdmin: false });
        setIsAuthInitialized(true);
        return;
      }

      const endsAt = readSessionEndsAt();
      if (endsAt && endsAt <= Date.now()) {
        try {
          await logoutUser();
        } catch (_) {
          /* ignore */
        }
        manualLogoutRef.current();
        setIsAuthInitialized(true);
        return;
      }

      const localUser = getAuthUser();
      if (localUser.isAuthenticated && endsAt > Date.now()) {
        setAuthState(localUser);
      }

      try {
        const resolved = await fetchAndApplySessionUser();
        if (!resolved) {
          manualLogoutRef.current();
        } else if (!readSessionEndsAt()) {
          resetSessionDeadline();
        } else {
          sessionEndsAtRef.current = readSessionEndsAt();
        }
      } catch (error) {
        const status = error?.response?.status;
        if (status === 401 || status === 403) {
          manualLogout();
        } else {
          console.error("인증 확인 과정에서 일시적 오류 발생(로그아웃하지 않음):", error);
          if (!localUser.isAuthenticated) manualLogout();
        }
      } finally {
        setIsAuthInitialized(true);
      }
    };

    initializeAuth();
  }, []);

  const refreshAuth = () => {
    setAuthState(getAuthUser());
  };

  const setLoginState = async (user) => {
    if (!user?.id) return;
    let isAdmin = false;
    try {
      const authMe = await fetchAuthMe();
      isAdmin = authMe?.role === "ROLE_ADMIN";
    } catch (_) {}
    const state = {
      isAuthenticated: true,
      id: user.id,
      nickname: user.nickname ?? user.username ?? "",
      isAdmin,
    };
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("auth_logout");
    }
    resetSessionDeadline();
    setAuthState(state);
    if (typeof window !== "undefined") {
      localStorage.setItem("currentUserId", user.id);
      localStorage.setItem("currentUserNickname", state.nickname);
    }
  };

  const extendSessionManually = async () => {
    try {
      await extendSession();
      resetSessionDeadline();
      return true;
    } catch (e) {
      manualLogout();
      return false;
    }
  };

  const value = {
    ...authState,
    refreshAuth,
    setLoginState,
    isAuthInitialized,
    manualLogout,
    extendSessionManually,
    sessionExpiringSoon,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
