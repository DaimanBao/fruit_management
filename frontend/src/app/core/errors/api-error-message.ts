import { HttpErrorResponse } from '@angular/common/http';

export function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    const body = error.error as { message?: unknown } | null;
    if (body && typeof body.message === 'string') return body.message;
    if (error.status === 0 || error.status >= 500) {
      return 'Dịch vụ đang tạm thời không khả dụng. Vui lòng thử lại sau.';
    }
  }
  return error instanceof Error ? error.message : 'Không thể hoàn tất thao tác. Vui lòng thử lại.';
}
