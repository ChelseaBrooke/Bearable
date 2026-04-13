'use client';

import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import LoadingPaws from '@/components/ui/LoadingPaws';
import Select from '@/components/ui/Select';
import UploadZone from '@/components/upload/UploadZone';
import { cn, formatTime } from '@/lib/utils';
import type { ScheduleBlockData, ScheduleUploadInfo } from '@/types/index';
import { DAYS_OF_WEEK } from '@/types/index';

type FlowStep = 'select' | 'preview' | 'processing' | 'results';
type UploadType = 'day' | 'week';

interface ManualBlockRow {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  title: string;
}

function readErrorMessageFromBody(body: unknown, fallback: string): string {
  if (body && typeof body === 'object') {
    const o = body as Record<string, unknown>;
    if (typeof o.error === 'string') return o.error;
    if (typeof o.message === 'string') return o.message;
  }
  return fallback;
}

/** Use when `res.json()` was already consumed in the same handler. */
function errorTextFromParsed(res: Response, json: unknown, fallback: string): string {
  const fromJson = readErrorMessageFromBody(json, '');
  return fromJson || res.statusText || fallback;
}

function parseScheduleUpload(data: unknown): ScheduleUploadInfo | null {
  if (data == null || typeof data !== 'object') return null;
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

function parseBlocksFromUpload(json: unknown): ScheduleBlockData[] {
  if (!json || typeof json !== 'object') return [];
  const o = json as Record<string, unknown>;
  if (Array.isArray(o.blocks)) {
    return o.blocks.filter(Boolean) as ScheduleBlockData[];
  }
  const data = o.data;
  if (data && typeof data === 'object') {
    const inner = (data as Record<string, unknown>).blocks;
    if (Array.isArray(inner)) {
      return inner.filter(Boolean) as ScheduleBlockData[];
    }
  }
  return [];
}

function newManualRow(): ManualBlockRow {
  return {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `row-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    dayOfWeek: 0,
    startTime: '09:00',
    endTime: '17:00',
    title: '',
  };
}

function dayLabel(dayOfWeek: number): string {
  if (dayOfWeek >= 0 && dayOfWeek < DAYS_OF_WEEK.length) {
    return DAYS_OF_WEEK[dayOfWeek];
  }
  return `Day ${dayOfWeek}`;
}

type ScheduleSaveBlock = {
  dayOfWeek: number;
  date: string | null;
  startTime: string;
  endTime: string;
  title: string | null;
  blockType: 'busy' | 'free' | 'tentative';
};

function blockPayloadFromManual(row: ManualBlockRow): ScheduleSaveBlock {
  return {
    dayOfWeek: row.dayOfWeek,
    date: null,
    startTime: row.startTime,
    endTime: row.endTime,
    title: row.title.trim() || null,
    blockType: 'busy',
  };
}

export default function UploadPage() {
  const { status } = useSession();
  const router = useRouter();

  const [uploadType, setUploadType] = useState<UploadType>('week');
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<FlowStep>('select');
  const [extractedBlocks, setExtractedBlocks] = useState<ScheduleBlockData[]>([]);
  const [processError, setProcessError] = useState<string | null>(null);
  const [activeUploadNote, setActiveUploadNote] = useState(false);
  const [scheduleLoadFailed, setScheduleLoadFailed] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualRows, setManualRows] = useState<ManualBlockRow[]>(() => [newManualRow()]);
  const [manualError, setManualError] = useState<string | null>(null);

  const manualAnchorRef = useRef<HTMLDetailsElement>(null);

  const previewUrl = useMemo(() => {
    if (!file) return null;
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/schedule');
        if (!res.ok) {
          if (!cancelled) setScheduleLoadFailed(true);
          return;
        }
        const json = await res.json();
        const upload = parseScheduleUpload(json);
        if (!cancelled && upload?.isActive) {
          setActiveUploadNote(true);
        }
      } catch {
        if (!cancelled) setScheduleLoadFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const openManualSection = useCallback(() => {
    setManualOpen(true);
    requestAnimationFrame(() => {
      manualAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  const goBackToSelect = useCallback(() => {
    setFile(null);
    setStep('select');
    setProcessError(null);
    setSaveError(null);
  }, []);

  const runProcess = useCallback(async () => {
    if (!file) return;
    setStep('processing');
    setProcessError(null);
    setSaveError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('uploadType', uploadType);
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      let json: unknown = {};
      try {
        json = await res.json();
      } catch {
        json = {};
      }
      if (!res.ok) {
        const msg = errorTextFromParsed(res, json, 'We could not read that screenshot.');
        setProcessError(msg || 'We could not read that screenshot.');
        setExtractedBlocks([]);
        setStep('results');
        return;
      }
      const blocks = parseBlocksFromUpload(json);
      if (blocks.length === 0) {
        setProcessError(
          'We could not spot any events on that screenshot. Try a clearer crop or enter your schedule manually.'
        );
        setExtractedBlocks([]);
      } else {
        setExtractedBlocks(blocks);
        setProcessError(null);
      }
      setStep('results');
    } catch {
      setProcessError('Something went wrong while reading your screenshot. Please try again.');
      setExtractedBlocks([]);
      setStep('results');
    }
  }, [file, uploadType]);

  const saveSchedule = useCallback(
    async (blocks: ScheduleSaveBlock[]) => {
      setSaving(true);
      setSaveError(null);
      setManualError(null);
      try {
        const res = await fetch('/api/schedule', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uploadType, blocks }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = errorTextFromParsed(res, json, 'Could not save schedule');
          setSaveError(msg);
          return false;
        }
        router.push('/dashboard');
        return true;
      } catch {
        setSaveError('Could not save your schedule. Check your connection and try again.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [router, uploadType]
  );

  const handleSaveExtracted = useCallback(async () => {
    if (extractedBlocks.length === 0) return;
    const blocks = extractedBlocks.map((b) => ({
      dayOfWeek: b.dayOfWeek,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      title: b.title,
      blockType: b.blockType,
    }));
    await saveSchedule(blocks);
  }, [extractedBlocks, saveSchedule]);

  const handleSaveManual = useCallback(async () => {
    const rows = manualRows;
    if (rows.length === 0) {
      setManualError('Add at least one time block.');
      return;
    }
    for (const row of rows) {
      const [sh, sm] = row.startTime.split(':').map(Number);
      const [eh, em] = row.endTime.split(':').map(Number);
      const startM = sh * 60 + sm;
      const endM = eh * 60 + em;
      if (Number.isNaN(startM) || Number.isNaN(endM) || endM <= startM) {
        setManualError('Each block needs an end time after the start time.');
        return;
      }
    }
    setManualError(null);
    await saveSchedule(rows.map(blockPayloadFromManual));
  }, [manualRows, saveSchedule]);

  const dayOptions = DAYS_OF_WEEK.map((d, i) => ({ value: String(i), label: d }));

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-bear-50 font-body">
        <Header />
        <main className="page-enter mx-auto max-w-3xl px-4 py-16">
          <Card padding="lg" className="shadow-soft-lg">
            <LoadingPaws message="Waking the den…" />
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bear-50 font-body">
      <Header />
      <main className="page-enter mx-auto max-w-3xl px-4 py-8 pb-20">
        <div className="mb-8 text-center">
          <h1 className="font-display text-3xl font-bold text-bear-800">Upload your schedule</h1>
          <p className="mt-2 text-bear-600">
            Share a Teams calendar screenshot and we will line it up with your partner&apos;s week.
          </p>
        </div>

        {activeUploadNote && (
          <div className="mb-6 rounded-bear border border-honey-300 bg-honey-100/80 px-4 py-3 text-center text-sm font-medium text-bear-800 shadow-soft">
            🐻 This will replace your current schedule.
          </div>
        )}

        {scheduleLoadFailed && !activeUploadNote && (
          <p className="mb-4 text-center text-xs text-bear-400">
            Could not check your existing schedule — you can still upload.
          </p>
        )}

        <Card padding="lg" className="shadow-soft-lg border-bear-100">
          {step === 'select' && (
            <div className="space-y-8">
              <div>
                <p className="mb-3 text-sm font-semibold text-bear-700">Screenshot shows</p>
                <div className="flex flex-wrap gap-3">
                  {(['day', 'week'] as const).map((t) => (
                    <label
                      key={t}
                      className={cn(
                        'flex cursor-pointer items-center gap-2 rounded-bear border-2 px-4 py-3 text-sm font-semibold shadow-soft transition-colors',
                        uploadType === t
                          ? 'border-bear-400 bg-honey-100 text-bear-800'
                          : 'border-bear-200 bg-white text-bear-600 hover:border-bear-300'
                      )}
                    >
                      <input
                        type="radio"
                        name="uploadType"
                        className="border-bear-300 text-bear-400 focus:ring-bear-400"
                        checked={uploadType === t}
                        onChange={() => setUploadType(t)}
                      />
                      {t === 'day' ? 'Single day' : 'Full week'}
                    </label>
                  ))}
                </div>
              </div>

              <UploadZone
                key={file ? `f-${file.name}-${file.size}` : 'empty'}
                onFileSelected={setFile}
                disabled={false}
              />

              <div className="flex flex-wrap justify-center gap-3">
                <Button
                  size="lg"
                  disabled={!file}
                  onClick={() => file && setStep('preview')}
                >
                  Preview screenshot
                </Button>
              </div>
            </div>
          )}

          {step === 'preview' && file && previewUrl && (
            <div className="space-y-6">
              <div className="overflow-hidden rounded-bear border-2 border-bear-200 bg-white shadow-soft">
                <img
                  src={previewUrl}
                  alt="Your schedule screenshot preview"
                  className="mx-auto max-h-[28rem] w-full object-contain"
                />
              </div>
              <p className="text-center text-sm text-bear-600">
                View type:{' '}
                <span className="font-semibold text-bear-800">
                  {uploadType === 'day' ? 'Single day' : 'Full week'}
                </span>
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Button variant="secondary" onClick={goBackToSelect}>
                  Change file
                </Button>
                <Button size="lg" onClick={runProcess}>
                  Process this screenshot
                </Button>
              </div>
            </div>
          )}

          {step === 'processing' && (
            <LoadingPaws message="Your bear is reading the grid… hang tight!" />
          )}

          {step === 'results' && (
            <div className="space-y-6">
              {processError && (
                <div className="rounded-bear border border-coral-200 bg-coral-50 px-4 py-4 text-center shadow-soft">
                  <p className="font-semibold text-coral-800">🐻 {processError}</p>
                  <div className="mt-4 flex flex-wrap justify-center gap-3">
                    <Button variant="secondary" onClick={() => setStep('preview')}>
                      Retry with same image
                    </Button>
                    <Button variant="ghost" onClick={openManualSection}>
                      Enter schedule manually
                    </Button>
                  </div>
                </div>
              )}

              {!processError && extractedBlocks.length > 0 && (
                <>
                  <p className="text-center text-sm font-medium text-bear-700">
                    🐻 Here is what we found — give it a quick look before saving.
                  </p>
                  <div className="overflow-x-auto rounded-bear border border-bear-200 shadow-soft">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-bear-100 text-bear-800">
                        <tr>
                          <th className="px-4 py-2 font-semibold">Day</th>
                          <th className="px-4 py-2 font-semibold">Start</th>
                          <th className="px-4 py-2 font-semibold">End</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-bear-100 bg-white text-bear-700">
                        {extractedBlocks.map((b) => (
                          <tr key={b.id}>
                            <td className="px-4 py-2.5">{dayLabel(b.dayOfWeek)}</td>
                            <td className="px-4 py-2.5 font-mono text-xs">{formatTime(b.startTime)}</td>
                            <td className="px-4 py-2.5 font-mono text-xs">{formatTime(b.endTime)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3">
                    <Button variant="secondary" onClick={() => setStep('preview')}>
                      Back to preview
                    </Button>
                    <Button size="lg" loading={saving} onClick={handleSaveExtracted}>
                      Save and use this schedule
                    </Button>
                  </div>
                </>
              )}

              {saveError && (
                <p className="text-center text-sm font-medium text-coral-600">🐻 {saveError}</p>
              )}
            </div>
          )}
        </Card>

        <details
          ref={manualAnchorRef}
          id="manual-schedule"
          className="mt-8 rounded-bear border border-bear-200 bg-white shadow-soft-lg open:shadow-soft"
          open={manualOpen}
          onToggle={(e) => setManualOpen((e.currentTarget as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer list-none rounded-bear px-6 py-4 font-display text-lg font-bold text-bear-800 transition-colors hover:bg-bear-50 [&::-webkit-details-marker]:hidden">
            <span className="flex items-center justify-between gap-2">
              <span>Or enter your schedule manually</span>
              <span className="text-bear-400" aria-hidden>
                {manualOpen ? '▼' : '▶'}
              </span>
            </span>
          </summary>
          <div className="border-t border-bear-100 px-6 py-6">
            <p className="mb-6 text-sm text-bear-600">
              Add one row per busy block. We will treat these as{' '}
              <span className="font-semibold text-bear-800">
                {uploadType === 'day' ? 'a single day' : 'your week'}
              </span>
              .
            </p>

            <div className="space-y-4">
              {manualRows.map((row) => (
                <div
                  key={row.id}
                  className="rounded-bear border border-bear-100 bg-bear-50/50 p-4 shadow-soft"
                >
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
                    <div className="lg:col-span-3">
                      <Select
                        label="Day"
                        value={String(row.dayOfWeek)}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setManualRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, dayOfWeek: v } : r))
                          );
                        }}
                        options={dayOptions}
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <Input
                        label="Start"
                        type="time"
                        value={row.startTime}
                        onChange={(e) =>
                          setManualRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, startTime: e.target.value } : r))
                          )
                        }
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <Input
                        label="End"
                        type="time"
                        value={row.endTime}
                        onChange={(e) =>
                          setManualRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, endTime: e.target.value } : r))
                          )
                        }
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <Input
                        label="Title (optional)"
                        value={row.title}
                        placeholder="Deep work, meetings…"
                        onChange={(e) =>
                          setManualRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, title: e.target.value } : r))
                          )
                        }
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={manualRows.length <= 1}
                      onClick={() =>
                        setManualRows((prev) => prev.filter((r) => r.id !== row.id))
                      }
                    >
                      Remove block
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex justify-center">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setManualRows((prev) => [...prev, newManualRow()])}
              >
                Add time block
              </Button>
            </div>

            {manualError && (
              <p className="mt-4 text-center text-sm font-medium text-coral-600">🐻 {manualError}</p>
            )}
            {saveError && (
              <p className="mt-2 text-center text-sm font-medium text-coral-600">🐻 {saveError}</p>
            )}

            <div className="mt-6 flex justify-center">
              <Button size="lg" loading={saving} onClick={handleSaveManual}>
                Save manual schedule
              </Button>
            </div>
          </div>
        </details>

        <p className="mt-8 text-center text-sm text-bear-500">
          Prefer not to upload?{' '}
          <Link href="/dashboard" className="font-semibold text-bear-600 underline hover:text-bear-800">
            Back to dashboard
          </Link>
        </p>
      </main>
    </div>
  );
}
