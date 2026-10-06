import { InfoPage } from '@/features/public/InfoPage';
export const metadata = { title: 'Privacy', alternates: { canonical: '/privacy' } };
export default function Page() {
  return <InfoPage kind="privacy" />;
}
