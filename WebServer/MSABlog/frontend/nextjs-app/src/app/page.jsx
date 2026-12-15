// app/page.jsx (Server Component)
export const dynamic = "force-dynamic";

import { fetchPosts, fetchPopularPosts } from "../services/api/posts";
import PostCard from "../components/Post/PostCard";
import HeroPathWrite from "../components/Hero/HeroPathWrite";
import { TITLE_VIEWBOX } from "../config/heroSvgConstants";
import TITLE_PATHS from "../data/textTitlePaths.json";
import SUBTITLE_PATHS from "../data/textSubtitlePaths.json";
import "../styles/globals.css";
import "../styles/HomePage.css";
import Link from "next/link";
import ArchiveGate from "../components/archive/ArchiveGate";
import { getSiteUrl } from "../config/site";

const siteUrl = getSiteUrl();
const siteDescription =
  "A personal log across space and time. MinKowskiM은 개발 글, 소개, CS 노트, 그리고 이 사이트의 구조를 기록합니다.";

// SVG path 필기 순서 후 부제 시작 (textTitlePaths.json 획 개수와 동기화)
const TOTAL_LOOP = 28;
const TITLE_PATH_COUNT = TITLE_PATHS.length;
const STEP_TITLE = 0.4;
const DRAW_PHASE_RATIO = 0.18;
const SUBTITLE_START_DELAY =
  (TITLE_PATH_COUNT - 1) * STEP_TITLE + DRAW_PHASE_RATIO * TOTAL_LOOP;

// 🌟 수정: 한국어 우선 SEO 메타데이터 개선
export const metadata = {
  title: {
    absolute: "MinKowskiM | A personal log across space and time.",
  },
  description: siteDescription,
  keywords: ["MinKowskiM", "development", "tech", "blog", "CS", "MSA"],
  alternates: {
    canonical: `${siteUrl}/`,
  },
};

// 날짜 포맷팅 헬퍼 함수
const formatDate = (dateString) => {
  // 🌟 수정: 한국어 포맷으로 변경
  return new Date(dateString).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

// 포스트 목록 데이터를 서버에서 미리 가져옵니다. (최신 6개만)
async function getRecentPosts() {
  // 페이지는 0 (첫 페이지), 사이즈는 6
  try {
    const data = await fetchPosts(0, 6);
    return data.content || [];
  } catch (error) {
    console.error("홈 페이지에서 포스트를 가져오는 데 실패했습니다.", error);
    return [];
  }
}

async function getPopularPosts() {
  try {
    return await fetchPopularPosts(6);
  } catch (error) {
    console.error("인기글을 가져오는 데 실패했습니다.", error);
    return [];
  }
}

export default async function HomePage() {
  const [recentPosts, popularPosts] = await Promise.all([
    getRecentPosts(),
    getPopularPosts(),
  ]);

  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        name: "MinKowskiM",
        alternateName: "A personal log across space and time",
        description: siteDescription,
        url: siteUrl,
        inLanguage: ["ko", "en"],
        publisher: { "@id": `${siteUrl}/#person` },
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${siteUrl}/search?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      {
        "@type": "Blog",
        "@id": `${siteUrl}/#blog`,
        name: "MinKowskiM",
        description: siteDescription,
        url: `${siteUrl}/post`,
        publisher: { "@id": `${siteUrl}/#person` },
        blogPost: recentPosts.slice(0, 6).map((post) => ({
          "@type": "BlogPosting",
          headline: post.title,
          url: `${siteUrl}/post/${post.id}`,
          datePublished: post.createdAt,
        })),
      },
      {
        "@type": "Person",
        "@id": `${siteUrl}/#person`,
        name: "MinKowskiM",
        url: `${siteUrl}/about`,
        sameAs: ["https://github.com/minkyeom", "https://mikysdailylife.com/"],
      },
      {
        "@type": "ItemList",
        name: "MinKowskiM library",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", url: siteUrl, description: "처음 들어오는 화면입니다. 최근 글이 모여 있습니다." },
          { "@type": "ListItem", position: 2, name: "All Posts", url: `${siteUrl}/post`, description: "블로그에 올린 글을 모두 볼 수 있습니다." },
          { "@type": "ListItem", position: 3, name: "About me", url: `${siteUrl}/about`, description: "이 블로그를 쓰는 사람을 소개합니다." },
          { "@type": "ListItem", position: 4, name: "CS Notes", url: `${siteUrl}/cs`, description: "면접과 실무에 쓰는 CS 개념을 짧게 정리했습니다." },
          { "@type": "ListItem", position: 5, name: "System Structure", url: `${siteUrl}/structure`, description: "이 사이트가 어떻게 이루어져 있는지 보여 줍니다." },
        ],
      },
    ],
  };

  return (
    <div className="homepage-wrapper">
      <ArchiveGate />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }} />
      <div className="homepage-container">
        <section className="hero-section">
          <HeroPathWrite
            viewBox={TITLE_VIEWBOX}
            paths={TITLE_PATHS}
            stepDelay={STEP_TITLE}
            startDelay={0}
            className="hero-title"
            as="h1"
            label="MinKowskiM"
            maskStrokeWidth={3}
          />
          <HeroPathWrite
            viewBox={SUBTITLE_PATHS.viewBox}
            pathsByChar={SUBTITLE_PATHS.byChar}
            stepDelay={0.1}
            startDelay={SUBTITLE_START_DELAY}
            className="hero-subtitle"
            as="p"
            label="A personal log across space and time."
            maskStrokeWidth={2.6}
          />
          <Link href="/post" className="btn-primary">
            View all posts &rarr;
          </Link>
        </section>

      {/* 2. 최신 포스트 섹션 */}
      <section className="latest-posts-section library-shelf">
        {/* 🌟 UI 텍스트 한국어 우선 */}
        <h2 className="section-title">Recent Posts</h2>
        {/* <h2 className="section-title cursive-title">Recent Post</h2> */}

        {recentPosts.length > 0 ? (
          <div className="post-list">
            {recentPosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          /* 🌟 UI 텍스트 한국어 우선 */
          <p className="no-posts">No posts yet.</p>
        )}
      </section>

      {/* 3. Popular Posts (by view count, top 6) */}
      <section className="category-section popular-posts-section library-shelf">
        <h2 className="section-title">Popular Posts</h2>
        {popularPosts.length > 0 ? (
          <div className="post-list post-list-popular">
            {popularPosts.map((post) => (
              <PostCard key={post.id} post={post} showViewCount />
            ))}
          </div>
        ) : (
          <p className="no-posts">No popular posts yet.</p>
        )}
      </section>
      </div>
    </div>
  );
}
