import { ChangeDetectorRef, Component, OnInit, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AppEvent, SubSection, DocFile, FileType, DocumentCategory, DOCUMENT_CATEGORIES, EventAttachment } from '../../models/models';
import { EventService } from '../../services/event.service';
import { DocumentService } from '../../services/document.service';
import { EventApiResponse, EventStatusLabels, EventTypeLabels, eventStatusOptions, isEventOverdue, SectionDraft } from '../../models/events.model';
import { catchError, distinctUntilChanged, map, Observable, of, ReplaySubject, startWith, switchMap } from 'rxjs';
import { QuillEditorComponent } from 'ngx-quill';
import { EventPhotos } from '../event-photos/event-photos';
import { EventAssetPickerComponent } from '../event-asset-picker/event-asset-picker';
import { AssetService, AssetType } from '../../services/asset.service';

@Component({
  selector: 'app-event-detail',
  imports: [CommonModule, FormsModule, QuillEditorComponent, EventPhotos, RouterLink, EventAssetPickerComponent],
  templateUrl: './event-detail.html',
  styleUrl: './event-detail.scss'
})
export class EventDetailComponent implements OnInit {
  @ViewChild('fileInput') fileInput: ElementRef | undefined;

  event: AppEvent | undefined;
  isLoading = true;
  deletingEvent = false;
  deleteEventError = '';
  expandedSections = new Set<string>();
  uploadingSection: string | null = null;
  uploadError = '';
  readonly documentCategories = DOCUMENT_CATEGORIES;
  uploadCategory: DocumentCategory = 'Other';
  sectionActionError = '';
  removingDocumentId: string | null = null;
  removeDocumentError = '';
  removeDocumentErrorId: string | null = null;
  showCreateSectionForm = false;
  newSection: SectionDraft = this.createEmptySectionDraft();
  editingSectionId: string | null = null;
  editSection = { title: '', description: '' };
  sectionActionInProgress: string | null = null;

  eventTypeLabels = EventTypeLabels;
  readonly isOverdue = isEventOverdue;
  statusLabels = EventStatusLabels;
  readonly statuses = eventStatusOptions;

  descriptionModules = {
    toolbar: [
      ['bold', 'italic', 'underline'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      ['link', 'clean']
    ]
  };
  
  activeTab: 'details' | 'documents' | 'photos' = 'details';
  eventDocuments$?: Observable<{ documents: EventAttachment[]; message: string }>;
  documentSearch = '';
  documentSectionFilter = '';
  private readonly linkedAssetId$ = new ReplaySubject<string | null>(1);
  readonly assetTypes = AssetType;
  readonly linkedAsset$ = this.linkedAssetId$.pipe(
    distinctUntilChanged(),
    switchMap(id => id ? this.assetService.getById(id).pipe(startWith(null), catchError(() => of(null))) : of(null))
  );

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private dataService: EventService,
    private documentService: DocumentService,
    private changeDetectorRef: ChangeDetectorRef,
    private assetService: AssetService
  ) { }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.isLoading = false;
      return;
    }
    this.newSection.eventId = id;

    this.dataService.getEventById(id).subscribe({
      next: (event) => {
        this.event = this.normalizeEvent(event as unknown as EventApiResponse);
        if (this.event) {
          this.event.subSections.forEach((section) => this.expandedSections.add(section.id));
        }
        this.isLoading = false;
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.event = undefined;
        this.isLoading = false;
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  showDocuments(eventId: string): void {
    if (this.activeTab === 'documents') return;

    this.eventDocuments$ = this.dataService.getEventDocuments(eventId).pipe(
      map(documents => ({ documents, message: '' })),
      startWith({ documents: [], message: 'Loading documents…' }),
      catchError(() => of({ documents: [], message: 'Could not load documents.' }))
    );
    this.activeTab = 'documents';
  }

  filterEventDocuments(documents: EventAttachment[]): EventAttachment[] {
    const search = this.documentSearch.trim().toLowerCase();
    return documents.filter(({ document, subSectionId }) =>
      (!this.documentSectionFilter || (subSectionId ?? 'unassigned') === this.documentSectionFilter) &&
      (!search || document?.name.toLowerCase().includes(search))
    );
  }

  goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  deleteEvent(): void {
    const event = this.event;
    if (!event || this.deletingEvent || !window.confirm(
      `Delete "${event.title}" and its subsections? Uploaded files will remain in your document library.`
    )) return;

    this.deletingEvent = true;
    this.deleteEventError = '';
    this.dataService.deleteEvent(event.id).subscribe({
      next: () => {
        void this.router.navigate(['/dashboard'], { replaceUrl: true });
      },
      error: () => {
        this.deletingEvent = false;
        this.deleteEventError = 'Could not delete the event. Try again.';
        this.changeDetectorRef.markForCheck();
      },
    });
  }

  removeDocument(document: DocFile): void {
    const event = this.event;
    if (!event || this.removingDocumentId !== null) {
      return;
    }

    if (!window.confirm(`Remove "${document.name}" from this event? The file will remain in your document library.`)) {
      return;
    }

    this.removingDocumentId = document.id;
    this.removeDocumentError = '';
    this.removeDocumentErrorId = null;

    this.documentService.detachFromEvent(document.id, event.id).subscribe({
      next: () => {
        for (const section of event.subSections) {
          section.documents = section.documents.filter(item => item.id !== document.id);
        }
        this.removingDocumentId = null;
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.removeDocumentError = 'Could not remove the document. Please try again.';
        this.removeDocumentErrorId = document.id;
        this.removingDocumentId = null;
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  toggleSection(id: string): void {
    this.expandedSections.has(id) ? this.expandedSections.delete(id) : this.expandedSections.add(id);
  }

  isSectionExpanded(id: string): boolean {
    return this.expandedSections.has(id);
  }

  getTotalDocs(): number {
    return this.event?.subSections.reduce((sum, ss) => sum + ss.documents.length, 0) ?? 0;
  }

  isExpiringSoon(doc: DocFile): boolean {
    if (!doc.expiryDate) return false;
    const diff = new Date(doc.expiryDate).getTime() - Date.now();
    return diff > 0 && diff < 90 * 24 * 60 * 60 * 1000;
  }

  isExpired(doc: DocFile): boolean {
    if (!doc.expiryDate) return false;
    return new Date(doc.expiryDate) < new Date();
  }

  getFileIcon(fileType: string): string {
    const icons: Record<string, string> = {
      pdf: '📕', jpg: '🖼️', png: '🖼️', docx: '📘', xlsx: '📗'
    };
    return icons[fileType] ?? '📄';
  }

  getFileType(fileType: string): string {
    return fileType.toUpperCase();
  }

  getCategoryColor(cat: string): string {
    const map: Record<string, string> = {
      Contract: 'blue', Government: 'purple', Insurance: 'green',
      Finance: 'amber', Warranty: 'teal', Service: 'rose', Other: 'gray'
    };
    return map[cat] ?? 'gray';
  }

  getProgress(): number {
    if (!this.event) return 0;
    const required = this.event.subSections.filter(ss => ss.isRequired).length;
    if (required === 0) return 100;
    const filled = this.event.subSections.filter(ss => ss.isRequired && ss.documents.length > 0).length;
    return Math.round((filled / required) * 100);
  }

  getStatusClass(): string {
    return this.event?.status.toLowerCase() ?? 'pending';
  }

  openCreateSectionForm(): void {
    this.showCreateSectionForm = true;
  }

  cancelCreateSection(): void {
    this.showCreateSectionForm = false;
    this.newSection = this.createEmptySectionDraft();
  }

  createSection(): void {
    if (!this.event) {
      return;
    }
    this.newSection.eventId = this.event.id;
    this.dataService.createEventSubsection(this.newSection).subscribe({
      next: (updatedEvent) => {
        this.event = this.normalizeEvent(updatedEvent as unknown as EventApiResponse);
        if (this.event) {
          this.event.subSections.forEach((section) => this.expandedSections.add(section.id));
        }
        this.showCreateSectionForm = false;
        this.newSection = this.createEmptySectionDraft();
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        // Handle error (e.g., show a notification)
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  startEditingSection(section: SubSection, event: MouseEvent): void {
    event.stopPropagation();
    this.sectionActionError = '';
    this.editingSectionId = section.id;
    this.editSection = {
      title: section.title,
      description: section.description
    };
  }

  cancelEditingSection(): void {
    this.editingSectionId = null;
    this.editSection = { title: '', description: '' };
  }

  saveSection(sectionId: string): void {
    if (!this.event || !this.editSection.title.trim() || this.sectionActionInProgress) {
      return;
    }

    this.sectionActionError = '';
    this.sectionActionInProgress = sectionId;
    this.dataService.updateEventSubsection(this.event.id, sectionId, {
      title: this.editSection.title.trim(),
      description: this.editSection.description.trim()
    }).subscribe({
      next: (updatedEvent) => {
        this.event = this.normalizeEvent(updatedEvent as unknown as EventApiResponse);
        this.cancelEditingSection();
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.sectionActionError = 'Could not update the section. Please try again.';
        this.sectionActionInProgress = null;
        this.changeDetectorRef.markForCheck();
      },
      complete: () => {
        this.sectionActionInProgress = null;
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  deleteSection(section: SubSection, event: MouseEvent): void {
    event.stopPropagation();
    if (!this.event || this.sectionActionInProgress) {
      return;
    }

    const confirmed = window.confirm(`Delete "${section.title}" and remove it from this event?`);
    if (!confirmed) {
      return;
    }

    const eventId = this.event.id;
    this.sectionActionError = '';
    this.sectionActionInProgress = section.id;
    this.dataService.deleteEventSubsection(eventId, section.id).subscribe({
      next: () => {
        if (this.event) {
          this.event.subSections = this.event.subSections.filter(item => item.id !== section.id);
        }
        this.expandedSections.delete(section.id);
        if (this.editingSectionId === section.id) {
          this.cancelEditingSection();
        }
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.sectionActionError = 'Could not delete the section. Please try again.';
        this.sectionActionInProgress = null;
        this.changeDetectorRef.markForCheck();
      },
      complete: () => {
        this.sectionActionInProgress = null;
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  triggerFileUpload(sectionId: string): void {
    this.uploadingSection = sectionId;
    this.fileInput?.nativeElement?.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = input.files;

    if (files && files.length > 0 && this.uploadingSection) {
      const file = files[0];
      const section = this.event?.subSections.find(ss => ss.id === this.uploadingSection);

      if (!section || !this.event) return;

      this.uploadError = '';
      this.documentService.upload(file, this.event.id, section.id, undefined, this.uploadCategory).subscribe({
        next: (document) => {
          section.documents.push(this.documentService.toDocFile(document));
          this.changeDetectorRef.markForCheck();
        },
        error: () => {
          this.uploadError = `Could not upload ${file.name}. Please try again.`;
          this.uploadingSection = null;
          input.value = '';
          this.changeDetectorRef.markForCheck();
        },
        complete: () => {
          this.uploadingSection = null;
          input.value = '';
          this.changeDetectorRef.markForCheck();
        }
      });
    }
  }

  viewDocument(id: string) {
    this.router.navigate(['/view-document', id, this.event?.id])
  }

  isEditing = false;
  isSavingEvent = false;
  eventSaveError = '';
  editedEvent: AppEvent | null = null;

  editEvent() {
    if (!this.event) return;
    this.eventSaveError = '';
    this.isEditing = true;
    this.editedEvent = this.event ? {
      ...this.event,
      assetId: this.event.assetId ?? null,
      eventDate: this.event.eventDate.substring(0, 10)
    } : null;
  }

  closeEditEventModal() {
    if (this.isSavingEvent) return;
    this.isEditing = false;
    this.editedEvent = null;
  }

  saveEventChanges() {
    if (!this.editedEvent || !this.event || this.isSavingEvent || !this.editedEvent.title.trim() || !this.editedEvent.eventDate) {
      return;
    }
    const draft = this.editedEvent;
    const original = this.event;
    this.isSavingEvent = true;
    this.eventSaveError = '';

    // Keep the latest status if the user left it as it was when editing began.
    this.dataService.getEventById(original.id).pipe(
      switchMap(current => {
        const status = draft.status === original.status ? this.toStatusLabel(current.status) : draft.status;
        return this.dataService.updateEvent(original.id, {
          title: draft.title.trim(),
          description: draft.description || null,
          type: this.toEventEnumValue(current.type, EventTypeLabels),
          status: this.toEventEnumValue(status, EventStatusLabels),
          ...(draft.assetId !== original.assetId ? { assetId: draft.assetId ?? null } : {}),
          ...((draft.dueDate || null) !== (original.dueDate || null) ? { dueDate: draft.dueDate || null } : {}),
          eventDate: draft.eventDate === original.eventDate.substring(0, 10)
            ? original.eventDate
            : `${draft.eventDate}T00:00:00Z`
        }).pipe(map(() => status));
      })
    ).subscribe({
      next: status => {
        this.event = {
          ...original,
          status,
          assetId: draft.assetId,
          dueDate: draft.dueDate || null,
          title: draft.title.trim(),
          description: draft.description || '',
          eventDate: draft.eventDate === original.eventDate.substring(0, 10)
            ? original.eventDate
            : `${draft.eventDate}T00:00:00Z`
        };
        this.linkedAssetId$.next(this.event.assetId ?? null);
        this.isSavingEvent = false;
        this.closeEditEventModal();
        this.changeDetectorRef.markForCheck();
      },
      error: (error: HttpErrorResponse) => {
        this.isSavingEvent = false;
        const detail: unknown = error.error?.detail;
        const errors = error.error?.errors as Record<string, string[]> | undefined;
        this.eventSaveError = typeof detail === 'string' && detail
          ? detail
          : Object.values(errors ?? {}).flat()[0] || 'Could not save the event. Please try again.';
        this.changeDetectorRef.markForCheck();
      }
    }
    )
  }

  private toEventEnumValue(value: number | string, labels: Record<number, string>): number | string {
    const key = Object.keys(labels).find(key => labels[Number(key)] === value);
    return key === undefined ? value : Number(key);
  }

  private getFileTypeFromName(fileName: string): FileType {
    const ext = fileName.split('.').pop()?.toLowerCase() || 'pdf';
    const allowedTypes: FileType[] = ['pdf', 'jpg', 'png', 'doc', 'docx', 'xls', 'xlsx', 'txt'];
    return allowedTypes.includes(ext as FileType) ? (ext as FileType) : 'pdf';
  }

  private formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 10) / 10 + ' ' + sizes[i];
  }

  private normalizeEvent(event: EventApiResponse | undefined): AppEvent | undefined {
    if (!event?.id) {
      return undefined;
    }

    const type = this.toEventTypeLabel(event.type ?? event.eventType);
    this.linkedAssetId$.next(event.assetId ?? null);

    return {
      id: event.id,
      assetId: event.assetId ?? null,
      dueDate: event.dueDate ?? null,
      title: event.title?.trim() || 'Untitled event',
      type,
      status: this.toStatusLabel(event.status),
      description: event.description?.trim() || '',
      eventDate: event.eventDate || event.date || new Date().toISOString(),
      emoji: event.emoji || this.getEmojiForType(type),
      colorClass: event.colorClass || this.getColorForType(type),
      tags: Array.isArray(event.tags) ? event.tags : [],
      subSections: Array.isArray(event.subSections)
        ? event.subSections.map((section, index) => this.normalizeSection(section, index))
        : []
    };
  }

  private normalizeSection(section: unknown, index: number): SubSection {
    const value = (section ?? {}) as Record<string, unknown>;
    const name = this.readString(value, ['name', 'title']) || `Section ${index + 1}`;
    const rawDocuments = Array.isArray(value['documents'])
      ? (value['documents'] as unknown[])
      : Array.isArray(value['files'])
        ? (value['files'] as unknown[])
        : [];

    return {
      id: this.readString(value, ['id']) || `section-${index + 1}`,
      title: name,
      icon: this.readString(value, ['icon']) || name.charAt(0).toUpperCase(),
      description: this.readString(value, ['description']) || '',
      isRequired: this.readBoolean(value, ['isRequired', 'required']),
      documents: rawDocuments.map((document, docIndex) => this.normalizeDocument(document, docIndex))
    };
  }

  private normalizeDocument(document: unknown, index: number): DocFile {
    const value = (document ?? {}) as Record<string, unknown>;
    const name = this.readString(value, ['name', 'fileName']) || `Document ${index + 1}`;
    const fileType = this.normalizeFileType(this.readString(value, ['fileType', 'extension']) || name);

    return {
      id: this.readString(value, ['id']) || `doc-${index + 1}`,
      name,
      category: this.normalizeCategory(this.readString(value, ['category'])),
      fileType,
      uploadDate: this.readString(value, ['uploadDate', 'createdAtUtc']) || new Date().toISOString(),
      expiryDate: this.readString(value, ['expiryDate']),
      size: this.readString(value, ['size']) || 'Unknown size',
      tags: Array.isArray(value['tags']) ? (value['tags'] as string[]) : [],
      referenceNumber: this.readString(value, ['referenceNumber']),
      notes: this.readString(value, ['notes']),
      fileUrl: this.readString(value, ['fileUrl'])
    };
  }

  private toEventTypeLabel(type: number | string | undefined): string {
    if (typeof type === 'number') {
      return this.eventTypeLabels[type] ?? 'Other';
    }

    if (typeof type === 'string' && type.trim()) {
      return type;
    }

    return 'Other';
  }

  private toStatusLabel(status: number | string | undefined): AppEvent['status'] {
    if (typeof status === 'number') {
      return (this.statusLabels[status] ?? 'Pending') as AppEvent['status'];
    }

    if (typeof status === 'string' && status.trim()) {
      const normalized = status.trim().toLowerCase();
      if (normalized === 'active' || normalized === 'completed' || normalized === 'pending' || normalized === 'archived') {
        return this.capitalize(normalized) as AppEvent['status'];
      }
    }

    return 'Pending';
  }

  private normalizeCategory(category: string | undefined): DocumentCategory {
    return DOCUMENT_CATEGORIES.find(value => value === category) ?? 'Other';
  }

  private normalizeFileType(value: string): FileType {
    const normalized = value.includes('.') ? value.split('.').pop() || value : value;
    const candidate = normalized.toLowerCase() as FileType;
    const allowed: FileType[] = ['pdf', 'jpg', 'png', 'doc', 'docx', 'xls', 'xlsx', 'txt'];
    return allowed.includes(candidate) ? candidate : 'pdf';
  }

  private readString(value: Record<string, unknown>, keys: string[]): string | undefined {
    for (const key of keys) {
      const candidate = value[key];
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate;
      }
    }

    return undefined;
  }

  private readBoolean(value: Record<string, unknown>, keys: string[]): boolean {
    for (const key of keys) {
      if (typeof value[key] === 'boolean') {
        return value[key] as boolean;
      }
    }

    return false;
  }

  private getEmojiForType(type: string): string {
    const emojiMap: Record<string, string> = {
      'Vehicle Purchase': '🚗',
      'Property Purchase': '🏠',
      Medical: '🏥',
      Travel: '✈️',
      Job: '💼',
      Renovation: '🏗️',
      Other: '📁'
    };

    return emojiMap[type] ?? '📁';
  }

  private getColorForType(type: string): string {
    const colorMap: Record<string, string> = {
      'Vehicle Purchase': 'blue',
      'Property Purchase': 'green',
      Medical: 'rose',
      Travel: 'teal',
      Job: 'purple',
      Renovation: 'amber',
      Other: 'gray'
    };

    return colorMap[type] ?? 'gray';
  }

  private capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  private createEmptySectionDraft(): SectionDraft {
    return {
      title: '',
      description: '',
      isRequired: true,
      eventId: ''
    };
  }
}
