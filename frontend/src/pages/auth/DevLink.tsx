import { FlaskConical } from 'lucide-react';
import { Link } from 'react-router';

/** Only filled by a server in development mode, which shows links instead of needing a mail server. */
export function DevLink({ link }: { link?: string }) {
  if (!link) return null;
  const url = new URL(link);
  return (
    <p className="bg-warning/10 flex gap-2.5 rounded-md px-4 py-3 text-sm">
      <FlaskConical className="text-warning mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        Development mode, no email was sent.{' '}
        <Link to={url.pathname + url.search} className="text-primary font-semibold break-words underline underline-offset-4">
          Open the link from the email
        </Link>
      </span>
    </p>
  );
}
