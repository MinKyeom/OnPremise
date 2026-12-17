// app/post/[id]/page.jsx (Server Component)

import Link from "next/link";
import { fetchPostById } from "../../../services/api/posts";
import Comments from "../../../components/Comments/Comments";
import MarkdownRenderer from "../../../components/MarkdownRenderer";
import PostActions from "./PostActions";
import RelatedPosts from "../../../components/Post/RelatedPosts";
import ReadingProgress from "../../../components/Post/ReadingProgress";
import TableOfContents from "../../../components/Post/TableOfContents";
import "../../../styles/globals.css";
import { notFound } from "next/navigation";
import { getSiteUrl } from "../../../config/site";

function plainExcerpt(content, max = 160) {
  const text = (content || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>|-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "MinKowskiM의 글입니다.";
  return text.length > max ? `${text.slice(0, max).trim()}…` : text;
}

function absoluteMedia(url, site) {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url)) return url;
  return `${site}${url.startsWith("/") ? "" : "/"}${url}`;
}

function socialImage(url, site) {
  const abs = absoluteMedia(url, site);
  if (abs && !/\.svg(?:$|\?)/i.test(abs)) return abs;
  return `${site}/og.png`;
}

// 날짜 포맷팅 헬퍼 함수
const formatDate = (dateString) => {
  // 🌟 수정: 한국어 포맷으로 변경
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

// 동적 경로 세그먼트 (id)를 받아 데이터를 가져옵니다.
async function getPost(id) {
  try {
    const data = await fetchPostById(id);
    return data;
  } catch (error) {
    console.error("서버에서 포스트를 가져오는 데 실패했습니다.:", error);
    return null;
  }
}

// 🌟 동적 메타데이터 생성 함수 (한국어 우선)
export async function generateMetadata({ params }) {
  const post = await getPost(params.id);

  if (!post) {
    return {
      title: "Post not found",
      description: "The requested post could not be found.",
      robots: { index: false, follow: false },
    };
  }

  if (post.draft) {
    return {
      title: post.title || "Draft",
      robots: { index: false, follow: false },
    };
  }

  const title = post.title || "Untitled";
  const description = plainExcerpt(post.content);
  const site = getSiteUrl();
  const canonicalUrl = `${site}/post/${post.id}`;
  const image = socialImage(post.cardCoverImageUrl, site);
  return {
    title,
    description,
    keywords: [...(post.tagNames || []), post.categoryName].filter(Boolean),
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "article",
      publishedTime: post.createdAt,
      modifiedTime: post.updatedAt || post.createdAt,
      ...(image ? { images: [{ url: image, alt: title }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
    robots: { index: true, follow: true },
  };
}

export default async function PostDetailPage({ params }) {
  const postId = params.id;
  const post = await getPost(postId);

  if (!post) {
    notFound();
  }

  // 포스트 작성자 ID
  const postAuthorId = post.authorId;
  const site = getSiteUrl();
  const canonicalUrl = `${site}/post/${post.id}`;
  const description = plainExcerpt(post.content);
  const image = socialImage(post.cardCoverImageUrl, site);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title || "Untitled",
    description,
    datePublished: post.createdAt,
    dateModified: post.updatedAt || post.createdAt,
    author: {
      "@type": "Person",
      name: post.authorNickname || "MinKowskiM",
      url: `${site}/about`,
    },
    url: canonicalUrl,
    mainEntityOfPage: canonicalUrl,
    ...(image ? { image } : {}),
    ...(post.categoryName ? { articleSection: post.categoryName } : {}),
    keywords: (post.tagNames || []).join(", ") || undefined,
    publisher: { "@type": "Organization", name: "MinKowskiM", url: site },
    isPartOf: { "@type": "Blog", name: "MinKowskiM", url: `${site}/post` },
  };

  return (
    <div className="post-detail-container">
      <ReadingProgress />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <article>
        {/* 1. 포스트 제목 및 메타 정보 */}
        <h1 className="post-detail-title">
          {/* 🌟 UI 텍스트 한국어 우선: 제목 없음 */}
          {post.title || "Untitled"}
        </h1>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "30px",
            borderBottom: "1px solid var(--color-border)",
            paddingBottom: "15px",
          }}
        >
          <span style={{ color: "var(--color-text-sub)" }}>
            Author:{" "}
            <span style={{ fontWeight: 600, color: "var(--color-accent)" }}>
              {post.authorNickname || "Unknown"}
            </span>
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: "0.9em", color: "var(--color-text-sub)" }}>
            <span title="View count">
              Views: <strong style={{ color: "var(--color-text-main)" }}>{post.viewCount ?? 0}</strong>
            </span>
            <span>
              {formatDate(post.createdAt)}
            </span>
          </div>
        </div>

        {/* 2. 수정/삭제 버튼 (Client Component) */}
        <PostActions postId={postId} postAuthorId={postAuthorId} />

        {/* 2-1. 목차 (헤딩이 있을 때만 표시) */}
        <TableOfContents content={post.content || ""} />

        {/* 3. 포스트 내용 (Markdown 렌더링, 코드 하이라이팅·헤딩 id 적용) */}
        <div style={{ marginTop: "40px", paddingBottom: "40px" }}>
          <MarkdownRenderer content={post.content || ""} />
        </div>

        {/* 4. 카테고리 및 태그 */}
        <div
          style={{
            borderTop: "1px solid var(--color-border)",
            paddingTop: "20px",
          }}
        >
          <p
            style={{
              margin: "0",
              color: "var(--color-text-sub)",
              fontWeight: 600,
            }}
          >
            {/* 🌟 UI 텍스트 한국어 우선: 카테고리 */}# 카테고리:{" "}
            <span
              className="tag-badge"
              style={{
                backgroundColor: "var(--color-secondary)",
                color: "var(--color-accent)",
              }}
            >
              {/* 🌟 UI 텍스트 한국어 우선: 미분류 */}
              {post.categoryName || "미분류"}
            </span>
          </p>
          <p
            style={{
              margin: "10px 0 0 0",
              color: "var(--color-text-sub)",
              fontWeight: 600,
            }}
          >
            {/* 🌟 UI 텍스트 한국어 우선: 태그 */}# 태그:{" "}
            {post.tagNames?.length > 0 ? (
              post.tagNames.map((tagName) => (
                <span key={tagName} className="tag-badge">
                  {tagName}
                </span>
              ))
            ) : (
              /* 🌟 UI 텍스트 한국어 우선: 태그 없음 */
              <span>태그 없음</span>
            )}
          </p>
        </div>

        {/* 5. 연관 포스트 (벡터 검색 기반, Client Component) */}
        <RelatedPosts postId={post.id} />

        {/* 6. 댓글 섹션 (Client Component) */}
        <Comments postId={postId} />
      </article>
    </div>
  );
}
