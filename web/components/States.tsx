import Link from 'next/link';
import { Icon } from './Icon';
export function Loading({ message = 'Loading your account…' }: { message?: string }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      <p>{message}</p>
    </div>
  );
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <p style={{ color: 'inherit' }}>{message}</p>
      {retry && (
        <button className="button small ghost" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function EmptyState({
  title,
  copy,
  href,
  label = 'Scan a note',
}: {
  title: string;
  copy: string;
  href?: string;
  label?: string;
}) {
  return (
    <div className="empty-state">
      <Icon name="scan" />
      <h2>{title}</h2>
      <p>{copy}</p>
      {href && (
        <Link className="button secondary" href={href}>
          {label}
        </Link>
      )}
    </div>
  );
}
