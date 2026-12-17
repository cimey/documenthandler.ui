import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { AppEvent, DocFile, EventAttachment } from '../models/models';
import { CreateEventRequest, CreateSubSectionRequest, UpdateEventRequest, UpdateSubSectionRequest } from '../models/events.model';

@Injectable({ providedIn: 'root' })
export class EventService {
  private readonly apiUrl = 'http://localhost:5181/api/events';
  private http = inject(HttpClient);

  getEvents(): Observable<AppEvent[]> {
    return this.http.get<AppEvent[]>(this.apiUrl);
  }

  getEventById(id: string): Observable<AppEvent> {
    return this.http.get<AppEvent>(`${this.apiUrl}/${id}`);
  }

  createEvent(data: CreateEventRequest): Observable<AppEvent> {
    return this.http.post<AppEvent>(this.apiUrl, data);
  }

  createEventSubsection(data: CreateSubSectionRequest): Observable<AppEvent> {
    return this.http.post<AppEvent>(`${this.apiUrl}/${data.eventId}/subsections`, data);
  }

  updateEventSubsection(
    eventId: string,
    subSectionId: string,
    data: UpdateSubSectionRequest
  ): Observable<AppEvent> {
    return this.http.put<AppEvent>(
      `${this.apiUrl}/${eventId}/subsections/${subSectionId}`,
      data
    );
  }

  getEventPhotos(eventId: string): Observable<EventAttachment[]> {
    return this.getEventAttachments(eventId, 1);
  }

  getEventDocuments(eventId: string): Observable<EventAttachment[]> {
    return this.getEventAttachments(eventId, 0);
  }

  private getEventAttachments(eventId: string, purpose: number): Observable<EventAttachment[]> {
    return this.http
      .get<EventAttachment[]>(`${this.apiUrl}/${eventId}/documents`)
      .pipe(map(attachments =>
        attachments.filter(attachment => attachment.eventAttachmentPurpose === purpose)
      ));
  }

  deleteEvent(eventId: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${eventId}`);
  }

  deleteEventSubsection(eventId: string, subSectionId: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${eventId}/subsections/${subSectionId}`);
  }

  getTotalDocCount(events: AppEvent[]): number {
    return events.reduce(
      (sum, e) => sum + e.subSections.reduce((s, ss) => s + ss.documents.length, 0),
      0
    );
  }

  getExpiringDocuments(events: AppEvent[], days: number): DocFile[] {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() + days);
    const expiring: DocFile[] = [];
    for (const e of events) {
      for (const ss of e.subSections) {
        for (const doc of ss.documents) {
          if (doc.expiryDate && new Date(doc.expiryDate) <= cutoff) {
            expiring.push(doc);
          }
        }
      }
    }
    return expiring;
  }

  updateEvent(eventId: string, data: UpdateEventRequest): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/${eventId}`, data);
  }
}
