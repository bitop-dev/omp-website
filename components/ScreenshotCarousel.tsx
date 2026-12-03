"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type TouchEvent } from "react";
import { ChevronLeft, ChevronRight, Image as ImageIcon } from "./icons";

export type CarouselCategory = "workspace" | "teams" | "governance" | "admin";

export type CarouselSlide = {
  slot: string;
  title: string;
  category: CarouselCategory;
  featured?: boolean;
  alt: string;
  caption: string;
  src?: string;
  width?: number;
  height?: number;
  expectedFile: string;
};

type FilterKey = "all" | "featured" | CarouselCategory;

const CATEGORY_LABELS: Record<CarouselCategory, string> = {
  workspace: "Workspace",
  teams: "Teams",
  governance: "Governance",
  admin: "Admin",
};

const FILTER_ORDER: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All screenshots" },
  { key: "featured", label: "Highlights" },
  { key: "workspace", label: "Workspace" },
  { key: "teams", label: "Teams & servers" },
  { key: "governance", label: "Approvals & governance" },
  { key: "admin", label: "Administration" },
];

/**
 * Interactive, accessible screenshot carousel covering every web UI capture,
 * with category filters, keyboard and touch-swipe navigation, a lazy-loaded
 * thumbnail filmstrip, and a native <dialog> lightbox with next/prev and
 * fit/actual-size zoom.
 */
export function ScreenshotCarousel({ slides }: { slides: CarouselSlide[] }) {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [index, setIndex] = useState(0);

  // Lightbox state
  const [zoomOpen, setZoomOpen] = useState(false);
  const [actual, setActual] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const zoomImgRef = useRef<HTMLImageElement>(null);
  const anchor = useRef({ x: 0.5, y: 0 });
  const touchStartX = useRef<number | null>(null);
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = {
      all: slides.length,
      featured: 0,
      workspace: 0,
      teams: 0,
      governance: 0,
      admin: 0,
    };
    for (const s of slides) {
      if (s.featured) c.featured += 1;
      c[s.category] += 1;
    }
    return c;
  }, [slides]);

  const visible = useMemo(() => {
    if (filter === "all") return slides;
    if (filter === "featured") return slides.filter((s) => s.featured);
    return slides.filter((s) => s.category === filter);
  }, [filter, slides]);

  const safeIndex = visible.length > 0 ? Math.min(index, visible.length - 1) : 0;
  const current = visible[safeIndex];

  const selectFilter = useCallback((next: FilterKey) => {
    setFilter(next);
    setIndex(0);
    setActual(false);
  }, []);

  const goTo = useCallback(
    (nextIndex: number) => {
      if (visible.length === 0) return;
      const wrapped = ((nextIndex % visible.length) + visible.length) % visible.length;
      setIndex(wrapped);
      setActual(false);
    },
    [visible.length],
  );

  const prev = useCallback(() => goTo(safeIndex - 1), [goTo, safeIndex]);
  const next = useCallback(() => goTo(safeIndex + 1), [goTo, safeIndex]);

  // Keep active thumbnail centered in the scrollable filmstrip.
  useEffect(() => {
    const el = thumbRefs.current[safeIndex];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [safeIndex, filter]);

  // Open native modal dialog when lightbox activates.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!zoomOpen || !dialog || dialog.open) return;
    dialog.showModal();
    closeRef.current?.focus();
  }, [zoomOpen]);

  // Scroll enlarged image to clicked point when switching to actual size.
  useEffect(() => {
    const scroller = scrollerRef.current;
    const img = zoomImgRef.current;
    if (!actual || !scroller || !img) return;
    const { x, y } = anchor.current;
    scroller.scrollLeft = img.offsetLeft + x * img.offsetWidth - scroller.clientWidth / 2;
    scroller.scrollTop = img.offsetTop + y * img.offsetHeight - scroller.clientHeight / 2;
  }, [actual]);

  const closeZoom = useCallback(() => dialogRef.current?.close(), []);

  const onDialogClose = useCallback(() => {
    setZoomOpen(false);
    setActual(false);
    triggerRef.current?.focus();
  }, []);

  const toggleActual = useCallback((point?: { x: number; y: number }) => {
    anchor.current = point ?? { x: 0.5, y: 0 };
    setActual((v) => !v);
  }, []);

  const onZoomImgClick = (e: MouseEvent<HTMLImageElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    toggleActual(
      e.detail === 0 ? undefined : { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height },
    );
  };

  const onDialogClick = (e: MouseEvent<HTMLDialogElement>) => {
    const target = e.target as HTMLElement;
    if (target === e.currentTarget || target.hasAttribute("data-backdrop")) closeZoom();
  };

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "Home") {
        e.preventDefault();
        goTo(0);
      } else if (e.key === "End") {
        e.preventDefault();
        goTo(visible.length - 1);
      }
    },
    [goTo, next, prev, visible.length],
  );

  const onTouchStart = (e: TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 40) return;
    if (delta > 0) prev();
    else next();
  };

  if (!current) return null;

  const w = current.width ?? 1440;
  const h = current.height ?? 900;
  const reserved = current.caption ? "10.5rem" : "6.5rem";
  const fitWidth = `min(${w}px, calc(100vw - 2rem), calc((100dvh - ${reserved}) * ${w / h}))`;

  const controlBtn =
    "inline-flex items-center justify-center gap-1.5 rounded-control border border-brand-border-strong bg-brand-surface-raised px-3 py-1.5 text-sm font-medium text-brand-text shadow-brand-1 transition-colors hover:bg-brand-surface-hover";

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Open MCP Portal web interface screenshots"
      onKeyDown={onKeyDown}
      className="mt-10"
    >
      {/* Category filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div role="tablist" aria-label="Filter screenshots by section" className="flex flex-wrap gap-2">
          {FILTER_ORDER.filter((f) => counts[f.key] > 0).map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectFilter(f.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                  active
                    ? "border-brand-primary bg-brand-primary text-brand-primary-contrast shadow-brand-1"
                    : "border-brand-border-emphasis bg-brand-surface text-brand-muted hover:bg-brand-surface-hover hover:text-brand-text"
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[0.7rem] leading-none tabular-nums ${
                    active ? "bg-brand-primary-contrast/20 text-brand-primary-contrast" : "bg-brand-surface-sunken text-brand-subtle"
                  }`}
                >
                  {counts[f.key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span aria-live="polite" aria-atomic="true" className="text-sm font-medium tabular-nums text-brand-muted">
            {safeIndex + 1} / {visible.length}
          </span>
          <button type="button" onClick={prev} aria-label="Previous screenshot" className={controlBtn}>
            <ChevronLeft className="size-4" />
            <span className="sr-only sm:not-sr-only">Prev</span>
          </button>
          <button type="button" onClick={next} aria-label="Next screenshot" className={controlBtn}>
            <span className="sr-only sm:not-sr-only">Next</span>
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      {/* Active slide stage */}
      <figure
        aria-roledescription="slide"
        aria-label={`${safeIndex + 1} of ${visible.length}: ${current.title}`}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className="mt-6"
      >
        <div className="relative overflow-hidden rounded-card border border-brand-border-emphasis bg-brand-surface shadow-brand-3">
          {current.src ? (
            <button
              ref={triggerRef}
              type="button"
              aria-label={`Enlarge screenshot: ${current.alt}`}
              aria-haspopup="dialog"
              onClick={() => setZoomOpen(true)}
              className="group relative block aspect-[1440/900] w-full cursor-zoom-in bg-brand-surface-sunken focus-visible:outline-offset-[-4px]"
            >
              <img
                key={current.slot}
                src={current.src}
                width={w}
                height={h}
                alt={current.alt}
                decoding="async"
                className="block h-full w-full object-contain"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-control border border-brand-border-strong bg-brand-surface-raised/90 px-2.5 py-1.5 text-xs font-medium text-brand-text opacity-85 shadow-brand-1 backdrop-blur-xs transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-4-4M11 8v6M8 11h6" />
                </svg>
                Enlarge
              </span>
            </button>
          ) : (
            <div
              role="img"
              aria-label={`Screenshot placeholder: ${current.alt}`}
              data-missing-screenshot={`${current.expectedFile}.png`}
              className="placeholder-stripes flex aspect-[1440/900] w-full flex-col items-center justify-center gap-3 p-6 text-center"
            >
              <span className="flex size-10 items-center justify-center rounded-md border border-brand-border-emphasis bg-brand-surface text-brand-text">
                <ImageIcon className="size-5" />
              </span>
              <span className="text-sm font-medium text-brand-text">Screenshot coming soon</span>
              <code className="rounded-xs bg-brand-surface px-2 py-0.5 font-mono text-xs break-all text-brand-muted ring-1 ring-brand-border-emphasis">
                {current.expectedFile}.png
              </code>
            </div>
          )}

          {/* Side overlay arrows on medium+ viewports */}
          <button
            type="button"
            onClick={prev}
            aria-label="Previous screenshot"
            className="hidden sm:flex absolute top-1/2 left-3 -translate-y-1/2 size-10 items-center justify-center rounded-full border border-brand-border-strong bg-brand-surface-raised/90 text-brand-text shadow-brand-2 backdrop-blur-xs transition-colors hover:bg-brand-surface-hover"
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="Next screenshot"
            className="hidden sm:flex absolute top-1/2 right-3 -translate-y-1/2 size-10 items-center justify-center rounded-full border border-brand-border-strong bg-brand-surface-raised/90 text-brand-text shadow-brand-2 backdrop-blur-xs transition-colors hover:bg-brand-surface-hover"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>

        {/* Title & caption bar */}
        <figcaption className="mt-4 flex flex-col gap-1.5 rounded-card border border-brand-border bg-brand-surface px-5 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-primary-subtle px-2 py-0.5 text-xs font-medium text-brand-primary-subtle-text">
                {CATEGORY_LABELS[current.category]}
              </span>
              <h3 className="text-base font-semibold text-brand-text">{current.title}</h3>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-brand-muted">{current.caption}</p>
          </div>
          <p className="shrink-0 text-xs text-brand-subtle">
            Use arrow keys or swipe to browse all {visible.length} screens
          </p>
        </figcaption>
      </figure>

      {/* Lazy-loaded thumbnail filmstrip */}
      <div
        role="list"
        aria-label="Screenshot thumbnails"
        className="mt-5 flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]"
      >
        {visible.map((slide, i) => {
          const active = i === safeIndex;
          return (
            <button
              key={slide.slot}
              ref={(el) => {
                thumbRefs.current[i] = el;
              }}
              type="button"
              role="listitem"
              aria-label={`Show screenshot ${i + 1} of ${visible.length}: ${slide.title}`}
              aria-current={active ? "true" : undefined}
              onClick={() => goTo(i)}
              className={`group flex w-36 shrink-0 flex-col overflow-hidden rounded-control border text-left transition-all sm:w-40 ${
                active
                  ? "border-brand-primary ring-2 ring-brand-primary bg-brand-surface shadow-brand-2"
                  : "border-brand-border-emphasis bg-brand-surface/80 opacity-80 hover:opacity-100 hover:border-brand-border-strong"
              }`}
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-brand-surface-sunken">
                {slide.src ? (
                  <img
                    src={slide.src}
                    width={slide.width ?? 1440}
                    height={slide.height ?? 900}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="block h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="placeholder-stripes h-full w-full" />
                )}
                <span className="absolute top-1 left-1 rounded-xs bg-brand-bg/85 px-1.5 py-0.5 text-[0.65rem] font-medium tabular-nums text-brand-text">
                  {i + 1}
                </span>
              </div>
              <span className="truncate px-2 py-1.5 text-xs font-medium text-brand-text">
                {slide.title}
              </span>
            </button>
          );
        })}
      </div>

      {/* Native modal lightbox with prev/next carousel navigation and fit/actual zoom */}
      <dialog
        ref={dialogRef}
        data-zoom=""
        aria-label={`${current.title}: ${current.alt}`}
        onClose={onDialogClose}
        onClick={onDialogClick}
        onKeyDown={onKeyDown}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        className="fixed inset-0 m-0 h-dvh max-h-none w-dvw max-w-none overflow-hidden border-0 bg-brand-bg/92 p-0 text-brand-text backdrop-blur-sm"
      >
        {zoomOpen && current.src ? (
          <div className="flex h-full w-full flex-col">
            <div data-backdrop="" className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => toggleActual()} aria-pressed={actual} className={controlBtn}>
                  {actual ? "Fit to screen" : "Actual size"}
                </button>
                <button type="button" onClick={prev} aria-label="Previous screenshot" className={controlBtn}>
                  <ChevronLeft className="size-4" />
                  Prev
                </button>
                <button type="button" onClick={next} aria-label="Next screenshot" className={controlBtn}>
                  Next
                  <ChevronRight className="size-4" />
                </button>
                <span className="ml-1 text-xs font-medium tabular-nums text-brand-muted sm:text-sm">
                  {safeIndex + 1} / {visible.length} — {current.title}
                </span>
              </div>
              <button ref={closeRef} type="button" onClick={closeZoom} className={controlBtn}>
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
                Close
              </button>
            </div>

            <div
              ref={scrollerRef}
              data-backdrop=""
              tabIndex={actual ? 0 : undefined}
              role={actual ? "region" : undefined}
              aria-label={actual ? `Enlarged screenshot, scrollable: ${current.alt}` : undefined}
              className="flex min-h-0 flex-1 overflow-auto overscroll-contain px-4 pb-2"
            >
              <img
                ref={zoomImgRef}
                src={current.src}
                alt={current.alt}
                width={w}
                height={h}
                decoding="async"
                onClick={onZoomImgClick}
                style={{ width: actual ? `${w}px` : fitWidth, height: "auto" }}
                className={`m-auto block max-w-none shrink-0 rounded-card border border-brand-border-emphasis bg-brand-surface object-contain shadow-brand-3 ${
                  actual ? "cursor-zoom-out" : "cursor-zoom-in"
                }`}
              />
            </div>

            {current.caption ? (
              <p data-backdrop="" className="shrink-0 px-4 pt-1 pb-4 text-center text-sm text-brand-muted">
                <span className="mx-auto block max-w-prose">{current.caption}</span>
              </p>
            ) : (
              <div data-backdrop="" className="h-3 shrink-0" />
            )}
          </div>
        ) : null}
      </dialog>
    </div>
  );
}
