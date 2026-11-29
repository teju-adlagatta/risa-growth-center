'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/campaigns', label: 'Campaigns & Tasks' }
];

export default function Nav() {
  const pathname = usePathname();
  const [me, setMe] = useState<{ user: string; display_name: string } | null>(null);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => setMe(d.user ? d : null))
      .catch(() => setMe(null));
  }, []);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  return (
    <nav className="flex items-center gap-1 px-8 py-4 border-b border-line bg-paper2">
      <span className="font-semibold mr-6 text-ink" style={{ fontFamily: 'var(--font-heading, inherit)' }}>
        🎪 CampusFest Growth Center
      </span>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
            pathname === l.href ? 'bg-brand text-white' : 'text-sub hover:bg-line'
          }`}
        >
          {l.label}
        </Link>
      ))}
      <div className="ml-auto flex items-center gap-3">
        {me && <span className="text-xs text-sub">Signed in as {me.display_name}</span>}
        <button onClick={logout} className="text-xs border border-line rounded px-3 py-1.5 font-medium text-sub hover:text-ink">
          Sign out
        </button>
      </div>
    </nav>
  );
}
