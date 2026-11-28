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
    <nav className="flex items-center gap-1 px-8 py-4 border-b border-line bg-white">
      <span className="font-semibold mr-6" style={{ fontFamily: 'var(--font-heading, inherit)' }}>
        🎪 CampusFest Growth Center
      </span>
      {links.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium ${
            pathname === l.href ? 'bg-ink text-white' : 'text-sub hover:bg-paper2'
          }`}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
