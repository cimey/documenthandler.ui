import { HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  const request = new HttpRequest('POST', 'http://localhost:8080/api/documents', {});

  function configure(tokenSource = of('access-token'), authenticated = true) {
    const auth = {
      isAuthenticated$: of(authenticated),
      getAccessTokenSilently: vi.fn(() => tokenSource)
    };
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: auth }] });
    return auth;
  }

  it('sends an authenticated request once with its token', async () => {
    configure();
    const next = vi.fn((_request: HttpRequest<unknown>) => of(new HttpResponse({ status: 201 })));
    await firstValueFrom(TestBed.runInInjectionContext(() => authInterceptor(request, next)));
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0]?.[0].headers.get('Authorization')).toBe('Bearer access-token');
  });

  it('propagates API failures without resending the write', async () => {
    configure();
    const error = new Error('API failed');
    const next = vi.fn((_request: HttpRequest<unknown>) => throwError(() => error));
    await expect(firstValueFrom(TestBed.runInInjectionContext(() => authInterceptor(request, next))))
      .rejects.toBe(error);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('does not send a request when token acquisition fails', async () => {
    const error = new Error('Token failed');
    configure(throwError(() => error));
    const next = vi.fn(() => of(new HttpResponse()));
    await expect(firstValueFrom(TestBed.runInInjectionContext(() => authInterceptor(request, next))))
      .rejects.toBe(error);
    expect(next).not.toHaveBeenCalled();
  });
});
