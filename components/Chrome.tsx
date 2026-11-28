'use client';
import { usePathname } from 'next/navigation';
import Nav from './Nav';
import ChatWidget from './ChatWidget';

// Keeps the login page bare (no nav, no chatbot) without needing a second
// root layout — middleware.ts already guarantees only an authenticated
// session ever reaches any other route, so gating here is just presentation.
export default function Chrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLogin = pathname === '/login';
  if (isLogin) return <>{children}</>;
  return (
    <>
      <Nav />
      <main className="max-w-7xl mx-auto px-8 py-8">{children}</main>
      <ChatWidget />
    </>
  );
}
