import './demo.css';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter } from 'react-router';
import { App } from '@/App';
import { api, setFileSaver, setTransport } from '@/lib/api';
import { routes } from '@/routes';
import { DemoBar, PEOPLE } from './DemoBar';
import { PASSWORD, prepare, respond } from './server';

interface Host {
  claude?: { use: (name: string) => Promise<{ save: (file: { filename: string; data: Blob }) => Promise<unknown> } | null> };
}

function Demo() {
  const [person, setPerson] = useState<string | null>(null);
  const [router, setRouter] = useState(() => createMemoryRouter(routes));
  const choose = async (email: string) => {
    await api.post('/auth/logout').catch(() => null);
    await api.post('/auth/login', { email, password: PASSWORD });
    setPerson(email);
    // A new router also gives the app a new key, so nothing of the person before stays.
    setRouter(createMemoryRouter(routes, { initialEntries: [PEOPLE.find((p) => p.email === email)!.home] }));
    setRound((r) => r + 1);
  };
  const [round, setRound] = useState(0);
  return (
    <>
      <App key={round} router={router} />
      <DemoBar current={person} onChoose={(email) => void choose(email)} />
    </>
  );
}

await prepare();
setTransport(respond);
// claude.ai shows this page in a frame that blocks ordinary downloads and offers its own way.
const downloads = (window as Host).claude?.use('downloads').catch(() => null);
if (downloads) {
  setFileSaver(async (filename, data) => {
    const target = await downloads;
    if (target) await target.save({ filename, data });
    else throw new Error('no downloads');
  });
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
