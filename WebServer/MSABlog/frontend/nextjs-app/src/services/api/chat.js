// src/services/api/chat.js

import axios from "axios";
import { chatHttpUrl } from "../../config/apiBase";

/**
 * 챗봇과 대화 요청을 전송하는 함수
 * @param {string} session_id - 사용자의 고유 ID (인증된 경우 localStorage의 currentUserId 사용)
 * @param {string} message - 사용자 입력 메시지
 * @returns {Promise<{text: string, posts: Array}>} 답변 문장과 이 블로그 연관 글
 */
function chatResult(text, posts) {
  return {
    text,
    posts: Array.isArray(posts) ? posts : [],
  };
}

export const sendChatMessage = async (session_id, message) => {
  try {
    const url = chatHttpUrl();
    if (!url) {
      return chatResult(
        "챗봇 URL이 설정되지 않았습니다. NEXT_PUBLIC_CHATBOT_API_URL 또는 Docker의 GATEWAY_INTERNAL_URL을 확인하세요."
      );
    }
    const response = await axios.post(
      url,
      { session_id, message },
      {
        timeout: 60000, // AI 응답 대기 60초
        validateStatus: () => true, // 4xx/5xx도 throw 없이 받기
      }
    );
    if (response.status !== 200) {
      console.error("챗봇 API 오류:", response.status, response.data);
      return chatResult(`챗봇 서버 오류 (${response.status}). 잠시 후 다시 시도해 주세요.`);
    }
    return chatResult(
      response.data?.response ?? "응답을 받지 못했습니다.",
      response.data?.posts
    );
  } catch (error) {
    const status = error.response?.status;
    const msg = error.message || "";
    console.error("챗봇 API 통신 오류:", status, msg, error.response?.data);
    if (status === 502) {
      return chatResult(
        "챗봇 서버(502)에 연결할 수 없습니다. 서버에서 API Gateway와 챗봇 서비스가 실행 중인지 확인해 주세요."
      );
    }
    if (status === 504 || msg.includes("timeout")) {
      return chatResult("응답 시간이 초과되었습니다. 다시 시도해 주세요.");
    }
    return chatResult("챗봇 서버에 연결할 수 없거나, 통신 오류가 발생했습니다.");
  }
};