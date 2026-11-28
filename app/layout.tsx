import './globals.css';
import Nav from '@/components/Nav';
import ChatWidget from '@/components/ChatWidget';

export const metadata = {
  title: 'CampusFest Growth Center',
  description: 'Attendee growth analytics, campaign management, and embedded AI analyst for CampusFest Bengaluru.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <main className="max-w-7xl mx-auto px-8 py-8">{children}</main>
        <ChatWidget />
      </body>
    </html>
  );
}
