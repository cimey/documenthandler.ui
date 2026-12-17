import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

interface Profile {
  fullName: string;
  email: string;
  phone: string | null;
  company: string | null;
  country: string | null;
  avatar: string | null;
  createdAtUtc: string;
}

type ProfileDraft = Pick<Profile, 'fullName' | 'phone' | 'company' | 'country' | 'avatar'>;

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './profile.html',
  styleUrl: './profile.scss'
})
export class ProfileComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly url = 'http://localhost:5181/api/me';
  profileData: Profile | null = null;
  editData: ProfileDraft | null = null;
  loading = false;
  saving = false;
  loadError = false;
  saveError = false;

  constructor(private router: Router) {}

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.loading = true;
    this.loadError = false;
    this.http.get<Profile>(this.url).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.loading = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: profile => { this.profileData = profile; },
      error: () => { this.loadError = true; },
    });
  }

  startEditing(): void {
    if (!this.profileData) return;
    const { fullName, phone, company, country, avatar } = this.profileData;
    this.editData = { fullName, phone, company, country, avatar };
    this.saveError = false;
  }

  saveProfile(): void {
    const draft = this.editData;
    if (!draft?.fullName.trim() || this.saving) return;

    this.saving = true;
    this.saveError = false;
    this.http.put<Profile>(this.url, {
      fullName: draft.fullName.trim(),
      phone: draft.phone?.trim() || null,
      company: draft.company?.trim() || null,
      country: draft.country?.trim() || null,
      avatar: draft.avatar?.trim() || null,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.saving = false;
        this.changeDetector.markForCheck();
      })
    ).subscribe({
      next: profile => {
        this.profileData = profile;
        this.editData = null;
      },
      error: () => { this.saveError = true; },
    });
  }

  cancelEditing(): void {
    this.editData = null;
  }

  goBack(): void {
    this.router.navigate(['/dashboard']);
  }
}
