import { ChangeDetectorRef, Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { EventService } from '../../services/event.service';
import { eventStatusOptions } from '../../models/events.model';
import { EventAssetPickerComponent } from '../event-asset-picker/event-asset-picker';

@Component({
  selector: 'app-create-event',
  standalone: true,
  imports: [CommonModule, FormsModule, EventAssetPickerComponent],
  templateUrl: './create-event.html',
  styleUrl: './create-event.scss'
})
export class CreateEventComponent {
  @Input() initialAssetId: string | null = null;
  @Output() eventCreated = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();

  isOpen = false;
  readonly statuses = eventStatusOptions;
  formData = {
    title: '',
    type: 6,
    status: 0,
    assetId: null as string | null,
    dueDate: '',
    description: '',
    date: new Date().toISOString().split('T')[0]
  };

  eventTypes = [
    { title: 'Vehicle Purchase', value: 0 },
    { title: 'Property Purchase', value: 1 },
    { title: 'Medical', value: 2 },
    { title: 'Travel', value: 3 },
    { title: 'Job', value: 4 },
    { title: 'Renovation', value: 5 },
    { title: 'Other', value: 6 }
  ];

  constructor(
    private eventService: EventService,
    private changeDetectorRef: ChangeDetectorRef
  ) {}

  openDialog(): void {
    this.formData.assetId = this.initialAssetId;
    this.submitError = '';
    this.isOpen = true;
  }

  closeDialog(): void {
    this.isOpen = false;
    this.closed.emit();
  }

  resetForm(): void {
    this.formData = {
      title: '',
      type: 6,
      status: 0,
      assetId: this.initialAssetId,
      dueDate: '',
      description: '',
      date: new Date().toISOString().split('T')[0]
    };
  }

  isSubmitting = false;
  submitError = '';

  submitForm(): void {
    if (this.formData.title.trim() && !this.isSubmitting) {
      this.isSubmitting = true;
      this.submitError = '';
      this.eventService.createEvent({
        title: this.formData.title,
        type: this.formData.type,
        status: this.formData.status,
        assetId: this.formData.assetId,
        dueDate: this.formData.dueDate || null,
        description: this.formData.description,
        eventDate: `${this.formData.date}T00:00:00Z`
      }).subscribe({
        next: () => {
          this.resetForm();
          this.closeDialog();
          this.eventCreated.emit();
          this.isSubmitting = false;
          this.changeDetectorRef.markForCheck();
        },
        error: () => {
          this.submitError = 'Could not create the event. Please try again.';
          this.isSubmitting = false;
          this.changeDetectorRef.markForCheck();
        }
      });
    }
  }

  handleBackdropClick(): void {
    this.closeDialog();
  }
}
