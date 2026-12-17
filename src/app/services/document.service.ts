import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable, of, switchMap } from 'rxjs';
import { DOCUMENT_CATEGORIES, DocFile, DocumentCategory, DocumentResponse, PresignedUpload } from '../models/models';

@Injectable({ providedIn: 'root' })
export class DocumentService {
  private readonly apiUrl = 'http://localhost:5181/api';
  private readonly http = inject(HttpClient);

  detachFromEvent(documentId: string, eventId: string): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/document-events/${documentId}/${eventId}`
    );
  }

  upload(file: File, eventId?: string, subSectionId?: string, attachmentPurpose = 0,
    category: DocumentCategory = 'Other'): Observable<DocumentResponse> {
    const contentType = file.type || 'application/octet-stream';

    return this.http.post<PresignedUpload>(`${this.apiUrl}/documents/presigned-url`, {
      fileName: file.name,
      contentType,
      eventId,
      subSectionId,
      attachmentPurpose,
      sizeBytes: file.size
    }).pipe(
      switchMap((signed) =>
        this.http.put(signed.uploadUrl, file, {
          headers: { 'Content-Type': contentType },
          responseType: 'text'
        }).pipe(switchMap(() => this.notifyUpload(file, signed.fileUrl, category)))
      ),
      switchMap((document) => {
        if (!eventId) return of(document);

        return this.http.post(`${this.apiUrl}/document-events`, {
          documentId: document.id,
          eventId,
          subSectionId,
          attachmentPurpose
        }).pipe(map(() => document));
      })
    );
  }

  toDocFile(document: DocumentResponse): DocFile {
    return {
      id: document.id,
      name: document.name,
      category: DOCUMENT_CATEGORIES.find(category => category === document.category) ?? 'Other',
      fileType: this.fileType(document.fileType),
      uploadDate: document.uploadedAtUtc,
      expiryDate: document.expiresAtUtc,
      size: document.size,
      tags: document.tags,
      referenceNumber: document.referenceNumber,
      notes: document.notes,
      fileUrl: document.fileUrl
    };
  }

  getAll(): Observable<DocumentResponse[]> {
    return this.http.get<DocumentResponse[]>(`${this.apiUrl}/documents`);
  }

  getById(id: string): Observable<DocumentResponse> {
    return this.http.get<DocumentResponse>(`${this.apiUrl}/documents/${id}`);
  }

  updateCategory(id: string, category: DocumentCategory): Observable<void> {
    return this.http.patch<void>(`${this.apiUrl}/documents/${id}/category`, { category });
  }

  getDownloadUrl(id: string): Observable<{ url: string }> {
    return this.http.get<{ url: string }>(`${this.apiUrl}/documents/presigned-url`, {
      params: { documentId: id },
    });
  }

  private notifyUpload(file: File, fileUrl: string, category: DocumentCategory): Observable<DocumentResponse> {
    return this.http.post<DocumentResponse>(`${this.apiUrl}/documents`, {
      name: file.name,
      category,
      fileType: this.extension(file.name),
      size: this.formatFileSize(file.size),
      expiresAtUtc: null,
      referenceNumber: null,
      notes: null,
      fileUrl,
      tags: ['uploaded']
    });
  }

  private extension(fileName: string): string {
    return fileName.split('.').pop()?.toLowerCase() || 'bin';
  }

  private fileType(value: string): DocFile['fileType'] {
    const supported: DocFile['fileType'][] = ['pdf', 'jpg', 'png', 'doc', 'docx', 'xls', 'xlsx', 'txt'];
    return supported.includes(value as DocFile['fileType']) ? value as DocFile['fileType'] : 'txt';
  }

  private formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const unit = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${Math.round((bytes / Math.pow(1024, unit)) * 10) / 10} ${units[unit]}`;
  }
}
