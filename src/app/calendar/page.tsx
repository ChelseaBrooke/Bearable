'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import LoadingPaws from '@/components/ui/LoadingPaws';
import WeeklyCalendar from '@/components/calendar/WeeklyCalendar';
import Legend from '@/components/calendar/Legend';
import { friendlyTimezone } from '@/lib/utils';
import type { MergedCalendarData } from '@/types/index';

export default function CalendarPage() {
  const { data: session, status } = useSession();
  const [calData, setCalData] = useState<MergedCalendarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'authenticated') return;

    let cancelled = false;

    async function loadCalendar() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/calendar');
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          if (res.status === 403) {
            setError(
              'You need an active pairing to view the combined calendar. Head to the dashboard to pair up!'
            );
          } else {
            setError(
              (body as any)?.error || 'Could not load the calendar. Please try again.'
            );
          }
          return;
        }
        const data = await res.json();
        if (!cancelled) setCalData(data);
      } catch {
        if (!cancelled) setError('Could not connect. Check your internet and try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadCalendar();
    return () => { cancelled = true; };
  }, [status]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-bear-50">
        <Header />
        <LoadingPaws message="Loading…" />
      </div>
    );
  }

  const userAName = calData?.userA?.displayName || 'You';
  const userBName = calData?.userB?.displayName || 'Partner';

  return (
    <div className="min-h-screen bg-bear-50">
      <Header />
      <main className="page-enter mx-auto max-w-7xl px-4 py-8 pb-20">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-3xl font-bold text-bear-800">
              Combined Calendar 🗓️
            </h1>
            {calData && (
              <p className="mt-1 text-sm text-bear-500">
                <span className="font-semibold text-sky-600">{userAName}</span>
                {' + '}
                <span className="font-semibold text-bear-500">{userBName}</span>
                {' · Showing in '}
                <span className="font-semibold text-bear-700">
                  {friendlyTimezone(calData.displayTimezone)}
                </span>
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <Link href="/upload">
              <Button variant="secondary" size="sm">
                Update your schedule
              </Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="ghost" size="sm">
                Dashboard
              </Button>
            </Link>
          </div>
        </div>

        {loading && <LoadingPaws message="Building your shared week…" />}

        {error && (
          <Card className="text-center">
            <div className="py-8">
              <div className="text-4xl mb-4">🐻💤</div>
              <p className="text-bear-600 font-medium mb-2">{error}</p>
              <Link href="/dashboard">
                <Button variant="secondary" className="mt-4">
                  Go to Dashboard
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {!loading && !error && calData && (
          <div className="space-y-4">
            {/* Legend */}
            <Card padding="sm">
              <Legend />
            </Card>

            {/* Missing data warnings */}
            {calData.userA && calData.userA.blocks.length === 0 && (
              <div className="rounded-bear bg-honey-50 border border-honey-200 px-4 py-3 text-sm text-bear-700">
                <span className="font-semibold">🐻 You</span> {"haven't"} uploaded a schedule yet.{' '}
                <Link href="/upload" className="underline font-semibold hover:text-bear-900">
                  Upload now
                </Link>
              </div>
            )}

            {!calData.userB && (
              <div className="rounded-bear bg-sky-50 border border-sky-200 px-4 py-3 text-sm text-bear-700">
                <span className="font-semibold">Your partner</span> {"hasn't"} uploaded their schedule yet.
                Share the app with them so they can add theirs!
              </div>
            )}

            {calData.userB && calData.userB.blocks.length === 0 && (
              <div className="rounded-bear bg-sky-50 border border-sky-200 px-4 py-3 text-sm text-bear-700">
                <span className="font-semibold">{userBName}</span> {"hasn't"} uploaded a schedule yet.
              </div>
            )}

            {/* Calendar */}
            <WeeklyCalendar data={calData} />

            {/* Timezone info */}
            <div className="text-center text-xs text-bear-400 mt-2">
              {calData.userA && (
                <span>
                  {userAName}: {friendlyTimezone(calData.userA.timezone)}
                </span>
              )}
              {calData.userB && (
                <span>
                  {' · '}
                  {userBName}: {friendlyTimezone(calData.userB.timezone)}
                </span>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
