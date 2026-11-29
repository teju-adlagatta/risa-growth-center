'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const links = [
  { href: '/dashboard', label: 'Dashboard' },
  { href: '/campaigns', label: 'Campaigns & Tasks' }
];

export default function Nav() {
  const pathname = usePathname();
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
    </nav>
  );
}
