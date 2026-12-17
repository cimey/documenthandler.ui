import { AsyncPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, filter, finalize, forkJoin, map, Observable, of, startWith, Subject, switchMap, tap } from 'rxjs';
import { AssetDocumentPurpose, AssetService, AssetType, type Asset, type AssetDocument, type AssetEvent } from '../../services/asset.service';
import { DocumentService } from '../../services/document.service';
import { PhotoViewerComponent } from '../photo-viewer/photo-viewer';
import { CreateEventComponent } from '../create-event/create-event';
import { DOCUMENT_CATEGORIES, DocumentCategory } from '../../models/models';

type Attachment = AssetDocument & { url: string | null };
type DetailState =
  | { status: 'loading' | 'error' | 'missing' }
  | { status: 'ready'; asset: Asset; photos: Attachment[]; documents: Attachment[];
      attachmentStatus: 'loading' | 'ready' | 'error' };

@Component({
  selector: 'app-asset-detail',
  imports: [AsyncPipe, DatePipe, FormsModule, RouterLink, PhotoViewerComponent, CreateEventComponent],
  templateUrl: './asset-detail.html',
  styleUrl: './asset-detail.scss',
})
export class AssetDetailComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly assets = inject(AssetService);
  private readonly documents = inject(DocumentService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly refresh$ = new Subject<string>();

  readonly types = AssetType;
  readonly purposes = AssetDocumentPurpose;
  readonly documentCategories = DOCUMENT_CATEGORIES;
  uploadCategory: DocumentCategory = 'Other';
  activePurpose: AssetDocumentPurpose | 'events' = AssetDocumentPurpose.Photo;
  timeline$?: Observable<{ events: AssetEvent[]; message: string }>;
  uploading = false;
  uploadError = '';
  deleting = false;
  deleteError = '';
  editDraft: Asset | null = null;
  savingEdit = false;
  editError = '';

  readonly detail$ = this.route.paramMap.pipe(
    map(params => params.get('id')!),
    distinctUntilChanged(),
    tap(() => {
      this.uploadError = '';
      this.uploadCategory = 'Other';
      this.deleteError = '';
      this.editDraft = null;
      this.editError = '';
      this.activePurpose = AssetDocumentPurpose.Photo;
      this.timeline$ = undefined;
    }),
    switchMap(id => this.refresh$.pipe(
      filter(refreshId => refreshId === id),
      startWith(id),
      switchMap(() => this.assets.getById(id).pipe(
        switchMap(asset => this.loadAttachments(asset)),
        catchError((error: HttpErrorResponse) => of<DetailState>({
          status: error.status === 404 ? 'missing' : 'error'
        }))
      )),
      startWith<DetailState>({ status: 'loading' })
    ))
  );

  private loadAttachments(asset: Asset) {
    return this.assets.getDocuments(asset.id).pipe(
      switchMap(attachments => attachments.length ? forkJoin(attachments.map(attachment =>
        this.documents.getDownloadUrl(attachment.documentId).pipe(
          map(({ url }): Attachment => ({ ...attachment, url })),
          catchError(() => of({ ...attachment, url: null }))
        )
      )) : of([])),
      map((attachments): DetailState => ({
        status: 'ready', asset, attachmentStatus: 'ready',
        photos: attachments.filter(attachment => attachment.purpose === AssetDocumentPurpose.Photo),
        documents: attachments.filter(attachment => attachment.purpose === AssetDocumentPurpose.SupportingDocument)
      })),
      startWith<DetailState>({ status: 'ready', asset, photos: [], documents: [], attachmentStatus: 'loading' }),
      catchError(() => of<DetailState>({
        status: 'ready', asset, photos: [], documents: [], attachmentStatus: 'error'
      }))
    );
  }

  retry(): void {
    this.refresh$.next(this.route.snapshot.paramMap.get('id')!);
  }

  showEvents(assetId: string): void {
    this.activePurpose = 'events';
    this.timeline$ = this.assets.getEvents(assetId).pipe(
      map(events => ({ events, message: '' })),
      startWith({ events: [], message: 'Loading events…' }),
      catchError(() => of({ events: [], message: 'Could not load linked events.' }))
    );
  }

  editAsset(asset: Asset): void {
    this.editError = '';
    this.editDraft = {
      ...asset,
      propertyDetails: asset.propertyDetails && { ...asset.propertyDetails },
      vehicleDetails: asset.vehicleDetails && { ...asset.vehicleDetails },
    };
  }

  saveAsset(): void {
    const draft = this.editDraft;
    if (!draft?.name.trim() || this.savingEdit) return;

    this.savingEdit = true;
    this.editError = '';
    this.assets.update({ ...draft, name: draft.name.trim() }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.savingEdit = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: asset => {
        if (this.editDraft === draft) this.editDraft = null;
        this.refresh$.next(asset.id);
      },
      error: (error: HttpErrorResponse) => {
        if (this.editDraft !== draft) return;
        const detail: unknown = error.error?.detail;
        this.editError = typeof detail === 'string' && detail ? detail : 'Could not save the asset. Try again.';
      },
    });
  }

  deleteAsset(asset: Asset): void {
    if (this.deleting || this.uploading || !window.confirm(
      `Delete "${asset.name}"? Its events and files will be kept and unlinked from the asset.`
    )) return;

    this.deleting = true;
    this.deleteError = '';
    this.assets.delete(asset.id).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.deleting = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: () => { void this.router.navigate(['/assets'], { replaceUrl: true }); },
      error: () => { this.deleteError = 'Could not delete the asset. Try again.'; },
    });
  }

  upload(event: Event, assetId: string, purpose: AssetDocumentPurpose): void {
    const picker = event.target as HTMLInputElement;
    const file = picker.files?.[0];
    if (!file || this.uploading || this.deleting) return;

    this.uploading = true;
    this.uploadError = '';
    const category = purpose === AssetDocumentPurpose.SupportingDocument ? this.uploadCategory : 'Other';
    this.documents.upload(file, undefined, undefined, purpose, category).pipe(
      switchMap(document => this.assets.attachDocument(assetId, document.id, purpose)),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        picker.value = '';
        this.uploading = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: () => this.refresh$.next(assetId),
      error: (error: HttpErrorResponse) => {
        if (this.route.snapshot.paramMap.get('id') !== assetId) return;
        const detail: unknown = error.error?.detail;
        this.uploadError = typeof detail === 'string' && detail ? detail : 'Could not upload this file. Try again.';
      }
    });
  }
}
