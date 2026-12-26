import type { ReactNode } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';

export function Legal({ title, sections }: { title: string; sections: [string, ReactNode][] }) {
  usePageTitle(title);
  return (
    <article className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h1 className="text-4xl font-bold">{title}</h1>
      <p className="bg-warning/10 mt-6 rounded-md px-4 py-3 text-sm">
        <strong>This is a template.</strong> It describes how this software works, but it is not legal advice. Have a lawyer complete it for your company and country before real customers use the service. Parts in [brackets] are open.
      </p>
      <div className="mt-10 grid gap-9">
        {sections.map(([heading, body]) => (
          <section key={heading} className="grid gap-2">
            <h2 className="text-xl font-bold">{heading}</h2>
            <div className="text-muted-foreground grid gap-3 leading-relaxed [&_li]:ml-5 [&_li]:list-disc">{body}</div>
          </section>
        ))}
      </div>
    </article>
  );
}
