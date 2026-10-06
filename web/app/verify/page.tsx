import { AuthForm } from '@/features/auth/AuthForm';
export const metadata = { title: 'verify', robots: { index: false, follow: false } };
export default function Page() {
  return <AuthForm mode="verify" />;
}
