import { DOCUMENT } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '@auth0/auth0-angular';

@Component({
  selector: 'app-logout',
  imports: [RouterLink],
  template: `
    <main>
      @if (signedOut) {
        <h1>You’re signed out</h1>
        <a class="btn btn-primary" routerLink="/welcome">Back to sign in</a>
      } @else {
        <h1>Signing out</h1>
        @if (failed) {
          <p role="alert">Could not complete sign-out. Try again.</p>
          <button type="button" class="btn btn-primary" (click)="signOut()">Try again</button>
        } @else {
          <p role="status">Ending your session…</p>
        }
      }
    </main>
  `,
  styles: `
    main { max-width: 32rem; margin: 4rem auto; padding: 1.5rem; }
    h1, p { margin-bottom: 1rem; }
  `,
})
export class LogoutComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly document = inject(DOCUMENT);
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly signedOut = inject(ActivatedRoute).snapshot.data['signedOut'] === true;
  failed = false;

  ngOnInit(): void {
    if (!this.signedOut) this.signOut();
  }

  signOut(): void {
    this.failed = false;
    this.auth.logout({
      logoutParams: { returnTo: `${this.document.location.origin}/signed-out` },
    }).subscribe({
      error: () => {
        this.failed = true;
        this.changeDetector.markForCheck();
      },
    });
  }
}
