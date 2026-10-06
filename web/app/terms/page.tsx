import { InfoPage } from '@/features/public/InfoPage';
export const metadata = { title: 'Terms', alternates: { canonical: '/terms' } };
export default function Page() {
  return <InfoPage kind="terms" />;
}
