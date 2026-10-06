import { AuthForm } from '@/features/auth/AuthForm';
export const metadata = { title: 'reset password', robots: { index: false, follow: false } };
export default function Page() {
  return <AuthForm mode="reset-password" />;
}
