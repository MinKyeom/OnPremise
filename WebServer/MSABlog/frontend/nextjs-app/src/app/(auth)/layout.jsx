// (auth) 라우트 그룹: 로그인/회원가입/비밀번호 찾기 등 — 스타일 보장
import "../../components/Auth/Signup.css";

export const metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }) {
  return <>{children}</>;
}
