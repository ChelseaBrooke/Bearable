'use client';

import { useMemo, useState } from 'react';
import type { ScheduleBlockData, MergedCalendarData } from '@/types/index';
import { DAYS_OF_WEEK, DAY_ABBREVS, HOURS } from '@/types/index';
import { formatTime, cn, getTimezoneHourOffset, shiftTimeByHours, timeToMinutes } from '@/lib/utils';

interface Props {
  data: MergedCalendarData;
}

const START_HOUR = 7;
const END_HOUR = 22;
const SLOT_HEIGHT = 48;
const TOTAL_SLOTS = END_HOUR - START_HOUR;

interface PositionedBlock {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  title: string | null;
  owner: 'userA' | 'userB';
  top: number;
  height: number;
}

interface OverlapZone {
  dayOfWeek: number;
  top: number;
  height: number;
  type: 'both-busy' | 'shared-free';
  label: string;
}

function adjustBlocksForTimezone(
  blocks: ScheduleBlockData[],
  fromTz: string,
  toTz: string
): ScheduleBlockData[] {
  const hourDiff = getTimezoneHourOffset(fromTz, toTz);
  if (Math.abs(hourDiff) < 0.01) return blocks;

  return blocks.map((b) => {
    const newStart = shiftTimeByHours(b.startTime, hourDiff);
    const newEnd = shiftTimeByHours(b.endTime, hourDiff);

    let newDay = b.dayOfWeek;
    const originalStartMins = timeToMinutes(b.startTime);
    const shiftedStartMins = originalStartMins + hourDiff * 60;
    if (shiftedStartMins < 0) newDay = (newDay - 1 + 7) % 7;
    else if (shiftedStartMins >= 24 * 60) newDay = (newDay + 1) % 7;

    return { ...b, startTime: newStart, endTime: newEnd, dayOfWeek: newDay };
  });
}

function positionBlock(
  block: ScheduleBlockData,
  owner: 'userA' | 'userB'
): PositionedBlock | null {
  const startMins = timeToMinutes(block.startTime);
  const endMins = timeToMinutes(block.endTime);
  const calStartMins = START_HOUR * 60;
  const calEndMins = END_HOUR * 60;

  const clampedStart = Math.max(startMins, calStartMins);
  const clampedEnd = Math.min(endMins, calEndMins);
  if (clampedStart >= clampedEnd) return null;

  const top = ((clampedStart - calStartMins) / 60) * SLOT_HEIGHT;
  const height = ((clampedEnd - clampedStart) / 60) * SLOT_HEIGHT;

  return {
    dayOfWeek: block.dayOfWeek,
    startTime: block.startTime,
    endTime: block.endTime,
    title: block.title,
    owner,
    top,
    height: Math.max(height, 12),
  };
}

function computeOverlaps(
  userABlocks: PositionedBlock[],
  userBBlocks: PositionedBlock[]
): OverlapZone[] {
  const overlaps: OverlapZone[] = [];

  for (let day = 0; day < 7; day++) {
    const aDay = userABlocks.filter((b) => b.dayOfWeek === day);
    const bDay = userBBlocks.filter((b) => b.dayOfWeek === day);

    for (const a of aDay) {
      for (const b of bDay) {
        const overlapTop = Math.max(a.top, b.top);
        const overlapBottom = Math.min(a.top + a.height, b.top + b.height);
        if (overlapTop < overlapBottom) {
          overlaps.push({
            dayOfWeek: day,
            top: overlapTop,
            height: overlapBottom - overlapTop,
            type: 'both-busy',
            label: 'Both busy',
          });
        }
      }
    }
  }

  return overlaps;
}

function BlockTooltip({ block }: { block: PositionedBlock }) {
  return (
    <div className="absolute left-0 right-0 -top-1 z-50 pointer-events-none">
      <div className="bg-bear-900 text-white text-xs rounded-lg px-3 py-2 shadow-lg mx-1">
        <p className="font-bold">{block.title || (block.owner === 'userA' ? 'You' : 'Partner')}</p>
        <p>{formatTime(block.startTime)} – {formatTime(block.endTime)}</p>
        <p className="text-bear-300 capitalize">{block.owner === 'userA' ? 'Your block' : "Partner's block"}</p>
      </div>
    </div>
  );
}

export default function WeeklyCalendar({ data }: Props) {
  const [hoveredBlock, setHoveredBlock] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'conflicts' | 'free'>('all');

  const displayTz = data.displayTimezone;

  const { posA, posB, overlaps } = useMemo(() => {
    const adjustedA = data.userA
      ? adjustBlocksForTimezone(
          data.userA.blocks.filter((b) => b.blockType === 'busy'),
          data.userA.timezone,
          displayTz
        )
      : [];

    const adjustedB = data.userB
      ? adjustBlocksForTimezone(
          data.userB.blocks.filter((b) => b.blockType === 'busy'),
          data.userB.timezone,
          displayTz
        )
      : [];

    const posA = adjustedA
      .map((b) => positionBlock(b, 'userA'))
      .filter(Boolean) as PositionedBlock[];
    const posB = adjustedB
      .map((b) => positionBlock(b, 'userB'))
      .filter(Boolean) as PositionedBlock[];

    return { posA, posB, overlaps: computeOverlaps(posA, posB) };
  }, [data, displayTz]);

  function getBlocksForDay(day: number) {
    let aBlocks = posA.filter((b) => b.dayOfWeek === day);
    let bBlocks = posB.filter((b) => b.dayOfWeek === day);
    let dayOverlaps = overlaps.filter((o) => o.dayOfWeek === day);

    if (filter === 'conflicts') {
      const conflictTops = new Set(dayOverlaps.map((o) => `${o.top}-${o.height}`));
      aBlocks = aBlocks.filter((b) =>
        dayOverlaps.some(
          (o) => b.top < o.top + o.height && b.top + b.height > o.top
        )
      );
      bBlocks = bBlocks.filter((b) =>
        dayOverlaps.some(
          (o) => b.top < o.top + o.height && b.top + b.height > o.top
        )
      );
    } else if (filter === 'free') {
      aBlocks = [];
      bBlocks = [];
      dayOverlaps = [];
    }

    return { aBlocks, bBlocks, dayOverlaps };
  }

  const totalHeight = TOTAL_SLOTS * SLOT_HEIGHT;

  return (
    <div className="space-y-4">
      {/* Filter toggles */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-bear-600 mr-1">Show:</span>
        {[
          { key: 'all' as const, label: 'Everything' },
          { key: 'conflicts' as const, label: 'Conflicts only' },
        ].map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={cn(
              'px-3 py-1 rounded-bear text-sm font-medium transition-all',
              filter === key
                ? 'bg-bear-400 text-white shadow-soft'
                : 'bg-white text-bear-600 border border-bear-200 hover:border-bear-300'
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="overflow-x-auto rounded-bear border border-bear-200 bg-white shadow-soft">
        <div className="min-w-[800px]">
          {/* Day headers */}
          <div className="grid grid-cols-[60px_repeat(7,1fr)] border-b border-bear-200 bg-bear-50">
            <div className="p-2 text-xs font-bold text-bear-400 text-center">Time</div>
            {DAYS_OF_WEEK.map((day, i) => (
              <div
                key={day}
                className="p-2 text-center font-display font-bold text-sm text-bear-700 border-l border-bear-100"
              >
                <span className="hidden sm:inline">{day}</span>
                <span className="sm:hidden">{DAY_ABBREVS[i]}</span>
              </div>
            ))}
          </div>

          {/* Time grid */}
          <div className="grid grid-cols-[60px_repeat(7,1fr)]">
            {/* Time labels column */}
            <div className="relative" style={{ height: totalHeight }}>
              {HOURS.filter((h) => h >= START_HOUR && h < END_HOUR).map((hour) => (
                <div
                  key={hour}
                  className="absolute left-0 right-0 text-xs text-bear-400 font-medium text-right pr-2"
                  style={{ top: (hour - START_HOUR) * SLOT_HEIGHT - 6 }}
                >
                  {formatTime(`${hour}:00`)}
                </div>
              ))}
            </div>

            {/* Day columns */}
            {Array.from({ length: 7 }, (_, dayIdx) => {
              const { aBlocks, bBlocks, dayOverlaps } = getBlocksForDay(dayIdx);
              const hasAnyBlocks = aBlocks.length > 0 || bBlocks.length > 0;

              return (
                <div
                  key={dayIdx}
                  className="relative border-l border-bear-100"
                  style={{ height: totalHeight }}
                >
                  {/* Hour lines */}
                  {HOURS.filter((h) => h >= START_HOUR && h < END_HOUR).map((hour) => (
                    <div
                      key={hour}
                      className="absolute left-0 right-0 border-t border-bear-50"
                      style={{ top: (hour - START_HOUR) * SLOT_HEIGHT }}
                    />
                  ))}

                  {/* Half-hour lines */}
                  {HOURS.filter((h) => h >= START_HOUR && h < END_HOUR).map((hour) => (
                    <div
                      key={`${hour}-half`}
                      className="absolute left-0 right-0 border-t border-bear-50/50 border-dashed"
                      style={{ top: (hour - START_HOUR) * SLOT_HEIGHT + SLOT_HEIGHT / 2 }}
                    />
                  ))}

                  {/* User A blocks */}
                  {aBlocks.map((block, idx) => {
                    const id = `a-${dayIdx}-${idx}`;
                    const isHovered = hoveredBlock === id;
                    return (
                      <div
                        key={id}
                        className={cn(
                          'absolute left-[2px] rounded transition-all cursor-pointer',
                          'cal-block-userA',
                          bBlocks.length > 0 ? 'right-[52%]' : 'right-[4px]',
                          isHovered && 'ring-2 ring-sky-500 z-20'
                        )}
                        style={{ top: block.top, height: block.height }}
                        onMouseEnter={() => setHoveredBlock(id)}
                        onMouseLeave={() => setHoveredBlock(null)}
                        role="button"
                        tabIndex={0}
                        aria-label={`Your block: ${block.title || 'Busy'} ${formatTime(block.startTime)} to ${formatTime(block.endTime)}`}
                      >
                        {block.height > 20 && (
                          <div className="px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 truncate leading-tight">
                            {block.title || 'Busy'}
                          </div>
                        )}
                        {block.height > 34 && (
                          <div className="px-1.5 text-[9px] text-sky-600 truncate">
                            {formatTime(block.startTime)}
                          </div>
                        )}
                        {isHovered && <BlockTooltip block={block} />}
                      </div>
                    );
                  })}

                  {/* User B blocks */}
                  {bBlocks.map((block, idx) => {
                    const id = `b-${dayIdx}-${idx}`;
                    const isHovered = hoveredBlock === id;
                    return (
                      <div
                        key={id}
                        className={cn(
                          'absolute rounded transition-all cursor-pointer',
                          'cal-block-userB',
                          aBlocks.length > 0 ? 'left-[52%]' : 'left-[2px]',
                          'right-[2px]',
                          isHovered && 'ring-2 ring-honey-500 z-20'
                        )}
                        style={{ top: block.top, height: block.height }}
                        onMouseEnter={() => setHoveredBlock(id)}
                        onMouseLeave={() => setHoveredBlock(null)}
                        role="button"
                        tabIndex={0}
                        aria-label={`Partner's block: ${block.title || 'Busy'} ${formatTime(block.startTime)} to ${formatTime(block.endTime)}`}
                      >
                        {block.height > 20 && (
                          <div className="px-1.5 py-0.5 text-[10px] font-semibold text-bear-700 truncate leading-tight">
                            {block.title || 'Busy'}
                          </div>
                        )}
                        {block.height > 34 && (
                          <div className="px-1.5 text-[9px] text-bear-500 truncate">
                            {formatTime(block.startTime)}
                          </div>
                        )}
                        {isHovered && <BlockTooltip block={block} />}
                      </div>
                    );
                  })}

                  {/* Overlap zones */}
                  {dayOverlaps.map((overlap, idx) => (
                    <div
                      key={`overlap-${dayIdx}-${idx}`}
                      className={cn(
                        'absolute left-0 right-0 pointer-events-none z-10',
                        overlap.type === 'both-busy'
                          ? 'cal-block-both-busy opacity-40'
                          : 'cal-block-shared-free opacity-40'
                      )}
                      style={{ top: overlap.top, height: overlap.height }}
                      aria-label={overlap.label}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
