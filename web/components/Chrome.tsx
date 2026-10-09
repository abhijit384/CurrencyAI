'use client';
import { ThemeToggle } from './ThemeToggle';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { useAuth } from './Providers';
import { Icon } from './Icon';
import { api } from '@/services/api';
import { useWebVoice } from './WebVoiceGuidanceProvider';
import { VoiceCommandButton } from './VoiceCommandButton';
export function VoiceToggle() {
  const { isEnabled, setEnabled } = useWebVoice();
  return (
    <button
      className="voice-toggle"
      aria-label="Voice guidance"
      aria-pressed={isEnabled}
      onClick={() => setEnabled(!isEnabled)}
    >
      <Icon name="voice" />
      <span>
        Voice <b>{isEnabled ? 'on' : 'off'}</b>
      </span>
    </button>
  );
}
export function Navbar() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const route = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    menu.current?.removeAttribute('open');
  }, [route]);
  const links = user
    ? [
        ['Dashboard', '/dashboard'],
        ['Scan', '/scan'],
        ['History', '/history'],
        ['Profile', '/profile'],
        ['Settings', '/settings'],
        ['Customer care', '/customer-care'],
      ]
    : [
        ['Scan', '/scan'],
        ['How It Works', '/#how-it-works'],
        ['Technology', '/technology'],
        ['Accessibility', '/accessibility'],
        ['Wearable', '/wearable'],
        ['Customer care', '/customer-care'],
      ];
  const logout = async () => {
    await api.logout();
    await refresh();
    router.push('/');
  };
  return (
    <header className="site-header">
      <div className="nav-inner">
        <Link href="/" className="brand" aria-label="CurrencyAI home">
          <span className="brand-mark">
            <Icon name="scan" />
          </span>
          Currency<span>AI</span>
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map(([label, href]) => (
            <Link key={href} href={href!} aria-current={route === href ? 'page' : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="nav-actions">
          <ThemeToggle />
          <VoiceToggle />
          <VoiceCommandButton />
          {user ? (
            <button className="button small ghost" onClick={() => void logout()}>
              Log out
            </button>
          ) : (
            <Link className="button small ghost desktop-login" href="/login">
              Log in <Icon name="arrow" />
            </Link>
          )}
          {!user && (
            <Link className="button small primary desktop-signup" href="/signup">
              Create account
            </Link>
          )}
          <details
            ref={menu}
            className="mobile-menu"
            onKeyDown={(e) => {
              if (e.key === 'Escape') menu.current?.removeAttribute('open');
            }}
          >
            <summary aria-label="Open navigation">
              <Icon name="menu" />
            </summary>
            <nav aria-label="Mobile navigation">
              {links.map(([label, href]) => (
                <Link key={href} href={href!}>
                  {label}
                </Link>
              ))}
              {!user && <Link href="/login">Log in</Link>}
              {!user && <Link href="/signup">Create account</Link>}
              {user && (
                <>
                  <Link href="/profile#delete-account">Delete account</Link>
                  <button type="button" onClick={() => void logout()}>
                    Log out
                  </button>
                </>
              )}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-top">
        <Link className="brand" href="/">
          Currency<span>AI</span>
        </Link>
        <p>Scan. Identify. Hear the result.</p>
        <Link href="/scan" className="text-link">
          Start a scan <Icon name="arrow" />
        </Link>
      </div>
      <div className="footer-bottom">
        <p>© {new Date().getFullYear()} CurrencyAI v2 · Built for accessible assistance.</p>
        <nav aria-label="Footer">
          <Link href="/download">Android</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/accessibility">Accessibility</Link>
          <Link href="/customer-care">Customer care</Link>
        </nav>
      </div>
      <p className="fine-print">
        Automated visual assessment — not a guarantee of authenticity. No RBI endorsement.
      </p>
    </footer>
  );
}
