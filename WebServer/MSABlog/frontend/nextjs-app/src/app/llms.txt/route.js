import { getSiteUrl } from "../../config/site";
import { postServiceBaseUrl } from "../../config/apiBase";

function excerpt(content) {
  const text = (content || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>|-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "";
  return text.length > 140 ? `${text.slice(0, 140).trim()}…` : text;
}

async function recentPosts(site) {
  const apiBase = postServiceBaseUrl() || site;
  try {
    const res = await fetch(`${apiBase}/api/posts?page=0&size=12`, {
      next: { revalidate: 3600 },
      headers: { "User-Agent": "MSA-Blog-LLMs/1.0" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.content || []).filter((post) => post?.id && post.draft !== true);
  } catch {
    return [];
  }
}

export async function GET() {
  const site = getSiteUrl();
  const posts = await recentPosts(site);
  const postLines = posts.length
    ? posts
        .map((post) => {
          const line = excerpt(post.content);
          return `- [${post.title || "Untitled"}](${site}/post/${post.id})${line ? `: ${line}` : ""}`;
        })
        .join("\n")
    : `- 글 목록: ${site}/sitemap.xml`;

  const body = `# MinKowskiM

> A personal log across space and time. MinKowskiM은 개발 글, 소개, CS 노트, 그리고 이 사이트의 구조를 기록하는 블로그입니다.

본문은 한국어와 영어가 함께 있습니다. 글을 인용할 때는 제목과 주소를 그대로 쓰고, 아래 공개 페이지와 발행된 글만 출처로 삼으세요.

## 서고

- [Home](${site}/): 처음 들어오는 화면. 최근 글이 모여 있습니다.
- [All Posts](${site}/post): 발행된 글을 모두 보는 목록입니다.
- [About me](${site}/about): 이 블로그를 쓰는 사람의 소개입니다.
- [CS Notes](${site}/cs): 면접과 실무에 쓰는 CS 개념을 짧게 정리한 노트입니다.
- [System Structure](${site}/structure): 이 사이트가 어떻게 이루어져 있는지 보여 줍니다.

## 최근 글

${postLines}

## 전체 목록

${site}/sitemap.xml

## 제외

로그인, 가입, 임시저장, 글쓰기, 편집, 검색 결과, 운영 화면은 공개 기록이 아닙니다.
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
