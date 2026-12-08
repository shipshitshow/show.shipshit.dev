'use client';

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  EyeOff,
  Heart,
  List,
  Maximize,
  MessageCircle,
  Minimize,
  StickyNote,
} from 'lucide-react';
import Link from 'next/link';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  splitTweetText,
  type TweetSlide,
  type TweetSlideBody,
  type TweetSlideMedia,
} from '@/lib/tweet-slider';

const DATE_FORMATTER = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const COUNT_FORMATTER = new Intl.NumberFormat('en', { notation: 'compact' });

function hiddenKey(date: string) {
  return `sss:tweet-slider:hidden:${date}`;
}

/** Listeners for same-tab writes, which the `storage` event does not report. */
const hiddenListeners = new Set<() => void>();

function subscribeHidden(onChange: () => void) {
  hiddenListeners.add(onChange);
  window.addEventListener('storage', onChange);
  return () => {
    hiddenListeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readHiddenRaw(date: string): string | null {
  try {
    return window.localStorage.getItem(hiddenKey(date));
  } catch {
    return null;
  }
}

function parseHidden(raw: string | null): string[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeHidden(date: string, ids: string[]) {
  try {
    window.localStorage.setItem(hiddenKey(date), JSON.stringify(ids));
  } catch {}
  for (const listener of hiddenListeners) listener();
}

function subscribeHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function textSize(length: number, hasMedia: boolean): string {
  if (hasMedia) {
    if (length < 120) return 'text-[clamp(1.75rem,3.2vw,3.75rem)]';
    if (length < 240) return 'text-[clamp(1.5rem,2.6vw,3rem)]';
    return 'text-[clamp(1.25rem,2vw,2.5rem)]';
  }
  if (length < 100) return 'text-[clamp(2.25rem,5vw,6rem)]';
  if (length < 200) return 'text-[clamp(2rem,3.8vw,4.5rem)]';
  if (length < 300) return 'text-[clamp(1.75rem,3vw,3.5rem)]';
  return 'text-[clamp(1.5rem,2.3vw,2.75rem)]';
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : DATE_FORMATTER.format(date);
}

export function TweetText({
  className,
  text,
}: {
  className: string;
  text: string;
}) {
  return (
    <p className={`whitespace-pre-line break-words leading-snug ${className}`}>
      {splitTweetText(text).map((part, index) =>
        part.href ? (
          <a
            key={index}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent-red hover:underline"
          >
            {part.text}
          </a>
        ) : part.highlight ? (
          <span key={index} className="text-accent-red">
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}

function ProfileLink({
  children,
  handle,
}: {
  children: ReactNode;
  handle: string;
}) {
  return (
    <a
      href={`https://x.com/${handle}`}
      target="_blank"
      rel="noopener noreferrer"
      className="hover:text-text-primary hover:underline"
    >
      {children}
    </a>
  );
}

function Author({
  author,
  compact = false,
}: {
  author: TweetSlideBody['author'];
  compact?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-[1vw]">
      <img
        src={author.avatarUrl}
        alt=""
        className={`shrink-0 rounded-full bg-surface-elevated ${
          compact
            ? 'size-[clamp(1.75rem,2.4vw,2.75rem)]'
            : 'size-[clamp(3rem,4.5vw,5.5rem)]'
        }`}
      />
      <div className="min-w-0">
        <p
          className={`truncate font-bold text-text-primary ${
            compact
              ? 'text-[clamp(1rem,1.4vw,1.5rem)]'
              : 'text-[clamp(1.25rem,2vw,2.25rem)]'
          }`}
        >
          {author.name}
          {author.verified && (
            <span
              className="ml-2 align-middle text-[0.7em] text-accent-red"
              title="Verified"
            >
              ✓
            </span>
          )}
        </p>
        <p
          className={`truncate text-text-muted ${
            compact
              ? 'text-[clamp(0.875rem,1.1vw,1.25rem)]'
              : 'text-[clamp(1rem,1.5vw,1.75rem)]'
          }`}
        >
          <ProfileLink handle={author.handle}>@{author.handle}</ProfileLink>
        </p>
      </div>
    </div>
  );
}

export function MediaItem({
  className,
  item,
}: {
  className: string;
  item: TweetSlideMedia;
}) {
  if (item.kind === 'photo' || !item.videoUrl) {
    return <img src={item.posterUrl} alt={item.alt} className={className} />;
  }
  return (
    <video
      key={item.videoUrl}
      src={item.videoUrl}
      poster={item.posterUrl}
      className={className}
      controls={item.kind === 'video'}
      autoPlay={item.kind === 'gif'}
      loop={item.kind === 'gif'}
      muted={item.kind === 'gif'}
      playsInline
    />
  );
}

function MediaGrid({ media }: { media: TweetSlideMedia[] }) {
  if (media.length === 1) {
    return (
      <MediaItem
        item={media[0]}
        className="mx-auto max-h-[calc(100vh-14rem)] w-auto max-w-full rounded-2xl border border-surface-border object-contain"
      />
    );
  }
  return (
    <div className="grid max-h-[68vh] grid-cols-2 gap-[0.6vw] overflow-hidden rounded-2xl border border-surface-border">
      {media.map((item, index) => (
        <MediaItem
          key={`${item.posterUrl}-${index}`}
          item={item}
          className={`h-full max-h-[34vh] w-full object-cover ${
            media.length === 3 && index === 0 ? 'row-span-2 max-h-[68vh]' : ''
          }`}
        />
      ))}
    </div>
  );
}

function QuotedCard({ quoted }: { quoted: TweetSlideBody }) {
  return (
    <div className="space-y-[1vh] rounded-2xl border border-surface-border bg-surface-elevated p-[1.4vw]">
      <Author author={quoted.author} compact />
      {quoted.text && (
        <TweetText
          className="text-[clamp(1rem,1.6vw,1.75rem)] text-text-secondary"
          text={quoted.text}
        />
      )}
      {quoted.media[0] && (
        <MediaItem
          item={quoted.media[0]}
          className="max-h-[24vh] w-auto max-w-full rounded-xl object-contain"
        />
      )}
    </div>
  );
}

function SourceLink({ slide }: { slide: TweetSlide }) {
  return (
    <a
      href={slide.url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-2 hover:text-text-primary"
    >
      <ExternalLink className="size-[1em]" />
      {slide.kind === 'link'
        ? new URL(slide.url).hostname
        : `x.com/${slide.tweet?.author.handle ?? slide.handle}`}
    </a>
  );
}

function SlideCard({ slide }: { slide: TweetSlide }) {
  const { quoted, tweet } = slide;

  if (slide.kind === 'link') {
    return (
      <article className="w-full max-w-5xl space-y-[3vh] rounded-3xl border border-surface-border bg-surface-card p-[3vw]">
        <p className="text-[clamp(1.5rem,2.6vw,3rem)] font-bold text-text-primary">
          {slide.handle}
        </p>
        {slide.note && (
          <p className="text-[clamp(1.25rem,2.2vw,2.5rem)] leading-snug text-text-secondary">
            {slide.note}
          </p>
        )}
        <p className="flex flex-wrap items-center gap-x-[2vw] gap-y-2 text-[clamp(0.875rem,1.2vw,1.25rem)] text-text-muted">
          <SourceLink slide={slide} />
        </p>
      </article>
    );
  }

  if (!tweet) {
    return (
      <article className="w-full max-w-5xl space-y-[3vh] rounded-3xl border border-surface-border bg-surface-card p-[3vw]">
        <p className="text-[clamp(1.5rem,2.6vw,3rem)] font-bold text-text-primary">
          <ProfileLink handle={slide.handle}>@{slide.handle}</ProfileLink>
        </p>
        {slide.note && (
          <p className="text-[clamp(1.25rem,2.2vw,2.5rem)] leading-snug text-text-secondary">
            {slide.note}
          </p>
        )}
        <p className="flex flex-wrap items-center gap-x-[2vw] gap-y-2 text-[clamp(0.875rem,1.2vw,1.25rem)] text-text-muted">
          <span>This post could not be loaded.</span>
          <SourceLink slide={slide} />
        </p>
      </article>
    );
  }

  const hasMedia = tweet.media.length > 0;
  const meta = [
    formatDate(tweet.createdAt),
    tweet.likes !== null ? (
      <span key="likes" className="inline-flex items-center gap-2">
        <Heart className="size-[1em]" />
        {COUNT_FORMATTER.format(tweet.likes)}
      </span>
    ) : null,
    tweet.replies !== null ? (
      <span key="replies" className="inline-flex items-center gap-2">
        <MessageCircle className="size-[1em]" />
        {COUNT_FORMATTER.format(tweet.replies)}
      </span>
    ) : null,
    <SourceLink key="source" slide={slide} />,
  ].filter(Boolean);

  return (
    <article
      className={`grid max-h-full min-h-0 w-full items-stretch gap-[3vw] rounded-3xl border border-surface-border bg-surface-card p-[3vw] shadow-2xl shadow-black/60 ${
        hasMedia ? 'max-w-[1800px] lg:grid-cols-[1fr_1.1fr]' : 'max-w-6xl'
      }`}
    >
      <div className="flex min-h-0 min-w-0 flex-col gap-[2vh]">
        <Author author={tweet.author} />
        <div className="min-h-0 flex-1 space-y-[3vh] overflow-y-auto overscroll-contain pr-2">
          {tweet.text && (
            <TweetText
              className={`font-medium text-text-primary ${textSize(
                tweet.text.length,
                hasMedia || Boolean(quoted),
              )}`}
              text={tweet.truncated ? `${tweet.text}…` : tweet.text}
            />
          )}
          {quoted && <QuotedCard quoted={quoted} />}
        </div>
        <div className="flex flex-wrap items-center gap-x-[2vw] gap-y-2 text-[clamp(0.875rem,1.2vw,1.375rem)] text-text-muted">
          {meta}
        </div>
      </div>
      {hasMedia && (
        <div className="flex min-h-0 min-w-0 items-center">
          <MediaGrid media={tweet.media} />
        </div>
      )}
    </article>
  );
}

function ScrollStage({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full w-full items-center justify-center px-2 py-2">
      {children}
    </div>
  );
}

/** The always-visible list of every tweet in the deck, in running order. */
function TweetList({
  current,
  hidden,
  onJump,
  onToggleHidden,
  slides,
}: {
  current: string | null;
  hidden: Set<string>;
  onJump: (id: string) => void;
  onToggleHidden: (id: string) => void;
  slides: TweetSlide[];
}) {
  return (
    <nav
      aria-label="All tweets"
      className="flex w-[22rem] max-w-[40vw] shrink-0 flex-col border-r border-surface-border bg-surface-card/40"
    >
      <p className="px-4 pb-2 pt-3 text-sm font-semibold text-text-primary">
        All tweets ({slides.length})
      </p>
      <ol className="min-h-0 flex-1 divide-y divide-surface-border overflow-y-auto border-t border-surface-border">
        {slides.map((slide, index) => {
          const isHidden = hidden.has(slide.id);
          const isCurrent = slide.id === current;
          const preview = slide.tweet?.text || slide.note || slide.url;
          return (
            <li
              key={slide.id}
              className={`border-l-2 ${
                isCurrent
                  ? 'border-accent-red bg-surface-card'
                  : 'border-transparent'
              }`}
            >
              <button
                onClick={() => onJump(slide.id)}
                disabled={isHidden}
                aria-current={isCurrent ? 'true' : undefined}
                className={`block w-full space-y-1 px-4 pb-1 pt-3 text-left hover:bg-surface-card disabled:cursor-not-allowed ${
                  isHidden ? 'opacity-50' : ''
                }`}
              >
                <span className="flex items-center gap-2 text-sm text-text-muted">
                  <span className="font-mono text-accent-red">{index + 1}</span>
                  {slide.tweet && (
                    <img
                      src={slide.tweet.author.avatarUrl}
                      alt=""
                      className="size-5 rounded-full"
                    />
                  )}
                  <span className="truncate font-semibold text-text-primary">
                    @{slide.tweet?.author.handle ?? slide.handle}
                  </span>
                  {!slide.tweet && <span>(not loaded)</span>}
                </span>
                <span className="line-clamp-2 block text-sm text-text-secondary">
                  {preview}
                </span>
              </button>
              <button
                onClick={() => onToggleHidden(slide.id)}
                className="px-4 pb-2 text-xs text-text-muted hover:text-text-primary"
              >
                {isHidden ? 'Skipped. Show again' : 'Skip'}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const HEADER_BUTTON =
  'inline-flex items-center gap-2 rounded-lg border border-surface-border px-3 py-2 text-sm text-text-muted hover:text-text-primary';
const KEY_HINT =
  'rounded border border-surface-border px-1.5 font-mono text-xs text-text-muted';

function HeaderButton({
  active = false,
  icon,
  keyHint,
  label,
  onClick,
}: {
  active?: boolean;
  icon: ReactNode;
  keyHint: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`${HEADER_BUTTON} ${active ? 'border-accent-red text-text-primary' : ''}`}
    >
      {icon}
      {label}
      <kbd className={KEY_HINT}>{keyHint}</kbd>
    </button>
  );
}

export function TweetSlider({
  backHref,
  date,
  slides,
  title,
}: {
  backHref: string;
  date: string;
  slides: TweetSlide[];
  title: string;
}) {
  // Hidden slides and the starting slide live in the browser, so the server
  // render sees none of them and the client picks them up after hydration.
  const hiddenRaw = useSyncExternalStore(
    subscribeHidden,
    () => readHiddenRaw(date),
    () => null,
  );
  const hidden = useMemo(() => new Set(parseHidden(hiddenRaw)), [hiddenRaw]);
  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    () => '',
  );
  // The slide picked with the controls; until then the URL hash, then the first.
  const [pickedId, setCurrentId] = useState<string | null>(null);
  const fromHash = Number.parseInt(hash.slice(1), 10);
  const currentId =
    pickedId ??
    (fromHash >= 1 ? slides[fromHash - 1]?.id : undefined) ??
    slides[0]?.id ??
    null;
  const [showNotes, setShowNotes] = useState(false);
  const [showList, setShowList] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const visible = useMemo(
    () => slides.filter((slide) => !hidden.has(slide.id)),
    [hidden, slides],
  );
  const index = Math.max(
    0,
    visible.findIndex((slide) => slide.id === currentId),
  );
  const slide = visible[index] ?? null;
  const next = visible[index + 1] ?? null;

  // use-effect-audit: ignore mirrors the current slide into the URL hash with history.replaceState (browser history)
  useEffect(() => {
    if (!slide) return;
    const position = slides.findIndex((item) => item.id === slide.id) + 1;
    window.history.replaceState(null, '', `#${position}`);
  }, [slide, slides]);

  const go = useCallback(
    (delta: number) => {
      if (visible.length === 0) return;
      const target = Math.min(visible.length - 1, Math.max(0, index + delta));
      setCurrentId(visible[target].id);
    },
    [index, visible],
  );

  const toggleHidden = useCallback(
    (id: string) => {
      const updated = new Set(hidden);
      if (updated.has(id)) {
        updated.delete(id);
      } else {
        updated.add(id);
        if (id === slide?.id) {
          setCurrentId((visible[index + 1] ?? visible[index - 1])?.id ?? null);
        }
      }
      writeHidden(date, Array.from(updated));
    },
    [date, hidden, index, slide, visible],
  );

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  }, []);

  // use-effect-audit: ignore subscribes to document fullscreenchange (browser event)
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // use-effect-audit: ignore subscribes to window keydown for slide shortcuts (browser event)
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, video')) return;

      switch (event.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
        case ' ':
        case 'j':
          event.preventDefault();
          go(1);
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
        case 'k':
          event.preventDefault();
          go(-1);
          break;
        case 'Home':
          event.preventDefault();
          go(-visible.length);
          break;
        case 'End':
          event.preventDefault();
          go(visible.length);
          break;
        case 'f':
          toggleFullscreen();
          break;
        case 'n':
          setShowNotes((value) => !value);
          break;
        case 'l':
        case 'g':
          setShowList((value) => !value);
          break;
        case 'h':
          if (slide) toggleHidden(slide.id);
          break;
        case 'o':
          if (slide) window.open(slide.url, '_blank', 'noopener,noreferrer');
          break;
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, slide, toggleFullscreen, toggleHidden, visible.length]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-surface text-text-primary">
      <header className="flex items-center justify-between gap-4 border-b border-surface-border px-6 py-3">
        <div className="flex min-w-0 items-center gap-4">
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 rounded-lg border border-surface-border px-3 py-2 text-sm text-text-muted hover:text-text-primary"
          >
            <ArrowLeft className="size-4" />
            Back
          </Link>
          <p className="truncate text-sm text-text-muted">{title}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="mr-2 font-mono text-sm text-text-muted">
            {visible.length === 0 ? 0 : index + 1} / {visible.length}
          </span>
          <HeaderButton
            active={showList}
            icon={<List className="size-4" />}
            keyHint="L"
            label="List"
            onClick={() => setShowList((value) => !value)}
          />
          <HeaderButton
            active={showNotes}
            icon={<StickyNote className="size-4" />}
            keyHint="N"
            label="Notes"
            onClick={() => setShowNotes((value) => !value)}
          />
          {slide && (
            <a
              href={slide.url}
              target="_blank"
              rel="noopener noreferrer"
              className={HEADER_BUTTON}
            >
              <ExternalLink className="size-4" />
              Open on X<kbd className={KEY_HINT}>O</kbd>
            </a>
          )}
          <HeaderButton
            icon={<EyeOff className="size-4" />}
            keyHint="H"
            label="Skip"
            onClick={() => slide && toggleHidden(slide.id)}
          />
          <HeaderButton
            icon={
              isFullscreen ? (
                <Minimize className="size-4" />
              ) : (
                <Maximize className="size-4" />
              )
            }
            keyHint="F"
            label={isFullscreen ? 'Exit full screen' : 'Full screen'}
            onClick={toggleFullscreen}
          />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {showList && (
          <TweetList
            current={slide?.id ?? null}
            hidden={hidden}
            onJump={setCurrentId}
            onToggleHidden={toggleHidden}
            slides={slides}
          />
        )}
        <main className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center px-[5vw] py-[2vh]">
          {slide ? (
            <ScrollStage key={slide.id}>
              <SlideCard slide={slide} />
            </ScrollStage>
          ) : (
            <div className="max-w-xl space-y-3 text-center text-text-muted">
              <p className="text-2xl font-semibold text-text-primary">
                No tweets for this episode yet
              </p>
              <p>
                Add X post links to the episode's topic notes. A section titled
                "## Tweets" sets exactly which posts appear and in what order;
                without one, every X post link in the notes is used.
              </p>
            </div>
          )}
          <button
            onClick={() => go(-1)}
            disabled={index === 0}
            className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full border border-surface-border bg-surface-card/80 p-3 text-text-muted hover:text-text-primary disabled:invisible"
            aria-label="Previous tweet"
          >
            <ChevronLeft className="size-6" />
          </button>
          <button
            onClick={() => go(1)}
            disabled={index >= visible.length - 1}
            className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full border border-surface-border bg-surface-card/80 p-3 text-text-muted hover:text-text-primary disabled:invisible"
            aria-label="Next tweet"
          >
            <ChevronRight className="size-6" />
          </button>
        </main>
      </div>

      {showNotes && slide && (
        <div className="border-t border-surface-border bg-surface-card px-6 py-3 text-sm text-text-secondary">
          <span className="font-semibold text-text-primary">
            {slide.topicTitle}
          </span>
          {slide.note && <span> · {slide.note}</span>}
          {next && (
            <span className="text-text-muted">
              {' '}
              · Next: @{next.tweet?.author.handle ?? next.handle}
            </span>
          )}
        </div>
      )}

      <div className="h-1 w-full bg-surface-elevated">
        <div
          className="h-full bg-accent-red transition-[width] duration-300"
          style={{
            width:
              visible.length === 0
                ? '0%'
                : `${((index + 1) / visible.length) * 100}%`,
          }}
        />
      </div>

      {next?.tweet && (
        <div hidden>
          {next.tweet.media.map((item) => (
            <img key={item.posterUrl} src={item.posterUrl} alt="" />
          ))}
        </div>
      )}
    </div>
  );
}
