import type { ReactNode } from 'react';

/**
 * The public notes of a livestream: one page with a jump list on top and every
 * section stacked below it, not a tab bar (Vincent, 2026-12-07).
 */
export function PublicTalkingPointsTabs({
  artifacts,
  prompts,
  ressources,
  talkingPoints,
}: {
  artifacts: ReactNode;
  prompts: ReactNode;
  ressources: ReactNode;
  talkingPoints: ReactNode;
}) {
  const sections: Array<{ body: ReactNode; id: string; label: string }> = [
    { body: talkingPoints, id: 'talking-points', label: 'Talking Points' },
    { body: ressources, id: 'ressources', label: 'Ressources' },
    { body: prompts, id: 'prompts', label: 'Prompts' },
    { body: artifacts, id: 'artifacts', label: 'Artifacts' },
  ];

  return (
    <div className="space-y-10">
      <ul className="flex flex-wrap gap-x-6 gap-y-2 border-b border-surface-border pb-3 text-sm font-semibold">
        {sections.map(({ id, label }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              className="text-text-muted hover:text-text-primary"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
      {sections.map(({ body, id, label }) => (
        <section key={id} id={id} className="scroll-mt-6 space-y-4">
          <h2 className="text-2xl font-bold text-text-primary">{label}</h2>
          {body}
        </section>
      ))}
    </div>
  );
}
