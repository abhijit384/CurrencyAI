import { AccessibilitySettings } from '@/features/account/AccessibilitySettings';
export const metadata = {
  title: 'Accessibility settings',
  robots: { index: false, follow: false },
};
export default function Page() {
  return <AccessibilitySettings />;
}
