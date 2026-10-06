import { InfoPage } from '@/features/public/InfoPage';
export const metadata = { title: 'Technology', alternates: { canonical: '/technology' } };
export default function Page() {
  return <InfoPage kind="technology" />;
}
