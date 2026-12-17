
import { formatDate } from '@angular/common';
import type { AppEvent } from './models';

export interface CreateEventRequest {
  title: string;
  type: number;
  status?: number;
  description: string;
  eventDate: string;
  assetId?: string | null;
  dueDate?: string | null;
}

export interface CreateSubSectionRequest {
  title: string;
  description: string;
  eventId: string;
}

export interface UpdateSubSectionRequest {
  title: string;
  description: string;
}

export const EventTypeLabels: Record<number, string> = {
  0: 'Vehicle Purchase',
  1: 'Property Purchase',
  2: 'Medical',
  3: 'Travel',
  4: 'Job',
  5: 'Renovation',
  6: 'Other'
};

export const EventStatusLabels: Record<number, string> = {
  0: 'Active',
  1: 'Completed',
  2: 'Pending',
  3: 'Archived'
};

export const eventStatusOptions = Object.entries(EventStatusLabels)
  .map(([value, label]) => ({ value: Number(value), label }));

export interface EventApiResponse {
  id: string;
  assetId?: string | null;
  dueDate?: string | null;
  title?: string;
  type?: number | string;
  eventType?: number | string;
  status?: number | string;
  description?: string;
  date?: string;
  eventDate?: string;
  emoji?: string;
  colorClass?: string;
  tags?: string[];
  subSections?: unknown[];
}

export interface SectionDraft {
  title: string;
  description: string;
  eventId: string;
  isRequired: boolean;
}

export interface UpdateEventRequest {
  title: string;
  type: number | string;
  status: number | string;
  description: string | null;
  eventDate: string;
  assetId?: string | null;
  dueDate?: string | null;
}
export function isEventOverdue(event: Pick<AppEvent, 'status' | 'dueDate'>, today = new Date()): boolean {
  return !!event.dueDate && (event.status === 'Pending' || event.status === 'Active') &&
    event.dueDate < formatDate(today, 'yyyy-MM-dd', 'en-US');
}
