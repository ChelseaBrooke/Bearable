export interface UserProfile {
  id: string;
  email: string;
  displayName: string | null;
  timezone: string;
}

export interface PairingInfo {
  id: string;
  pairCode: string;
  status: 'pending' | 'active' | 'cancelled';
  partner: {
    id: string;
    displayName: string | null;
    email: string;
    hasActiveUpload: boolean;
    lastUploadAt: string | null;
  } | null;
}

export interface ScheduleUploadInfo {
  id: string;
  uploadType: 'day' | 'week';
  sourceTimezone: string;
  isActive: boolean;
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed';
  processedAt: string | null;
  createdAt: string;
  imagePath: string;
}

export interface ScheduleBlockData {
  id: string;
  dayOfWeek: number;
  date: string | null;
  startTime: string;
  endTime: string;
  blockType: 'busy' | 'free' | 'tentative';
  title: string | null;
  confidence: number | null;
  userId: string;
}

export interface MergedCalendarData {
  displayTimezone: string;
  userA: {
    id: string;
    displayName: string | null;
    timezone: string;
    blocks: ScheduleBlockData[];
  };
  userB: {
    id: string;
    displayName: string | null;
    timezone: string;
    blocks: ScheduleBlockData[];
  } | null;
}

export type BlockOwner = 'userA' | 'userB' | 'both';

export interface CalendarSlot {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  userABusy: boolean;
  userBBusy: boolean;
  userATitle: string | null;
  userBTitle: string | null;
}

export const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export const DAY_ABBREVS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export const HOURS = Array.from({ length: 16 }, (_, i) => i + 7);
