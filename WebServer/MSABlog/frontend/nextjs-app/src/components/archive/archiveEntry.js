export const ARCHIVE_KEY = "msa-archive-entered";

export function bookForHref(href) {
  if (!href) return null;
  const path = href.split("?")[0].split("#")[0];
  if (path === "/") return "home";
  if (path === "/post" || path.startsWith("/post/") || path === "/search") return "posts";
  if (path === "/about" || path.startsWith("/about/")) return "about";
  if (path === "/cs" || path.startsWith("/cs/")) return "cs";
  if (path === "/structure" || path.startsWith("/structure/")) return "structure";
  return null;
}

export function reopenArchive() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(ARCHIVE_KEY);
  document.documentElement.classList.remove("archive-entered");
  window.dispatchEvent(new CustomEvent("archive-reopen"));
}

export function sealArchiveEntered() {
  if (typeof window === "undefined") return;
  try {
    if (window.sessionStorage.getItem(ARCHIVE_KEY) === "1") {
      document.documentElement.classList.add("archive-entered");
    }
  } catch {
    /* 저장소를 못 읽으면 서고를 그대로 둔다 */
  }
}

export function chooseArchiveBook(href) {
  const book = bookForHref(href);
  if (!book || typeof window === "undefined") return false;
  window.sessionStorage.setItem(ARCHIVE_KEY, "1");
  document.documentElement.classList.add("archive-entered");
  if (book === "home" && !document.querySelector(".archive-gate.is-turning")) {
    document.body.classList.remove("archive-open");
  }
  window.dispatchEvent(new CustomEvent("archive-book-chosen", { detail: { book, href } }));
  return true;
}
