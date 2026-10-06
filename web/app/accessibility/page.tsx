import { InfoPage } from '@/features/public/InfoPage';
export const metadata = { title: 'Accessibility', alternates: { canonical: '/accessibility' } };
export default function Page() {
  return <InfoPage kind="accessibility" />;
}
