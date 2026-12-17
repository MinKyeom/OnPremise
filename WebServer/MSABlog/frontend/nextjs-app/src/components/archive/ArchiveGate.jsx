"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "../../providers/ThemeProvider";
import { ARCHIVE_KEY } from "./archiveEntry";
import { BookLeaves, pickPageCopies } from "./BookLeaves";
import "./ArchiveGate.css";

const BOOKS = [
  {
    index: "01",
    title: "Home",
    href: "/",
    enterHome: true,
    tone: "cream",
    cut: "folio",
    blurb: "처음 들어오는 화면입니다. 최근 글이 모여 있습니다.",
  },
  {
    index: "02",
    title: "All Posts",
    href: "/post",
    tone: "navy",
    cut: "slim",
    blurb: "블로그에 올린 글을 모두 볼 수 있습니다.",
  },
  {
    index: "03",
    title: "About me",
    href: "/about",
    tone: "black",
    cut: "round",
    blurb: "이 블로그를 쓰는 사람을 소개합니다.",
  },
  {
    index: "04",
    title: "CS Notes",
    href: "/cs",
    tone: "green",
    cut: "ribs",
    blurb: "면접과 실무에 쓰는 CS 개념을 짧게 정리했습니다.",
  },
  {
    index: "05",
    title: "System Structure",
    href: "/structure",
    tone: "burgundy",
    cut: "panel",
    blurb: "이 사이트가 어떻게 이루어져 있는지 보여 줍니다.",
  },
];

const TURN_MS = 1500;

export default function ArchiveGate() {
  const { isDarkMode } = useTheme();
  const router = useRouter();
  const rowRef = useRef(null);
  const caseRef = useRef(null);
  const bookRefs = useRef([]);
  const [open, setOpen] = useState(true);
  const [selected, setSelected] = useState(null);
  const [turning, setTurning] = useState(null);
  const [pageCopies, setPageCopies] = useState(null);
  const [noteBox, setNoteBox] = useState(null);
  const pulledBeforePress = useRef(false);
  const turningLock = useRef(false);
  const enterTimer = useRef(0);

  useLayoutEffect(() => {
    if (window.sessionStorage.getItem(ARCHIVE_KEY) === "1") setOpen(false);
  }, []);

  useEffect(() => () => window.clearTimeout(enterTimer.current), []);

  useEffect(() => {
    const onChoose = (event) => {
      if (event.detail?.book === "home") setOpen(false);
    };
    const onReopen = () => {
      document.documentElement.classList.remove("archive-entered");
      setSelected(null);
      setOpen(true);
    };
    window.addEventListener("archive-book-chosen", onChoose);
    window.addEventListener("archive-reopen", onReopen);
    return () => {
      window.removeEventListener("archive-book-chosen", onChoose);
      window.removeEventListener("archive-reopen", onReopen);
    };
  }, []);

  useEffect(() => {
    if (!open || window.sessionStorage.getItem(ARCHIVE_KEY) === "1") return undefined;
    document.body.classList.add("archive-open");
    return () => document.body.classList.remove("archive-open");
  }, [open]);

  useEffect(() => {
    if (!open || selected == null || turning != null) {
      setNoteBox(null);
      return undefined;
    }

    const place = () => {
      const book = bookRefs.current[selected];
      const shelf = caseRef.current;
      const item = BOOKS[selected];
      if (!book || !shelf || !item) return;
      const bookRect = book.getBoundingClientRect();
      const shelfRect = shelf.getBoundingClientRect();
      const narrow = window.matchMedia("(max-width: 720px)").matches;
      const width = narrow
        ? Math.min(168, Math.max(132, shelfRect.width * 0.46))
        : 196;
      const gap = 14;
      let side = "right";
      let left = bookRect.right - shelfRect.left + gap;
      if (left + width > shelfRect.width - 4) {
        side = "left";
        left = bookRect.left - shelfRect.left - gap - width;
      }
      if (left < 4) {
        const roomRight = shelfRect.right - bookRect.right;
        const roomLeft = bookRect.left - shelfRect.left;
        if (roomRight >= roomLeft) {
          side = "right";
          left = Math.max(4, shelfRect.width - width - 4);
        } else {
          side = "left";
          left = 4;
        }
      }
      const noteHeight = narrow ? 72 : 84;
      const maxTop = Math.max(4, shelfRect.height - noteHeight - 8);
      const top = Math.min(Math.max(4, bookRect.top - shelfRect.top + 18), maxTop);
      setNoteBox((prev) => {
        if (
          prev &&
          prev.left === left &&
          prev.top === top &&
          prev.side === side &&
          prev.width === width &&
          prev.text === item.blurb
        ) {
          return prev;
        }
        return { left, top, side, width, text: item.blurb };
      });
    };

    let frame = 0;
    const follow = () => {
      place();
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    const timer = window.setTimeout(() => cancelAnimationFrame(frame), 460);
    const row = rowRef.current;
    row?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      row?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [open, selected, turning]);

  const beginEnter = (item) => {
    if (turningLock.current) return;
    turningLock.current = true;
    const go = () => {
      window.sessionStorage.setItem(ARCHIVE_KEY, "1");
      if (item.enterHome) {
        document.querySelector(".archive-gate")?.classList.remove("is-turning");
        document.documentElement.classList.add("archive-entered");
        document.body.classList.remove("archive-open");
        setOpen(false);
        return;
      }
      document.documentElement.classList.add("archive-entered");
      router.push(item.href);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      go();
      return;
    }
    setPageCopies(pickPageCopies(4));
    setTurning(BOOKS.indexOf(item));
    enterTimer.current = window.setTimeout(go, TURN_MS);
  };

  if (!open) return null;

  const turningBook = turning == null ? null : BOOKS[turning];

  const scrollRow = (direction) => {
    rowRef.current?.scrollBy({ left: direction * 200, behavior: "smooth" });
  };

  return (
    <div
      className={`archive-gate ${isDarkMode ? "is-dark" : "is-light"}${turningBook ? " is-turning" : ""}`}
      role="dialog"
      aria-label="MinKowskiM 서고"
    >
      <div className="archive-gate__veil" />
      <div className="archive-gate__panel">
        <h2 className="archive-gate__name">MinKowskiM</h2>

        <div className="archive-stage">
          <button
            type="button"
            className="archive-arrow"
            onClick={() => scrollRow(-1)}
            aria-label="이전 책"
          >
            ‹
          </button>

          <div className="archive-case" ref={caseRef}>
            {noteBox && turningBook == null && (
              <p
                id="archive-book-note"
                className={`archive-note is-${noteBox.side}`}
                style={{ left: noteBox.left, top: noteBox.top, width: noteBox.width }}
              >
                {noteBox.text}
              </p>
            )}
            <div className="archive-books" ref={rowRef}>
              {BOOKS.map((item, index) => {
                const pulled = index === selected;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    ref={(node) => {
                      bookRefs.current[index] = node;
                    }}
                    className={`archive-book tone-${item.tone} spine-${item.cut}${pulled ? " is-pulled" : ""}`}
                    aria-describedby={pulled ? "archive-book-note" : undefined}
                    aria-label={`${item.title} 책 뽑기`}
                    onPointerEnter={(event) => {
                      if (turningLock.current || event.pointerType === "touch") return;
                      setSelected(index);
                    }}
                    onPointerDown={() => {
                      if (turningLock.current) return;
                      pulledBeforePress.current = selected === index;
                      setSelected(index);
                    }}
                    onClick={(event) => {
                      event.preventDefault();
                      if (turningLock.current || !pulledBeforePress.current) return;
                      beginEnter(item);
                    }}
                  >
                    <span className="archive-book__foil">
                      <span className="archive-book__index">{item.index}</span>
                      <span className="archive-book__rule" />
                      <span className="archive-book__title">{item.title}</span>
                      <span className="archive-book__rule" />
                    </span>
                    <span className="archive-book__pages" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
            <div className="archive-plank">
              <p className="archive-shelf__name">A personal log across space and time.</p>
            </div>
          </div>

          <button
            type="button"
            className="archive-arrow"
            onClick={() => scrollRow(1)}
            aria-label="다음 책"
          >
            ›
          </button>
        </div>
      </div>
      {turningBook && (
        <div className="archive-turn" aria-hidden="true">
          <div className="archive-turn__veil" />
          <div className="archive-turn__book">
            {pageCopies && <BookLeaves copies={pageCopies} />}
            <div className={`archive-turn__cover tone-${turningBook.tone}`}>
              <span className="archive-turn__index">{turningBook.index}</span>
              <span className="archive-turn__title">{turningBook.title}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
