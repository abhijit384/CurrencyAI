'use client';
import { useAuth } from '@/components/Providers';
import { Loading, EmptyState } from '@/components/States';
export function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user)
    return (
      <div className="content-page page-width">
        <EmptyState
          title="Your CurrencyAI account"
          copy="Log in to scan notes and view your private history."
          href="/login"
          label="Log in"
        />
      </div>
    );
  return children;
}
