// src/components/Auth/SignInForm.jsx
"use client";

import { useState } from "react";
import { loginUser } from "../../services/api/auth";
import { authServiceBaseUrl } from "../../config/apiBase";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../../providers/AuthProvider";
import { useToast } from "../../hooks/useToast";
import "./Signup.css";

export default function SignInForm() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();
  const { setLoginState } = useAuth();
  const { showToast } = useToast();
  const authBase = authServiceBaseUrl();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const data = await loginUser({ username, password });
      setLoginState({ id: data.id, nickname: data.nickname ?? data.username, username: data.username });
      showToast({ message: "Logged in successfully.", type: "success" });
      const next = searchParams.get("redirect");
      const safe =
        next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      router.push(safe);
    } catch (error) {
      const message =
        error.response?.data?.message ||
        error.message ||
        "Log in failed. Check your username and password.";
      showToast({ message, type: "error" });
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-form-wrapper">
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Username</label>
          <input
            type="text"
            placeholder="Enter your username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            disabled={loading}
          />
        </div>

        <div className="form-group">
          <label>Password</label>
          <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            disabled={loading}
          />
        </div>

        <button type="submit" className="btn-primary" disabled={loading} style={{ marginTop: "1rem", width: "100%" }}>
          {loading ? "Logging in..." : "Log in"}
        </button>
      </form>

      <div className="oauth-divider">
        <span>or</span>
      </div>

      <div className="oauth-buttons">
        <a
          href={authBase ? `${authBase}/auth/oauth2/authorization/google` : "#"}
          className="oauth-btn oauth-google"
          aria-label="Log in with Google"
        >
          <span className="oauth-icon">G</span>
          Log in with Google
        </a>
        <a
          href={authBase ? `${authBase}/auth/oauth2/authorization/github` : "#"}
          className="oauth-btn oauth-github"
          aria-label="Log in with GitHub"
        >
          <span className="oauth-icon">GH</span>
          Log in with GitHub
        </a>
        <a
          href={authBase ? `${authBase}/auth/oauth2/authorization/kakao` : "#"}
          className="oauth-btn oauth-kakao"
          aria-label="Log in with Kakao"
        >
          <span className="oauth-icon">K</span>
          Log in with Kakao
        </a>
      </div>
    </div>
  );
}