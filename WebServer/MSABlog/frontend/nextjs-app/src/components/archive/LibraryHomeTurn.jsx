"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "../../providers/ThemeProvider";
import { BookLeaves, pickPageCopies } from "./BookLeaves";

const TONES = ["cream", "navy", "green", "burgundy", "olive", "slate"];
const TURN_MS = 1500;
const BOOK_LINK = "a.post-card, a.search-result-card, .related-posts a";

export default function LibraryHomeTurn() {
  const router = useRouter();
  const pathname = usePathname();
  const { isDarkMode } = useTheme();
  const [book, setBook] = useState(null);
  const lock = useRef(false);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    window.clearTimeout(timer.current);
    lock.current = false;
    setBook(null);
  }, [pathname]);

  useEffect(() => {
    const onClick = (event) => {
      const link = event.target.closest?.(BOOK_LINK);
      if (!link) return;
      if (lock.current) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!document.documentElement.classList.contains("reading-library")) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const href = link.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      event.preventDefault();
      event.stopPropagation();
      lock.current = true;
      const title =
        link.querySelector(".post-card__title, .search-result-card__title")?.textContent?.trim()
        || link.textContent?.trim()
        || "Untitled";
      const row = link.closest(".post-list, .post-grid, .search-results-list, .related-posts");
      const cards = row ? [...row.querySelectorAll(BOOK_LINK)] : [link];
      const index = Math.max(0, cards.indexOf(link));
      setBook({
        title,
        tone: TONES[index % TONES.length],
        copies: pickPageCopies(4),
      });
      timer.current = window.setTimeout(() => router.push(href), TURN_MS);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);

  if (!book) return null;

  return createPortal(
    <div className={`archive-turn ${isDarkMode ? "is-dark" : "is-light"}`} aria-hidden="true">
      <div className="archive-turn__veil" />
      <div className="archive-turn__book">
        <BookLeaves copies={book.copies} />
        <div className={`archive-turn__cover tone-${book.tone}`}>
          <span className="archive-turn__title">{book.title}</span>
        </div>
      </div>
    </div>,
    document.body
  );
}
