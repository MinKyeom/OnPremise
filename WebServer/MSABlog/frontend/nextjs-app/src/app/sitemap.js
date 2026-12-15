// Dynamic sitemap for public MSA blog pages.
import { getSiteUrl } from "../config/site";
import { postServiceBaseUrl } from "../config/apiBase";

const PAGE_SIZE = 100;
const MAX_PAGES = 50;

async function fetchPublishedPosts(apiBase) {
  const posts = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await fetch(`${apiBase}/api/posts?page=${page}&size=${PAGE_SIZE}`, {
      next: { revalidate: 3600 },
      headers: { "User-Agent": "MSA-Blog-Sitemap/1.0" },
    });
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (!res.ok || !ct.includes("application/json")) {
      throw new Error(`unexpected response ${res.status} ${ct}`);
    }
    const data = await res.json();
    const content = Array.isArray(data.content) ? data.content : [];
    posts.push(...content.filter((post) => post?.id && post.draft !== true));
    if (data.last === true || content.length < PAGE_SIZE) break;
  }
  return posts;
}

export default async function sitemap() {
  const BASE = getSiteUrl();
  const apiBase = postServiceBaseUrl() || BASE;
  const staticPages = [
    { url: `${BASE}/`, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/post`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/about`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/cs`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/structure`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];

  let postUrls = [];
  try {
    const posts = await fetchPublishedPosts(apiBase);
    postUrls = posts.map((post) => ({
      url: `${BASE}/post/${post.id}`,
      lastModified: post.updatedAt
        ? new Date(post.updatedAt)
        : new Date(post.createdAt || Date.now()),
      changeFrequency: "weekly",
      priority: 0.8,
    }));
  } catch (error) {
    console.warn("Sitemap: could not fetch posts", error?.message);
  }

  return [...staticPages, ...postUrls];
}
