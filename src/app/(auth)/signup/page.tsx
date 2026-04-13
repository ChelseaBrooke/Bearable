'use client';

import { useState, useEffect } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Button from '@/components/ui/Button';
import { COMMON_TIMEZONES, guessTimezone, friendlyTimezone } from '@/lib/utils';

export default function SignupPage() {
  const router = useRouter();

  const [form, setForm] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    displayName: '',
    timezone: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setForm((prev) => ({ ...prev, timezone: guessTimezone() }));
  }, []);

  function update(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: form.email,
          password: form.password,
          displayName: form.displayName,
          timezone: form.timezone,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Something went wrong');
        setLoading(false);
        return;
      }

      const signInResult = await signIn('credentials', {
        email: form.email,
        password: form.password,
        redirect: false,
      });

      if (signInResult?.error) {
        setError('Account created! Please log in.');
        router.push('/login');
      } else {
        router.push('/dashboard');
        router.refresh();
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const tzOptions = COMMON_TIMEZONES.map((tz) => ({
    value: tz,
    label: friendlyTimezone(tz),
  }));

  return (
    <div className="min-h-screen bg-bear-50">
      <Header />
      <main className="page-enter mx-auto max-w-md px-4 pt-12 pb-20">
        <div className="text-center mb-8">
          <div className="text-4xl mb-2">🐻</div>
          <h1 className="font-display text-2xl font-bold text-bear-800">
            Create your account
          </h1>
          <p className="text-bear-500 text-sm mt-1">
            Join Bearable to start comparing schedules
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
              label="Display name"
              value={form.displayName}
              onChange={(e) => update('displayName', e.target.value)}
              placeholder="What should we call you?"
              required
              autoComplete="name"
            />

            <Input
              label="Email"
              type="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              placeholder="bear@example.com"
              required
              autoComplete="email"
            />

            <Input
              label="Password"
              type="password"
              value={form.password}
              onChange={(e) => update('password', e.target.value)}
              placeholder="At least 8 characters"
              required
              autoComplete="new-password"
              hint="Must be at least 8 characters"
            />

            <Input
              label="Confirm password"
              type="password"
              value={form.confirmPassword}
              onChange={(e) => update('confirmPassword', e.target.value)}
              placeholder="Type it again"
              required
              autoComplete="new-password"
            />

            <Select
              label="Your timezone"
              value={form.timezone}
              onChange={(e) => update('timezone', e.target.value)}
              options={tzOptions}
            />
            <p className="text-xs text-bear-400 -mt-2">
              We detected <strong>{friendlyTimezone(form.timezone)}</strong>.
              Change it if that{"'"}s not right.
            </p>

            <Button type="submit" loading={loading} className="w-full">
              Create account
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-bear-500">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-bear-400 hover:text-bear-500 underline">
              Log in
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}
