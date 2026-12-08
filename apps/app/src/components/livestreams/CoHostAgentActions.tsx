'use client';

import { Check, Copy, Download, ExternalLink, FileText } from 'lucide-react';
import { useRef, useState } from 'react';
import type { CoHostAgentBrief } from '@/lib/talking-points-llms';

function useCopyState() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      setCopiedKey(null);
    }
  };

  return { copiedKey, copy };
}

export function CoHostAgentHeaderActions({
  llmsPath,
  prompt,
}: {
  llmsPath: string;
  prompt: string;
}) {
  const { copiedKey, copy } = useCopyState();
  const copied = copiedKey === 'header-prompt';

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => {
          void copy('header-prompt', prompt);
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-3.5 py-2 text-sm font-medium text-text-primary transition-colors hover:border-text-muted"
      >
        {copied ? (
          <Check aria-hidden className="size-3.5 text-green-400" />
        ) : (
          <Copy aria-hidden className="size-3.5 text-text-muted" />
        )}
        {copied ? 'Copied prompt' : 'Copy for Agent'}
      </button>
      <a
        href={llmsPath}
        className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border px-3.5 py-2 font-mono text-sm text-text-muted transition-colors hover:border-text-muted hover:text-text-primary"
      >
        <FileText aria-hidden className="size-3.5" />
        llms.txt
      </a>
    </div>
  );
}

export function CoHostPromptCard({ brief }: { brief: CoHostAgentBrief }) {
  const { copiedKey, copy } = useCopyState();
  const promptCopied = copiedKey === 'prompt';
  const briefCopied = copiedKey === 'brief';

  return (
    <article className="overflow-hidden rounded-xl border border-surface-border bg-surface-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-border bg-surface-card px-6 py-3.5">
        <h3 className="text-sm font-semibold uppercase tracking-widest text-text-muted">
          Co-Host Agent Prompt
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              void copy('prompt', brief.prompt);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent-red px-3 py-1.5 text-xs font-semibold text-on-accent transition-colors hover:bg-text-primary"
          >
            {promptCopied ? (
              <Check aria-hidden className="size-3.5" />
            ) : (
              <Copy aria-hidden className="size-3.5" />
            )}
            {promptCopied ? 'Copied prompt' : 'Copy prompt'}
          </button>
          <button
            type="button"
            onClick={() => {
              void copy('brief', brief.llmsText);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border px-3 py-1.5 text-xs font-medium text-text-primary transition-colors hover:border-text-muted"
          >
            {briefCopied ? (
              <Check aria-hidden className="size-3.5 text-green-400" />
            ) : (
              <Copy aria-hidden className="size-3.5 text-text-muted" />
            )}
            {briefCopied ? 'Copied brief' : 'Copy full brief (.md)'}
          </button>
          <a
            href={`${brief.llmsPath}?download=1`}
            download={`ship-shit-show-${brief.date}-llms.txt`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border px-3 py-1.5 text-xs font-medium text-text-muted transition-colors hover:border-text-muted hover:text-text-primary"
          >
            <Download aria-hidden className="size-3.5" />
            Download
          </a>
          <a
            href={brief.llmsPath}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border px-3 py-1.5 font-mono text-xs text-text-muted transition-colors hover:border-text-muted hover:text-text-primary"
          >
            llms.txt
            <ExternalLink aria-hidden className="size-3" />
          </a>
        </div>
      </div>
      <div className="space-y-4 p-6">
        <p className="text-sm leading-relaxed text-text-muted">
          Drop this prompt or the{' '}
          <a
            href={brief.llmsPath}
            className="font-mono text-text-primary underline decoration-surface-border underline-offset-4 hover:decoration-accent-red"
          >
            llms.txt
          </a>{' '}
          link into Claude, ChatGPT, Codex, or Cursor so your co-host gets the
          exact show order, guardrails, talking points, and sources directly.
          Agents requesting{' '}
          <code className="font-mono text-text-secondary">
            Accept: text/markdown
          </code>{' '}
          on this page URL get the brief automatically.
        </p>
        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-surface-border bg-surface/60 p-4 font-mono text-sm leading-relaxed text-text-secondary">
          {brief.prompt}
        </pre>
      </div>
    </article>
  );
}
