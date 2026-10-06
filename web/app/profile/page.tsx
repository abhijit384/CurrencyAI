import { Profile } from '@/features/account/AccountPages';
export const metadata = { title: 'profile', robots: { index: false, follow: false } };
export default function Page() {
  return <Profile />;
}
