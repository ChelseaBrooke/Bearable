'use client';

import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import LoadingPaws from '@/components/ui/LoadingPaws';
import { cn, friendlyTimezone } from '@/lib/utils';
import type { PairingInfo, ScheduleUploadInfo } from '@/types/index';

function parsePairingPayload(data: unknown): PairingInfo | null {
  if (data == null) return null;
  if (typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  if ('pairing' in obj) {
    const p = obj.pairing;
    if (p == null || typeof p !== 'object') return null;
    return p as PairingInfo;
  }
  if ('id' in obj && 'pairCode' in obj && 'status' in obj) {
    return obj as unknown as PairingInfo;
  }
  return null;
}

function parseSchedulePayload(data: unknown): ScheduleUploadInfo | null {
  if (data == null) return null;
  if (typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;
  if ('upload' in obj && obj.upload != null && typeof obj.upload === 'object') {
    return obj.upload as ScheduleUploadInfo;
  }
  if ('schedule' in obj && obj.schedule != null && typeof obj.schedule === 'object') {
    return obj.schedule as ScheduleUploadInfo;
  }
  if ('latestUpload' in obj && obj.latestUpload != null && typeof obj.latestUpload === 'object') {
    return obj.latestUpload as ScheduleUploadInfo;
  }
  if ('id' in obj && 'uploadType' in obj) {
    return obj as unknown as ScheduleUploadInfo;
  }
  return null;
}

async function readErrorMessage(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (body && typeof body === 'object') {
      if (typeof (body as { error?: string }).error === 'string') {
        return (body as { error: string }).error;
      }
      if (typeof (body as { message?: string }).message === 'string') {
        return (body as { message: string }).message;
      }
    }
  } catch {
    /* ignore */
  }
  return res.statusText || 'Something went wrong';
}

function formatWhen(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function DashboardPage() {
  const { data: session, status } = useSession();

  const [pairing, setPairing] = useState<PairingInfo | null>(null);
  const [upload, setUpload] = useState<ScheduleUploadInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [creatingPair, setCreatingPair] = useState(false);
  const [joiningPair, setJoiningPair] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    setFetchError(null);
    setLoading(true);
    try {
      const [pairRes, schedRes] = await Promise.all([
        fetch('/api/pairing'),
        fetch('/api/schedule'),
      ]);

      if (!pairRes.ok) {
        throw new Error(await readErrorMessage(pairRes));
      }
      if (!schedRes.ok) {
        throw new Error(await readErrorMessage(schedRes));
      }

      const [pairJson, schedJson] = await Promise.all([pairRes.json(), schedRes.json()]);
      setPairing(parsePairingPayload(pairJson));
      setUpload(parseSchedulePayload(schedJson));
    } catch (e) {
      setFetchError(e instanceof Error ? e.message : 'Could not load your den');
    } finally {
      setLoading(false);
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (status === 'authenticated') {
      void loadData();
    }
  }, [status, loadData]);

  async function handleCreatePair() {
    setActionError(null);
    setCreatingPair(true);
    try {
      const res = await fetch('/api/pairing', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof body?.error === 'string' ? body.error : 'Could not create a pair code');
      }
      const next = parsePairingPayload(body);
      if (next) setPairing(next);
      else await loadData();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not create a pair code');
    } finally {
      setCreatingPair(false);
    }
  }

  async function handleJoinPair(e: React.FormEvent) {
    e.preventDefault();
    setJoinError(null);
    setJoiningPair(true);
    try {
      const code = joinCode.trim().toUpperCase();
      if (!code) {
        setJoinError('Enter a pair code first 🐻');
        return;
      }
      const res = await fetch('/api/pairing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pairCode: code }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof body?.error === 'string' ? body.error : 'Could not join with that code');
      }
      const next = parsePairingPayload(body);
      if (next) setPairing(next);
      else await loadData();
      setJoinCode('');
    } catch (e) {
      setJoinError(e instanceof Error ? e.message : 'Could not join with that code');
    } finally {
      setJoiningPair(false);
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setActionError('Clipboard did not cooperate — try copying manually.');
    }
  }

  const canViewCalendar = pairing?.status === 'active' && pairing.partner != null;

  if (status === 'loading' || (status === 'authenticated' && !ready)) {
    return (
      <div className="min-h-screen bg-bear-50">
        <Header />
        <main className="page-enter mx-auto max-w-4xl px-4 py-10">
          <LoadingPaws message="Waking up your dashboard…" />
        </main>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  const uploadLabel =
    upload?.uploadType === 'week' ? 'Week view' : upload?.uploadType === 'day' ? 'Day view' : 'Schedule';

  return (
    <div className="min-h-screen bg-bear-50">
      <Header />
      <main className="page-enter mx-auto max-w-4xl px-4 py-8 pb-16 font-body">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-honey-500">Your cozy hub</p>
            <h1 className="font-display text-3xl font-bold text-bear-800">
              Hi there, {session?.user?.name?.trim() || 'friend'} 🐻
            </h1>
            <p className="mt-1 text-bear-500">
              Uploads, pairing, and your shared calendar — all in one place.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void loadData()} disabled={loading}>
            Refresh
          </Button>
        </div>

        {fetchError && (
          <div
            className="mb-6 rounded-bear border border-coral-200 bg-coral-50 px-4 py-3 text-sm text-coral-600"
            role="alert"
          >
            <span className="mr-1">⚠️</span>
            {fetchError}
          </div>
        )}

        {actionError && (
          <div
            className="mb-6 rounded-bear border border-coral-200 bg-coral-50 px-4 py-3 text-sm text-coral-600"
            role="alert"
          >
            <span className="mr-1">🐻‍❄️</span>
            {actionError}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Upload status */}
          <Card className="relative overflow-hidden border-honey-100 bg-gradient-to-br from-white to-honey-50/40">
            <div className="absolute -right-6 -top-6 text-6xl opacity-[0.12] select-none" aria-hidden>
              📅
            </div>
            <div className="relative">
              <h2 className="font-display text-xl font-bold text-bear-800">Your latest upload</h2>
              <p className="mt-1 text-sm text-bear-500">
                We use this to build your side of the shared calendar.
              </p>

              {!upload ? (
                <div className="mt-6 rounded-bear border border-dashed border-bear-200 bg-white/70 px-4 py-8 text-center">
                  <div className="text-3xl">🐻💤</div>
                  <p className="mt-3 text-sm font-medium text-bear-600">No uploads yet</p>
                  <p className="mt-1 text-sm text-bear-400">
                    Snap your Teams week and we&apos;ll turn it into sweet, structured blocks.
                  </p>
                  <Link href="/upload" className="mt-5 inline-block">
                    <Button>Upload a schedule</Button>
                  </Link>
                </div>
              ) : (
                <dl className="mt-6 space-y-3 text-sm">
                  <div className="flex justify-between gap-4 rounded-bear bg-white/80 px-4 py-3 border border-bear-100">
                    <dt className="text-bear-500">Type</dt>
                    <dd className="font-semibold text-bear-800">{uploadLabel}</dd>
                  </div>
                  <div className="flex justify-between gap-4 rounded-bear bg-white/80 px-4 py-3 border border-bear-100">
                    <dt className="text-bear-500">Uploaded</dt>
                    <dd className="font-semibold text-bear-800">{formatWhen(upload.createdAt)}</dd>
                  </div>
                  <div className="flex justify-between gap-4 rounded-bear bg-white/80 px-4 py-3 border border-bear-100">
                    <dt className="text-bear-500">Timezone</dt>
                    <dd className="font-semibold text-bear-800 text-right">
                      {friendlyTimezone(upload.sourceTimezone)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-4 rounded-bear bg-white/80 px-4 py-3 border border-bear-100">
                    <dt className="text-bear-500">Status</dt>
                    <dd>
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold',
                          upload.processingStatus === 'completed' && 'bg-teal-100 text-teal-700',
                          upload.processingStatus === 'processing' && 'bg-sky-100 text-sky-700',
                          upload.processingStatus === 'pending' && 'bg-honey-100 text-bear-700',
                          upload.processingStatus === 'failed' && 'bg-coral-100 text-coral-600'
                        )}
                      >
                        {upload.processingStatus}
                      </span>
                    </dd>
                  </div>
                  {upload.processedAt && (
                    <div className="flex justify-between gap-4 rounded-bear bg-white/80 px-4 py-3 border border-bear-100">
                      <dt className="text-bear-500">Processed</dt>
                      <dd className="font-semibold text-bear-800">{formatWhen(upload.processedAt)}</dd>
                    </div>
                  )}
                  <Link href="/upload" className="mt-2 block">
                    <Button variant="secondary" className="w-full">
                      Upload a new week
                    </Button>
                  </Link>
                </dl>
              )}
            </div>
          </Card>

          {/* Pairing */}
          <Card className="relative overflow-hidden border-sky-100 bg-gradient-to-br from-white to-sky-50/30">
            <div className="absolute -right-4 -top-2 text-5xl opacity-[0.1] select-none" aria-hidden>
              🐾
            </div>
            <div className="relative">
              <h2 className="font-display text-xl font-bold text-bear-800">Pairing</h2>
              <p className="mt-1 text-sm text-bear-500">
                Share a code with your person — then your calendars can cuddle.
              </p>

              {!pairing && (
                <div className="mt-6 space-y-5">
                  <div className="rounded-bear border border-dashed border-bear-200 bg-white/70 px-4 py-6 text-center">
                    <div className="text-3xl">🧸✨</div>
                    <p className="mt-3 text-sm font-medium text-bear-600">You&apos;re not paired yet</p>
                    <p className="mt-1 text-sm text-bear-400">
                      Create a code to share, or paste one you received.
                    </p>
                    <Button
                      className="mt-4"
                      onClick={() => void handleCreatePair()}
                      loading={creatingPair}
                    >
                      Create a pair code
                    </Button>
                  </div>

                  <form onSubmit={handleJoinPair} className="space-y-3 rounded-bear bg-white/80 p-4 border border-bear-100">
                    <p className="text-sm font-semibold text-bear-700">Join with a code</p>
                    <Input
                      label="Pair code"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ABC123"
                      maxLength={8}
                      hint="Codes are short, friendly, and case-insensitive."
                      error={joinError ?? undefined}
                    />
                    <Button type="submit" variant="secondary" className="w-full" loading={joiningPair}>
                      Join den
                    </Button>
                  </form>
                </div>
              )}

              {pairing && pairing.status === 'pending' && (
                <div className="mt-6 space-y-4">
                  <div className="rounded-bear bg-honey-50 border border-honey-200 px-4 py-3 text-sm text-bear-700">
                    <span className="font-semibold">Waiting for your partner</span>
                    <span className="block text-bear-500 mt-1">
                      Share this code so they can hop into your shared calendar den.
                    </span>
                  </div>
                  <div className="rounded-bear bg-white border-2 border-bear-200 p-4 text-center shadow-soft">
                    <p className="text-xs font-bold uppercase tracking-widest text-bear-400">Your code</p>
                    <p className="mt-2 font-mono text-3xl font-bold tracking-[0.35em] text-bear-800">
                      {pairing.pairCode}
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-4"
                      type="button"
                      onClick={() => void copyCode(pairing.pairCode)}
                    >
                      {copied ? 'Copied!' : 'Copy code'}
                    </Button>
                  </div>
                  <form onSubmit={handleJoinPair} className="space-y-3 rounded-bear bg-white/80 p-4 border border-bear-100">
                    <p className="text-sm font-semibold text-bear-700">Prefer to join instead?</p>
                    <Input
                      label="Pair code"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="Their code"
                      error={joinError ?? undefined}
                    />
                    <Button type="submit" variant="ghost" className="w-full" loading={joiningPair}>
                      Join with a code
                    </Button>
                  </form>
                </div>
              )}

              {pairing && pairing.status === 'active' && (
                <div className="mt-6 space-y-4">
                  <div className="rounded-bear bg-teal-50 border border-teal-100 px-4 py-3 flex gap-3 items-start">
                    <span className="text-2xl" aria-hidden>
                      🐻‍❤️‍🐻
                    </span>
                    <div>
                      <p className="font-display font-bold text-bear-800">You&apos;re paired!</p>
                      <p className="text-sm text-bear-600 mt-1">
                        With{' '}
                        <span className="font-semibold">
                          {pairing.partner?.displayName?.trim() ||
                            pairing.partner?.email ||
                            'your partner'}
                        </span>
                      </p>
                    </div>
                  </div>
                  {pairing.partner && (
                    <div className="rounded-bear bg-white border border-bear-100 p-4 text-sm space-y-2">
                      <div className="flex justify-between gap-2">
                        <span className="text-bear-500">Their upload</span>
                        <span className="font-semibold text-bear-800">
                          {pairing.partner.hasActiveUpload ? 'Ready 🍯' : 'Not yet 🐾'}
                        </span>
                      </div>
                      {pairing.partner.lastUploadAt && (
                        <div className="flex justify-between gap-2">
                          <span className="text-bear-500">Last upload</span>
                          <span className="font-semibold text-bear-800">
                            {formatWhen(pairing.partner.lastUploadAt)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {pairing && pairing.status === 'cancelled' && (
                <div className="mt-6 rounded-bear border border-bear-200 bg-white/70 px-4 py-6 text-center">
                  <div className="text-3xl">🐻🍂</div>
                  <p className="mt-3 text-sm font-medium text-bear-600">This pairing was cancelled</p>
                  <p className="mt-1 text-sm text-bear-400">Start fresh whenever you&apos;re ready.</p>
                  <Button className="mt-4" onClick={() => void handleCreatePair()} loading={creatingPair}>
                    Create a new pair code
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Combined calendar CTA */}
        <Card
          padding="lg"
          className={cn(
            'mt-8 border-2',
            canViewCalendar
              ? 'border-honey-200 bg-gradient-to-r from-honey-50 via-white to-sky-50'
              : 'border-bear-100 bg-white/80'
          )}
        >
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold text-bear-800 flex items-center gap-2">
                Combined calendar
                <span className="text-2xl" aria-hidden>
                  🗓️
                </span>
              </h2>
              <p className="mt-2 max-w-xl text-bear-500">
                {canViewCalendar
                  ? 'See both schedules together — overlaps pop, free time glows.'
                  : "Once you're actively paired, this unlocks your merged week view."}
              </p>
            </div>
            {canViewCalendar ? (
              <Link href="/calendar">
                <Button size="lg" className="w-full md:w-auto shadow-glow">
                  View combined calendar
                </Button>
              </Link>
            ) : (
              <Button size="lg" disabled className="w-full md:w-auto">
                View combined calendar
              </Button>
            )}
          </div>
        </Card>
      </main>
    </div>
  );
}
