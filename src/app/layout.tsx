import type { Metadata } from 'next';
import './globals.css';
import AuthProvider from '@/components/layout/AuthProvider';

export const metadata: Metadata = {
  title: 'Bearable — Compare Schedules Together',
  description: 'A cute, lightweight schedule comparison app that helps two people combine calendar screenshots into one shared weekly view.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-bear-50 text-bear-900 antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
