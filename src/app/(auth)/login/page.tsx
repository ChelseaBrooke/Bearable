'use client';

import { Suspense, useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import LoadingPaws from '@/components/ui/LoadingPaws';

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-bear-50"><Header /><LoadingPaws /></div>}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl') || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const result = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(result.error);
      } else {
        router.push(callbackUrl);
        router.refresh();
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-bear-50">
      <Header />
      <main className="page-enter mx-auto max-w-md px-4 pt-12 pb-20">
        <div className="text-center mb-8">
          <div className="text-4xl mb-2">🐻</div>
          <h1 className="font-display text-2xl font-bold text-bear-800">
            Welcome back
          </h1>
          <p className="text-bear-500 text-sm mt-1">
            Log in to view your shared schedule
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-bear bg-coral-50 border border-coral-200 px-4 py-3 text-sm text-coral-500">
                {error}
              </div>
            )}

            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="bear@example.com"
              required
              autoComplete="email"
            />

            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />

            <Button type="submit" loading={loading} className="w-full">
              Log in
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-bear-500">
            {"Don't have an account? "}
            <Link href="/signup" className="font-semibold text-bear-400 hover:text-bear-500 underline">
              Sign up
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}
