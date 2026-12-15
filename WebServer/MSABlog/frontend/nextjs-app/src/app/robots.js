// robots.txt for the public blog. AI crawlers stay allowed so the posts can be cited.
import { getSiteUrl } from "../config/site";

const PRIVATE_PATHS = [
  "/api/",
  "/backoffice",
  "/apps/",
  "/signin",
  "/signup",
  "/find-password",
  "/find-username",
  "/post/new",
  "/post/drafts",
  "/about/edit",
  "/cs/edit",
  "/search",
];

export default function robots() {
  const BASE = getSiteUrl();
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    ],
    sitemap: `${BASE}/sitemap.xml`,
  };
}
