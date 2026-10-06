import { Scanner } from '@/features/scan/Scanner';
export const metadata = { title: 'Scan a note', robots: { index: false, follow: false } };
export default function Page() {
  return <Scanner />;
}
