import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="error-page">
      <p className="eyebrow">CURRENCYAI / 404</p>
      <h1>This page isn’t here.</h1>
      <p>Let’s get you back to something useful.</p>
      <Link href="/" className="button primary">
        CurrencyAI home
      </Link>
    </div>
  );
}
