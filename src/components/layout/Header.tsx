'use client';

import { useSession, signOut } from 'next-auth/react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { usePathname } from 'next/navigation';

function BearLogo() {
  return (
    <span className="relative inline-flex items-center" aria-hidden>
      <span className="text-2xl">🐻</span>
    </span>
  );
}

export default function Header() {
  const { data: session } = useSession();
  const pathname = usePathname();

  const navItems = session
    ? [
        { href: '/dashboard', label: 'Home' },
        { href: '/upload', label: 'Upload' },
        { href: '/calendar', label: 'Calendar' },
        { href: '/settings', label: 'Settings' },
      ]
    : [];

  return (
    <header className="sticky top-0 z-50 border-b border-bear-100 bg-white/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link
          href={session ? '/dashboard' : '/'}
          className="flex items-center gap-2 font-display text-xl font-bold text-bear-700 hover:text-bear-500 transition-colors"
        >
          <BearLogo />
          Bearable
        </Link>

        {session && (
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'px-3 py-1.5 rounded-bear text-sm font-semibold transition-colors',
                  pathname === item.href
                    ? 'bg-bear-100 text-bear-700'
                    : 'text-bear-500 hover:text-bear-700 hover:bg-bear-50'
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-3">
          {session ? (
            <>
              <span className="hidden sm:block text-sm text-bear-500">
                {session.user?.name || session.user?.email}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => signOut({ callbackUrl: '/' })}
              >
                Log out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Log in
                </Button>
              </Link>
              <Link href="/signup">
                <Button size="sm">Sign up</Button>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Mobile nav */}
      {session && (
        <nav className="md:hidden flex items-center gap-1 px-4 pb-2 overflow-x-auto">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'px-3 py-1 rounded-bear text-sm font-semibold whitespace-nowrap transition-colors',
                pathname === item.href
                  ? 'bg-bear-100 text-bear-700'
                  : 'text-bear-500 hover:text-bear-700'
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
