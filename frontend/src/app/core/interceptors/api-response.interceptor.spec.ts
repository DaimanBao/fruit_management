import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { apiResponseInterceptor } from './api-response.interceptor';

describe('apiResponseInterceptor', () => {
  let http: HttpClient;
  let testing: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiResponseInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    testing = TestBed.inject(HttpTestingController);
  });

  afterEach(() => testing.verify());

  it('unwraps a successful response envelope', async () => {
    const result = firstValueFrom(http.get<{ id: string }>('/resource'));
    testing.expectOne('/resource').flush({ success: true, message: 'Loaded', data: { id: 'item-1' } });

    await expect(result).resolves.toEqual({ id: 'item-1' });
  });

  it('preserves pagination when unwrapping a list response', async () => {
    const result = firstValueFrom(http.get<{ items: string[]; pagination: { page: number } }>('/resource'));
    testing.expectOne('/resource').flush({
      success: true,
      message: 'Loaded',
      data: ['one'],
      pagination: { page: 1 },
    });

    await expect(result).resolves.toEqual({ items: ['one'], pagination: { page: 1 } });
  });

  it('maps known API errors to friendly Vietnamese messages', async () => {
    const result = firstValueFrom(http.get('/resource')).catch((error: unknown) => error);
    testing.expectOne('/resource').flush(
      { success: false, errorCode: 'INSUFFICIENT_STOCK', message: 'Not enough stock', data: null },
      { status: 409, statusText: 'Conflict' },
    );
    const error = await result;

    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect((error as HttpErrorResponse).error.message).toBe('Số lượng trong kho không đủ cho yêu cầu này.');
  });
});
