import { Component, ElementRef, ViewChild } from '@angular/core';

interface ViewerPhoto {
  documentId: string;
  name: string;
  url: string | null;
}

@Component({
  selector: 'app-photo-viewer',
  templateUrl: './photo-viewer.html',
  styleUrl: './photo-viewer.scss',
})
export class PhotoViewerComponent {
  @ViewChild('viewer', { static: true }) private viewer!: ElementRef<HTMLDialogElement>;
  photos: ViewerPhoto[] = [];
  index = 0;
  private swipeStart: { x: number; y: number } | null = null;

  open(documentId: string, photos: ViewerPhoto[]): void {
    const available = photos.filter(photo => !!photo.url);
    const index = available.findIndex(photo => photo.documentId === documentId);
    if (index < 0 || this.viewer.nativeElement.open) return;

    this.photos = available;
    this.index = index;
    this.viewer.nativeElement.showModal();
  }

  move(offset: number): void {
    const index = this.index + offset;
    if (index >= 0 && index < this.photos.length) this.index = index;
  }

  startSwipe(event: TouchEvent): void {
    const touch = event.touches.length === 1 ? event.touches[0] : undefined;
    this.swipeStart = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  finishSwipe(event: TouchEvent): void {
    const start = this.swipeStart;
    this.cancelSwipe();
    const touch = event.changedTouches[0];
    if (!start || !touch || event.touches.length !== 0) return;

    const horizontal = touch.clientX - start.x;
    const vertical = touch.clientY - start.y;
    if (Math.abs(horizontal) >= 48 && Math.abs(horizontal) > Math.abs(vertical)) {
      this.move(horizontal < 0 ? 1 : -1);
    }
  }

  cancelSwipe(): void {
    this.swipeStart = null;
  }

  reset(): void {
    this.cancelSwipe();
    this.photos = [];
    this.index = 0;
  }
}
