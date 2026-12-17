import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

export enum AssetType {
  Other = 0,
  Property = 1,
  Vehicle = 2,
}

interface PropertyDetails {
  address: string | null;
  propertyKind: string | null;
}

interface VehicleDetails {
  make: string | null;
  model: string | null;
  modelYear: number | null;
  registrationPlate: string | null;
}

export interface CreateAssetRequest {
  name: string;
  type: AssetType;
  notes: string | null;
  propertyDetails?: PropertyDetails;
  vehicleDetails?: VehicleDetails;
}

export interface Asset extends Omit<CreateAssetRequest, 'propertyDetails' | 'vehicleDetails'> {
  id: string;
  propertyDetails: PropertyDetails | null;
  vehicleDetails: VehicleDetails | null;
}

export enum AssetDocumentPurpose {
  SupportingDocument = 0,
  Photo = 1,
}

export interface AssetDocument {
  documentId: string;
  purpose: AssetDocumentPurpose;
  name: string;
  fileType: string;
  size: string;
  attachedAtUtc: string;
}

export interface AssetEvent {
  id: string;
  title: string;
  type: string;
  status: string;
  eventDate: string;
}

@Injectable({ providedIn: 'root' })
export class AssetService {
  private readonly http = inject(HttpClient);
  private readonly url = 'http://localhost:5181/api/assets';

  getAll() {
    return this.http.get<Asset[]>(this.url);
  }

  create(request: CreateAssetRequest) {
    return this.http.post<Asset>(this.url, request);
  }

  getById(id: string) {
    return this.http.get<Asset>(`${this.url}/${id}`);
  }

  delete(id: string) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  update(asset: Asset) {
    const { name, notes, propertyDetails, vehicleDetails } = asset;
    return this.http.put<Asset>(`${this.url}/${asset.id}`, { name, notes, propertyDetails, vehicleDetails });
  }

  getDocuments(id: string) {
    return this.http.get<AssetDocument[]>(`${this.url}/${id}/documents`);
  }

  getEvents(id: string) {
    return this.http.get<AssetEvent[]>(`${this.url}/${id}/events`);
  }

  attachDocument(id: string, documentId: string, purpose: AssetDocumentPurpose) {
    return this.http.post<void>(`${this.url}/${id}/documents`, { documentId, purpose });
  }
}
