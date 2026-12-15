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

export function chooseArchiveBook(href) {
  const book = bookForHref(href);
  if (!book || typeof window === "undefined") return false;
  window.sessionStorage.setItem(ARCHIVE_KEY, "1");
  window.dispatchEvent(new CustomEvent("archive-book-chosen", { detail: { book, href } }));
  return true;
}
