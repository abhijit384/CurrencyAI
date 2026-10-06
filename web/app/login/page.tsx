import { AuthForm } from '@/features/auth/AuthForm';
export const metadata = { title: 'login', robots: { index: false, follow: false } };
export default function Page() {
  return <AuthForm mode="login" />;
}
