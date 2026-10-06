import { Dashboard } from '@/features/account/AccountPages';
export const metadata = { title: 'dashboard', robots: { index: false, follow: false } };
export default function Page() {
  return <Dashboard />;
}
