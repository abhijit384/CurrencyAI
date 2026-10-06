import { IphoneInstallGuide } from '@/components/IphoneInstallGuide';
export const metadata = { title: 'CurrencyAI for iPhone', alternates: { canonical: '/iphone' } };
export default function Page() {
  return (
    <div className="content-page page-width">
      <p className="eyebrow">IPHONE / SAFARI</p>
      <h1>CurrencyAI for iPhone.</h1>
      <p>Add CurrencyAI Web to your Home Screen using Safari.</p>
      <IphoneInstallGuide />
    </div>
  );
}
