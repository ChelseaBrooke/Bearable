'use client';

interface LegendItem {
  label: string;
  colorClass: string;
  patternDesc: string;
}

const items: LegendItem[] = [
  {
    label: 'You (busy)',
    colorClass: 'cal-block-userA',
    patternDesc: 'Blue with left border',
  },
  {
    label: 'Partner (busy)',
    colorClass: 'cal-block-userB',
    patternDesc: 'Gold with left border',
  },
  {
    label: 'Both busy',
    colorClass: 'cal-block-both-busy',
    patternDesc: 'Violet with diagonal lines',
  },
  {
    label: 'Both free',
    colorClass: 'cal-block-shared-free',
    patternDesc: 'Teal highlight',
  },
];

export default function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-4 text-sm" role="list" aria-label="Calendar legend">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2" role="listitem">
          <div
            className={`h-5 w-8 rounded ${item.colorClass}`}
            title={item.patternDesc}
            aria-hidden
          />
          <span className="text-bear-700 font-medium">{item.label}</span>
        </div>
      ))}
    </div>
  );
}
