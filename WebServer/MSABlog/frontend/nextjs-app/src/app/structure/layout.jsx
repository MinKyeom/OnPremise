import { getSiteUrl } from "../../config/site";

const site = getSiteUrl();

export const metadata = {
  title: "System Structure",
  description:
    "MinKowskiM 사이트가 어떻게 이루어져 있는지 보여 줍니다. 단계를 누르면 관련 글을 볼 수 있습니다.",
  alternates: { canonical: `${site}/structure` },
  openGraph: {
    title: "System Structure",
    description:
      "MinKowskiM 사이트가 어떻게 이루어져 있는지 보여 줍니다.",
    url: `${site}/structure`,
    type: "article",
  },
};

export default function StructureLayout({ children }) {
  return children;
}
