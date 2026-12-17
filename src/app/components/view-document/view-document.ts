import { ChangeDetectorRef, Component, HostListener, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DOCUMENT_CATEGORIES, DocFile, DocumentCategory } from '../../models/models';
import { DocumentService } from '../../services/document.service';
import { EventService } from '../../services/event.service';
import { catchError, filter, finalize, map, of, switchMap } from 'rxjs';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

@Component({
  selector: 'app-view-document',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './view-document.html',
  styleUrl: './view-document.scss'
})
export class ViewDocumentComponent implements OnInit {
  document: (Omit<DocFile, 'fileType' | 'category'> & { fileType: string; category: string }) | undefined;
  eventTitle = '';
  eventId = '';
  subSectionName = '';
  documentNotFound = true;
  loading = true;
  previewError = '';
  previewExpanded = false;
  imageZoom = 1;
  readonly categories = DOCUMENT_CATEGORIES;
  selectedCategory: DocumentCategory | null = null;
  savingCategory = false;
  categoryMessage = '';
  categoryError = '';

  @HostListener('document:keydown.escape')
  closeExpandedPreview(): void {
    this.previewExpanded = false;
  }

  get isImage(): boolean {
    return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'bmp'].includes(
      this.document?.fileType.toLowerCase() ?? ''
    );
  }

  zoomImage(amount: number): void {
    this.imageZoom = Math.min(3, Math.max(0.5, this.imageZoom + amount));
  }
  previewUrl: string | undefined = '';
  pdfPreviewUrl?: SafeResourceUrl
  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private documentService: DocumentService,
    private eventService: EventService,
    private changeDetector: ChangeDetectorRef,
  private sanitizer: DomSanitizer
  ) { }

  ngOnInit(): void {
    const docId = this.route.snapshot.paramMap.get('id');
    const eventId = this.route.snapshot.paramMap.get('eventId');

    if (!docId) {
      this.loading = false;
      return;
    }

    this.eventId = eventId ?? '';
    const details$ = eventId
      ? this.eventService.getEventById(eventId).pipe(
        switchMap(event => {

          const section = event.subSections.find(section => section.documents.some(doc => doc.id === docId));
          const doc = section?.documents.find(doc => doc.id === docId);

          if (doc) {
            return of({ doc, sectionName: section?.title ?? '', eventTitle: event.title });
          }

          return this.eventService.getEventDocuments(eventId).pipe(
            map(attachments => {
              const attachment = attachments.find(item => item.documentId === docId);
              return attachment?.document ? {
                doc: {
                  ...this.documentService.toDocFile(attachment.document),
                  fileType: attachment.document.fileType,
                  category: attachment.document.category
                },
                sectionName: attachment.subSectionName ?? 'No subsection',
                eventTitle: event.title
              } : null;
            }),
            catchError(() => of(null))
          );
        })
      )
      : this.documentService.getById(docId).pipe(
        map(document => ({
          doc: { ...this.documentService.toDocFile(document), fileType: document.fileType, category: document.category },
          sectionName: '',
          eventTitle: ''
        }))
      );

    details$.pipe(
        catchError(() => of(null)),
        filter(details => details !== null),
        switchMap(({ doc, sectionName, eventTitle }) => {
          this.document = doc;
          this.selectedCategory = this.categories.find(category => category === doc.category) ?? null;
          this.subSectionName = sectionName;
          this.eventTitle = eventTitle;
          this.documentNotFound = false;
          this.loading = false;
          this.changeDetector.markForCheck();
          return this.documentService.getDownloadUrl(doc.id).pipe(catchError(() => {

            this.previewError = 'Could not load the file';

            return of(null);
          }))
        }),
        finalize(() => {
          this.loading = false;
          this.changeDetector.markForCheck();
        })
      ).subscribe(result => {
        this.previewUrl = result?.url;
        this.pdfPreviewUrl =
          result?.url && this.document?.fileType.toLowerCase() === 'pdf'
            ? this.sanitizer.bypassSecurityTrustResourceUrl(result.url)
            : undefined;
        this.changeDetector.markForCheck();
      });
  }

  goBack(): void {
    this.router.navigate(['/documents']);
  }

  saveCategory(): void {
    const document = this.document;
    const category = this.selectedCategory;
    if (!document || !category || category === document.category || this.savingCategory) return;

    this.savingCategory = true;
    this.categoryMessage = '';
    this.categoryError = '';
    this.documentService.updateCategory(document.id, category).pipe(
      finalize(() => {
        this.savingCategory = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: () => {
        document.category = category;
        this.categoryMessage = 'Category saved.';
      },
      error: () => { this.categoryError = 'Could not save the category. Try again.'; },
    });
  }

  goToEvent(): void {
    this.router.navigate(['/event', this.eventId]);
  }

  isExpiringSoon(): boolean {
    if (!this.document || !this.document.expiryDate) return false;
    const diff = new Date(this.document.expiryDate).getTime() - Date.now();
    return diff > 0 && diff < 90 * 24 * 60 * 60 * 1000;
  }

  isExpired(): boolean {
    if (!this.document || !this.document.expiryDate) return false;
    return new Date(this.document.expiryDate) < new Date();
  }

  getStatusLabel(): string {
    if (!this.document) return '';
    if (!this.document.expiryDate) return 'No expiry date';
    if (this.isExpired()) return 'Expired';
    if (this.isExpiringSoon()) return 'Expiring soon';
    return 'Valid';
  }

  getStatusClass(): string {
    if (!this.document) return '';
    if (this.isExpired()) return 'expired';
    if (this.isExpiringSoon()) return 'expiring';
    return 'valid';
  }
}
