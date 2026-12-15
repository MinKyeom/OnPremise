import { Suspense } from "react";
import { getSiteUrl } from "../../config/site";

const site = getSiteUrl();

export const metadata = {
  title: "Search",
  description: "Search MinKowskiM blog posts",
  alternates: { canonical: `${site}/search` },
  robots: { index: false, follow: true },
};

export default function SearchLayout({ children }) {
  return <Suspense fallback={null}>{children}</Suspense>;
}
