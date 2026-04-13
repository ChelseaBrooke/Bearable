'use client';

import { useCallback, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import Button from '@/components/ui/Button';

const ACCEPT = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
const MAX_BYTES = 10 * 1024 * 1024;

function isAcceptedImage(file: File): boolean {
  const ext = file.name.split('.').pop()?.toLowerCase();
  const okExt = ext === 'png' || ext === 'jpg' || ext === 'jpeg' || ext === 'webp';
  const okMime =
    file.type === 'image/png' ||
    file.type === 'image/jpeg' ||
    file.type === 'image/webp';
  return okMime || (!!ext && okExt);
}

interface UploadZoneProps {
  onFileSelected: (file: File) => void;
  disabled?: boolean;
}

export default function UploadZone({ onFileSelected, disabled }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = useCallback(
    (file: File | null) => {
      setError(null);
      if (!file) return;
      if (!isAcceptedImage(file)) {
        setError('Please choose a PNG, JPG, or WebP image.');
        return;
      }
      if (file.size > MAX_BYTES) {
        setError('That file is over 10MB — try a smaller screenshot.');
        return;
      }
      setSelectedName(file.name);
      onFileSelected(file);
    },
    [onFileSelected]
  );

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    handleFile(file);
    e.target.value = '';
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0] ?? null;
    handleFile(file);
  };

  return (
    <div className="w-full">
      <div
        onDragEnter={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setDragOver(false);
          }
        }}
        onDrop={onDrop}
        className={cn(
          'rounded-bear border-2 border-dashed border-bear-200 bg-bear-50/60 px-6 py-10 text-center transition-all duration-200',
          'shadow-soft',
          !disabled && 'hover:border-bear-300 hover:bg-bear-50',
          dragOver && !disabled && 'border-bear-400 bg-honey-100/80 shadow-soft-lg scale-[1.01]',
          disabled && 'opacity-60 pointer-events-none'
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          disabled={disabled}
          onChange={onInputChange}
        />

        <div className="mx-auto flex max-w-md flex-col items-center gap-3">
          <span className="text-4xl" aria-hidden>
            🐻
          </span>
          <p className="font-display text-lg font-bold text-bear-800">
            Drop your Teams screenshot here
          </p>
          <p className="text-sm text-bear-600">
            Use a clean screenshot • Include visible times • Show the full day or week grid
          </p>

          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            Choose file
          </Button>

          {selectedName && (
            <p className="mt-1 text-sm font-semibold text-bear-700">
              Selected: <span className="font-mono text-bear-600">{selectedName}</span>
            </p>
          )}
        </div>
      </div>

      {error && (
        <p className="mt-3 text-center text-sm font-medium text-coral-600" role="alert">
          🐻 {error}
        </p>
      )}
    </div>
  );
}
