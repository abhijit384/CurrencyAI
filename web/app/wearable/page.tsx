import { InfoPage } from '@/features/public/InfoPage';
export const metadata = { title: 'Wearable', alternates: { canonical: '/wearable' } };
export default function Page() {
  return <InfoPage kind="wearable" />;
}
