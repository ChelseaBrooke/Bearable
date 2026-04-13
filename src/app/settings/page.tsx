'use client';

import { useSession } from 'next-auth/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import LoadingPaws from '@/components/ui/LoadingPaws';
import { COMMON_TIMEZONES, friendlyTimezone } from '@/lib/utils';
import type { PairingInfo } from '@/types/index';

type SessionUser = {
  name?: string | null;
  email?: string | null;
  timezone?: string;
};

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

export default function SettingsPage() {
  const { data: session, status, update } = useSession();
  const user = session?.user as SessionUser | undefined;

  const [displayName, setDisplayName] = useState('');
  const [timezone, setTimezone] = useState(COMMON_TIMEZONES[0] ?? 'America/New_York');
  const [pairing, setPairing] = useState<PairingInfo | null>(null);

  const [profileLoading, setProfileLoading] = useState(true);
  const [pairingLoading, setPairingLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [pairingError, setPairingError] = useState<string | null>(null);
  const [pairingSuccess, setPairingSuccess] = useState<string | null>(null);

  const timezoneOptions = useMemo(() => {
    const base = COMMON_TIMEZONES.map((tz) => ({
      value: tz,
      label: friendlyTimezone(tz),
    }));
    const tz = user?.timezone;
    if (tz && !COMMON_TIMEZONES.includes(tz)) {
      return [{ value: tz, label: friendlyTimezone(tz) }, ...base];
    }
    return base;
  }, [user?.timezone]);

  const loadPairing = useCallback(async () => {
    setPairingLoading(true);
    setPairingError(null);
    try {
      const res = await fetch('/api/pairing');
      if (!res.ok) {
        throw new Error(await readErrorMessage(res));
      }
      const json = await res.json();
      setPairing(parsePairingPayload(json));
    } catch (e) {
      setPairingError(e instanceof Error ? e.message : 'Could not load pairing');
    } finally {
      setPairingLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status !== 'authenticated') return;
    setDisplayName(user?.name?.trim() || '');
    const tz = user?.timezone?.trim();
    setTimezone(tz && tz.length > 0 ? tz : COMMON_TIMEZONES[0] ?? 'America/New_York');
    setProfileLoading(false);
  }, [status, user?.name, user?.timezone]);

  useEffect(() => {
    if (status === 'authenticated') {
      void loadPairing();
    }
  }, [status, loadPairing]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setSaving(true);
    try {
      const res = await fetch('/api/user', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: displayName.trim(),
          timezone,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof body?.error === 'string' ? body.error : 'Could not save settings');
      }
      await update({
        name: displayName.trim(),
        timezone,
      });
      setFormSuccess('Saved! Your profile is looking extra cozy 🐻');
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not save settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelPairing() {
    setPairingError(null);
    setPairingSuccess(null);
    setCancelling(true);
    try {
      const res = await fetch('/api/pairing', { method: 'DELETE' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof body?.error === 'string' ? body.error : 'Could not cancel pairing');
      }
      setPairing(null);
      setPairingSuccess('Pairing cancelled. Take your time finding the right den-mate.');
    } catch (e) {
      setPairingError(e instanceof Error ? e.message : 'Could not cancel pairing');
    } finally {
      setCancelling(false);
    }
  }

  const activePair =
    pairing && (pairing.status === 'active' || pairing.status === 'pending') ? pairing : null;

  if (status === 'loading' || profileLoading) {
    return (
      <div className="min-h-screen bg-bear-50">
        <Header />
        <main className="page-enter mx-auto max-w-2xl px-4 py-10">
          <LoadingPaws message="Gathering your settings…" />
        </main>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  return (
    <div className="min-h-screen bg-bear-50">
      <Header />
      <main className="page-enter mx-auto max-w-2xl px-4 py-8 pb-20 font-body">
        <div className="mb-8">
          <p className="text-sm font-semibold text-violet-500">Account</p>
          <h1 className="font-display text-3xl font-bold text-bear-800">Settings</h1>
          <p className="mt-1 text-bear-500">
            Tune your name and timezone, and manage your pairing — gently, like a bear with honey.
          </p>
        </div>

        <Card className="mb-8 border-bear-100">
          <h2 className="font-display text-xl font-bold text-bear-800">Profile</h2>
          <p className="mt-1 text-sm text-bear-500">Shown on invites, headers, and your partner&apos;s view.</p>

          {formSuccess && (
            <div
              className="mt-4 rounded-bear border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800"
              role="status"
            >
              {formSuccess}
            </div>
          )}
          {formError && (
            <div
              className="mt-4 rounded-bear border border-coral-200 bg-coral-50 px-4 py-3 text-sm text-coral-600"
              role="alert"
            >
              <span className="mr-1">⚠️</span>
              {formError}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="mt-6 space-y-5">
            <Input
              label="Display name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Sunny Bear"
              maxLength={80}
              hint="How you want your partner to see you."
            />
            <Select
              label="Timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              options={timezoneOptions}
            />
            <Button type="submit" loading={saving} className="w-full sm:w-auto">
              Save changes
            </Button>
          </form>
        </Card>

        <Card className="mb-8 border-sky-100 bg-gradient-to-br from-white to-sky-50/20">
          <h2 className="font-display text-xl font-bold text-bear-800">Current pairing</h2>
          <p className="mt-1 text-sm text-bear-500">See who you&apos;re synced with right now.</p>

          {pairingLoading ? (
            <div className="mt-6">
              <LoadingPaws message="Sniffing out pairing status…" />
            </div>
          ) : pairingError && !pairing ? (
            <div className="mt-4 rounded-bear border border-coral-200 bg-coral-50 px-4 py-3 text-sm text-coral-600">
              {pairingError}
            </div>
          ) : !activePair ? (
            <div className="mt-6 rounded-bear border border-dashed border-bear-200 bg-white/70 px-4 py-8 text-center">
              <div className="text-3xl">🐻🌙</div>
              <p className="mt-3 text-sm font-medium text-bear-600">No active pairing</p>
              <p className="mt-1 text-sm text-bear-400">
                Head to the dashboard to create or join a pair code whenever you&apos;re ready.
              </p>
            </div>
          ) : (
            <dl className="mt-6 space-y-3 text-sm">
              <div className="flex justify-between gap-4 rounded-bear bg-white/90 px-4 py-3 border border-bear-100">
                <dt className="text-bear-500">Status</dt>
                <dd className="font-semibold capitalize text-bear-800">{activePair.status}</dd>
              </div>
              <div className="flex justify-between gap-4 rounded-bear bg-white/90 px-4 py-3 border border-bear-100">
                <dt className="text-bear-500">Pair code</dt>
                <dd className="font-mono font-bold tracking-widest text-bear-800">{activePair.pairCode}</dd>
              </div>
              {activePair.partner && (
                <div className="flex justify-between gap-4 rounded-bear bg-white/90 px-4 py-3 border border-bear-100">
                  <dt className="text-bear-500">Partner</dt>
                  <dd className="font-semibold text-bear-800 text-right">
                    {activePair.partner.displayName?.trim() || activePair.partner.email}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </Card>

        <Card className="border-2 border-coral-200 bg-gradient-to-br from-coral-50/60 to-white">
          <div className="flex items-start gap-3">
            <span className="text-2xl" aria-hidden>
              ⚠️
            </span>
            <div>
              <h2 className="font-display text-xl font-bold text-coral-600">Danger zone</h2>
              <p className="mt-1 text-sm text-bear-600">
                Cancelling a pairing removes the shared calendar link between you and your partner.
                Your uploads stay yours.
              </p>
            </div>
          </div>

          {pairingSuccess && (
            <div
              className="mt-4 rounded-bear border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800"
              role="status"
            >
              {pairingSuccess}
            </div>
          )}
          {pairingError && activePair && (
            <div className="mt-4 rounded-bear border border-coral-200 bg-coral-50 px-4 py-3 text-sm text-coral-600">
              {pairingError}
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-bear bg-white/80 border border-coral-100 px-4 py-4">
            <div>
              <p className="font-semibold text-bear-800">Cancel pairing</p>
              <p className="text-sm text-bear-500">This cannot be undone from here without a new code.</p>
            </div>
            <Button
              variant="danger"
              disabled={!activePair || pairingLoading}
              loading={cancelling}
              onClick={() => void handleCancelPairing()}
            >
              Cancel pairing
            </Button>
          </div>
        </Card>
      </main>
    </div>
  );
}
