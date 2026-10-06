import { InfoPage } from '@/features/public/InfoPage';
export const metadata = { title: 'Download', alternates: { canonical: '/download' } };
export default function Page() {
  return <InfoPage kind="download" />;
}
