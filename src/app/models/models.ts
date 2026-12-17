export type EventStatus = 'Active' | 'Completed' | 'Pending' | 'Archived';
export const DOCUMENT_CATEGORIES = ['Contract', 'Government', 'Insurance', 'Finance', 'Warranty', 'Service', 'Other'] as const;
export type DocumentCategory = typeof DOCUMENT_CATEGORIES[number];
export type FileType = 'pdf' | 'jpg' | 'png' | 'doc' | 'docx' | 'xls' | 'xlsx' | 'txt';

export interface DocFile {
  id: string;
  name: string;
  category: DocumentCategory;
  fileType: FileType;
  uploadDate: string;
  expiryDate?: string;
  size: string;
  tags: string[];
  referenceNumber?: string;
  notes?: string;
  fileUrl?: string;
}

export interface SubSection {
  id: string;
  title: string;
  icon: string;
  description: string;
  documents: DocFile[];
  isRequired: boolean;
}

export interface AppEvent {
  id: string;
  assetId?: string | null;
  dueDate?: string | null;
  title: string;
  type: string;
  status: EventStatus;
  eventDate: string;
  description: string;
  emoji: string;
  colorClass: string;
  subSections: SubSection[];
  tags: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}
export interface PresignedUpload {
  uploadId: string;
  uploadUrl: string;
  fileUrl: string;
  key: string;
}
export interface DocumentResponse {
  id: string;
  name: string;
  category: string;
  fileType: string;
  size: string;
  uploadedAtUtc: string;
  expiresAtUtc?: string;
  referenceNumber?: string;
  notes?: string;
  fileUrl: string;
  tags: string[];
}

export interface EventAttachment {
  documentId: string;
  subSectionId: string | null;
  subSectionName: string | null;
  eventAttachmentPurpose: number;
  document: DocumentResponse | null;
  previewUrl: string | null;
}
