import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AssetService, AssetType, type Asset, type CreateAssetRequest } from '../../services/asset.service';

@Component({
  selector: 'app-assets',
  imports: [FormsModule, RouterLink],
  templateUrl: './assets.html',
  styleUrl: './assets.scss',
})
export class AssetsComponent implements OnInit {
  private readonly assetService = inject(AssetService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly types = AssetType;
  assets: Asset[] = [];
  loading = true;
  loadError = false;
  showForm = false;
  saving = false;
  saveError = '';
  draft = this.emptyDraft();

  ngOnInit(): void {
    this.loadAssets();
  }

  loadAssets(): void {
    this.loading = true;
    this.loadError = false;
    this.assetService.getAll().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.loading = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: assets => { this.assets = assets; },
      error: () => { this.loadError = true; },
    });
  }

  createAsset(): void {
    const name = this.draft.name.trim();
    if (!name || this.saving) return;

    const request: CreateAssetRequest = { name, type: this.draft.type, notes: this.draft.notes.trim() || null };
    if (request.type === AssetType.Property) {
      request.propertyDetails = {
        address: this.draft.address.trim() || null,
        propertyKind: this.draft.propertyKind.trim() || null,
      };
    }
    if (request.type === AssetType.Vehicle) {
      request.vehicleDetails = {
        make: this.draft.make.trim() || null,
        model: this.draft.model.trim() || null,
        modelYear: this.draft.modelYear,
        registrationPlate: this.draft.registrationPlate.trim() || null,
      };
    }

    this.saving = true;
    this.saveError = '';
    this.assetService.create(request).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.saving = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: () => {
        this.closeForm();
        this.loadAssets();
      },
      error: (error: HttpErrorResponse) => {
        const detail: unknown = error.error?.detail;
        this.saveError = typeof detail === 'string' && detail ? detail : 'Could not create the asset. Try again.';
      },
    });
  }

  closeForm(): void {
    this.draft = this.emptyDraft();
    this.saveError = '';
    this.showForm = false;
  }

  private emptyDraft() {
    return {
      name: '', type: AssetType.Other, notes: '', address: '', propertyKind: '',
      make: '', model: '', modelYear: null as number | null, registrationPlate: '',
    };
  }
}
