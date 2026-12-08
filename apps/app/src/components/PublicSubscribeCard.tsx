'use client';

import { Button, Input } from '@shipshitshow/ui';
import { useState } from 'react';

export function PublicSubscribeCard({ sourcePath }: { sourcePath: string }) {
  const [email, setEmail] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [status, setStatus] = useState<
    'idle' | 'submitting' | 'done' | 'error'
  >('idle');
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!email.trim() || status === 'submitting') return;
    setStatus('submitting');
    setMessage(null);

    const params =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search)
        : new URLSearchParams();

    try {
      const res = await fetch('/api/public/subscribe', {
        body: JSON.stringify({
          company: honeypot,
          email,
          sourcePath,
          utmCampaign: params.get('utm_campaign'),
          utmSource: params.get('utm_source'),
        }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(body.error ?? 'Could not subscribe right now.');
      }
      setStatus('done');
      setEmail('');
      setMessage("You're on the weekly notes list.");
    } catch (e) {
      setStatus('error');
      setMessage(
        e instanceof Error ? e.message : 'Could not subscribe right now.',
      );
    }
  }

  return (
    <section className="rounded-xl border border-surface-border bg-surface-card p-6 space-y-3">
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-text-primary">
          Get the weekly talking points &amp; links
        </h2>
        <p className="text-sm text-text-secondary">
          One email a week with the episode sources, tools, and founder notes.
          No fluff.
        </p>
      </div>

      {status === 'done' ? (
        <p className="text-sm font-medium text-green-400" role="status">
          {message}
        </p>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <input
            aria-hidden="true"
            autoComplete="off"
            className="hidden"
            name="company"
            tabIndex={-1}
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
          <Input
            required
            type="email"
            placeholder="founder@company.com"
            aria-label="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="sm:max-w-xs"
          />
          <Button
            type="submit"
            variant="accent"
            disabled={status === 'submitting'}
          >
            {status === 'submitting' ? 'Joining…' : 'Subscribe'}
          </Button>
        </form>
      )}
      {status === 'error' && message && (
        <p className="text-xs text-accent-red" role="alert">
          {message}
        </p>
      )}
    </section>
  );
}
