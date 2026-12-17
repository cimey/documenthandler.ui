import { PhotoViewerComponent } from '../photo-viewer/photo-viewer';
import { AsyncPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, Input } from '@angular/core';
import {
  catchError, distinctUntilChanged, filter, finalize, forkJoin, map, of, ReplaySubject, startWith, Subject, switchMap,
  take,
  tap
} from 'rxjs';
import { type EventAttachment } from '../../models/models'
import { EventService } from '../../services/event.service';
import { DocumentService } from '../../services/document.service';

interface GalleryState {
  photos: EventAttachment[];
  message: string;
}

@Component({
  selector: 'app-event-photos',
  imports: [AsyncPipe, PhotoViewerComponent],
  templateUrl: './event-photos.html',
  styleUrl: './event-photos.scss',
})
export class EventPhotos {
  private readonly eventService = inject(EventService);
  private readonly documentService = inject(DocumentService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private currentEventId?: string;
  readonly photoRemovals = new Map<string, { pending: boolean; failed: boolean }>();

  private readonly eventId$ = new ReplaySubject<string>(1);
  private readonly galleryRefresh$ = new Subject<string>();

  @Input({ required: true })
  set eventId(value: string) {
    if (value !== this.currentEventId) {
      this.currentEventId = value;
      this.photoRemovals.clear();
    }
    this.eventId$.next(value);
  }

  readonly gallery$ = this.eventId$.pipe(
    distinctUntilChanged(),
    switchMap(eventId =>
      this.galleryRefresh$.pipe(
        filter(uploadedEventId => uploadedEventId === eventId),
        startWith(eventId),
        switchMap(() =>
          this.eventService.getEventPhotos(eventId).pipe(
            switchMap(photos => this.loadPhotoUrls(photos)),
            map((photos): GalleryState => ({ photos, message: '' })),
            startWith({ photos: [], message: 'Loading photos…' }),
            catchError(() => of({ photos: [], message: 'Could not load photos.' }))
          )
        )
      )
    )
  );

  openPhoto(photo: EventAttachment, photos: EventAttachment[], viewer: PhotoViewerComponent): void {
    viewer.open(photo.documentId, photos.map(item => ({
      documentId: item.documentId,
      name: item.document?.name ?? 'Event photo',
      url: item.previewUrl
    })));
  }

  uploadError = '';
  uploading = false;

  uploadPhoto(event: Event): void {
    const picker = event.target as HTMLInputElement;
    const file = picker.files?.[0];

    if (!file || this.uploading) return;

    this.uploadError = '';
    this.uploading = true;

    this.eventId$.pipe(
      take(1),
      switchMap((id) =>
        this.documentService.upload(file, id, undefined, 1).pipe(tap(() => this.galleryRefresh$.next(id)))),
      finalize(() => {
        this.uploading = false;
        picker.value = '';
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      error: () => {
        this.uploadError = 'Could not upload this photo. Try again.';
      }
    });
  }

  removePhoto(photo: EventAttachment): void {
    if (this.photoRemovals.get(photo.documentId)?.pending) return;
    if (!window.confirm('Remove this photo from the event?')) return;

    const removal = { pending: true, failed: false };
    this.photoRemovals.set(photo.documentId, removal);

    this.eventId$.pipe(
      take(1),
      switchMap(eventId => this.documentService.detachFromEvent(photo.documentId, eventId)
        .pipe(tap(() => this.galleryRefresh$.next(eventId)))),
      finalize(() => {
        removal.pending = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      error: () => { removal.failed = true; }
    });
  }

  private loadPhotoUrls(photos: EventAttachment[]) {
    if (photos.length === 0) return of([]);

    return forkJoin(
      photos.map(photo =>
        this.documentService.getDownloadUrl(photo.documentId).pipe(
          map(({ url }) => ({ ...photo, previewUrl: url } as EventAttachment)),
          catchError(() => of({ ...photo, previewUrl: null } as EventAttachment))
        )
      )
    );
  }
}
