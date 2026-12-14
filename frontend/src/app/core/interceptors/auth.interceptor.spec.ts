import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../environment';
import { ClientAuthStore } from '../stores/client-auth.store';
import { ManagementAuthStore } from '../stores/management-auth.store';
import { authInterceptor } from './auth.interceptor';

function tokenFor(sessionType: string, role: string, userId: string): string {
  const claims = btoa(JSON.stringify({ sessionType, role, userId }))
    .replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `header.${claims}.signature`;
}

describe('authInterceptor', () => {
  let http: HttpClient;
  let testing: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    testing = TestBed.inject(HttpTestingController);
  });

  afterEach(() => testing.verify());

  it('uses the token belonging to each API namespace', () => {
    const clientToken = tokenFor('CLIENT', 'CUSTOMER', 'client-user');
    const managementToken = tokenFor('MANAGEMENT', 'STAFF', 'staff-user');
    TestBed.inject(ClientAuthStore).signIn(clientToken);
    TestBed.inject(ManagementAuthStore).signIn(managementToken);

    http.get(`${environment.apiBaseUrl}/client/orders`).subscribe();
    http.get(`${environment.apiBaseUrl}/management/orders`).subscribe();

    expect(testing.expectOne(`${environment.apiBaseUrl}/client/orders`).request.headers.get('Authorization'))
      .toBe(`Bearer ${clientToken}`);
    expect(testing.expectOne(`${environment.apiBaseUrl}/management/orders`).request.headers.get('Authorization'))
      .toBe(`Bearer ${managementToken}`);
  });

  it('shares one refresh request between concurrent unauthorized calls', () => {
    const clientToken = tokenFor('CLIENT', 'CUSTOMER', 'client-user');
    TestBed.inject(ClientAuthStore).signIn(clientToken);
    http.get(`${environment.apiBaseUrl}/client/orders`).subscribe();
    http.get(`${environment.apiBaseUrl}/client/cart`).subscribe();

    testing.expectOne(`${environment.apiBaseUrl}/client/orders`).flush(
      { success: false, errorCode: 'UNAUTHORIZED', message: 'Unauthorized', data: null },
      { status: 401, statusText: 'Unauthorized' },
    );
    testing.expectOne(`${environment.apiBaseUrl}/client/cart`).flush(
      { success: false, errorCode: 'UNAUTHORIZED', message: 'Unauthorized', data: null },
      { status: 401, statusText: 'Unauthorized' },
    );

    const refresh = testing.expectOne(`${environment.apiBaseUrl}/client/auth/refresh`);
    expect(refresh.request.withCredentials).toBe(true);
    const renewedToken = tokenFor('CLIENT', 'CUSTOMER', 'client-user');
    refresh.flush({ success: true, message: 'Renewed', data: { accessToken: renewedToken } });

    const retriedOrders = testing.expectOne(`${environment.apiBaseUrl}/client/orders`);
    const retriedCart = testing.expectOne(`${environment.apiBaseUrl}/client/cart`);
    expect(retriedOrders.request.headers.get('Authorization')).toBe(`Bearer ${renewedToken}`);
    expect(retriedCart.request.headers.get('Authorization')).toBe(`Bearer ${renewedToken}`);
    retriedOrders.flush({ success: true, data: [] });
    retriedCart.flush({ success: true, data: { items: [] } });
  });
});
