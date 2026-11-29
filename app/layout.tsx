import './globals.css';
import Chrome from '@/components/Chrome';

export const metadata = {
  title: 'CampusFest Growth Center',
  description: 'Attendee growth analytics, campaign management, and embedded AI analyst for CampusFest Bengaluru.'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Chrome>{children}</Chrome>
      </body>
    </html>
  );
}
