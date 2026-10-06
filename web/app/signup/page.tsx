import { AuthForm } from '@/features/auth/AuthForm';
export const metadata = { title: 'signup', robots: { index: false, follow: false } };
export default function Page() {
  return <AuthForm mode="signup" />;
}
