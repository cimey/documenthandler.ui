import { AsyncPipe } from '@angular/common';
import { Component, EventEmitter, inject, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, map, of } from 'rxjs';
import { AssetService, AssetType } from '../../services/asset.service';

const assetTypes = [
  { type: AssetType.Property, label: 'Properties' },
  { type: AssetType.Vehicle, label: 'Vehicles' },
  { type: AssetType.Other, label: 'Other' },
];

@Component({
  selector: 'app-event-asset-picker',
  imports: [AsyncPipe, FormsModule],
  template: `
    <label>
      <span>Asset</span>
      @let options = options$ | async;
      <select [ngModel]="assetId" [ngModelOptions]="{ standalone: true }"
        (ngModelChange)="assetIdChange.emit($event)" [disabled]="!options">
        <option [ngValue]="null">No asset</option>
        @if (assetId && !options?.ids?.has(assetId)) {
          <option [ngValue]="assetId">Current asset</option>
        }
        @for (group of options?.groups; track group.type) {
          <optgroup [label]="group.label">
            @for (asset of group.assets; track asset.id) {
              <option [ngValue]="asset.id">{{ asset.name }}</option>
            }
          </optgroup>
        }
      </select>
      @if (assetsUnavailable) { <small role="status">Could not load assets.</small> }
    </label>
  `,
  styles: `
    :host, label { display: grid; gap: 0.35rem; }
    select {
      width: 100%;
      padding: 0.6rem;
      border: 1px solid var(--border-light);
      border-radius: 8px;
      background: var(--bg-card);
      color: var(--text-primary);
      font: inherit;
    }
  `,
})
export class EventAssetPickerComponent {
  @Input() assetId: string | null = null;
  @Output() readonly assetIdChange = new EventEmitter<string | null>();

  assetsUnavailable = false;
  readonly options$ = inject(AssetService).getAll().pipe(
    map(assets => ({
      ids: new Set(assets.map(asset => asset.id)),
      groups: assetTypes.map(group => ({
        ...group,
        assets: assets.filter(asset => asset.type === group.type),
      })).filter(group => group.assets.length > 0),
    })),
    catchError(() => {
      this.assetsUnavailable = true;
      return of(null);
    })
  );
}
