import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { catchError, map, throwError } from 'rxjs';

const friendlyErrors: Record<string, string> = {
  INVALID_CREDENTIALS: 'Tên đăng nhập hoặc mật khẩu chưa chính xác.',
  INVALID_REFRESH_TOKEN: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  INSUFFICIENT_STOCK: 'Số lượng trong kho không đủ cho yêu cầu này.',
  PRODUCT_NOT_FOUND: 'Mặt hàng không còn được bán.',
  VOUCHER_NOT_FOUND: 'Mã ưu đãi không tồn tại hoặc đã hết hạn.',
  VOUCHER_MIN_ORDER_NOT_MET: 'Đơn hàng chưa đạt giá trị tối thiểu của mã ưu đãi.',
  VOUCHER_USAGE_LIMIT_REACHED: 'Mã ưu đãi đã hết lượt sử dụng.',
  VOUCHER_USER_LIMIT_REACHED: 'Bạn đã sử dụng hết lượt của mã ưu đãi này.',
  DUPLICATE_REQUEST: 'Yêu cầu đang được xử lý. Vui lòng chờ trong giây lát.',
  USERNAME_ALREADY_EXISTS: 'Tên đăng nhập đã được sử dụng.',
  EMAIL_ALREADY_EXISTS: 'Email đã được sử dụng.',
  PHONE_ALREADY_EXISTS: 'Số điện thoại đã được sử dụng.',
  VALIDATION_ERROR: 'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.',
  FORBIDDEN: 'Tài khoản không có quyền thực hiện thao tác này.',
  ACCOUNT_INACTIVE: 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.',
  UNAUTHORIZED: 'Vui lòng đăng nhập để tiếp tục.',
  INVALID_OTP: 'Mã xác thực chưa chính xác.',
  OTP_EXPIRED: 'Mã xác thực đã hết hạn. Vui lòng yêu cầu mã mới.',
  OTP_ATTEMPTS_EXCEEDED: 'Bạn đã nhập sai mã xác thực quá nhiều lần.',
  OTP_RESEND_TOO_SOON: 'Vui lòng chờ một lát trước khi yêu cầu gửi lại mã.',
  RATE_LIMIT_EXCEEDED: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function errorMessage(error: HttpErrorResponse): string {
  const code = isRecord(error.error) && typeof error.error['errorCode'] === 'string'
    ? error.error['errorCode']
    : '';
  return friendlyErrors[code] ?? (
    error.status === 0 || error.status >= 500
      ? 'Dịch vụ đang tạm thời không khả dụng. Vui lòng thử lại sau.'
      : error.status === 401
        ? 'Vui lòng đăng nhập để tiếp tục.'
        : 'Không thể hoàn tất thao tác. Vui lòng thử lại.'
  );
}

export const apiResponseInterceptor: HttpInterceptorFn = (request, next) => next(request).pipe(
  map((event) => {
    if (!(event instanceof HttpResponse) || !isRecord(event.body) || event.body['success'] !== true) {
      return event;
    }
    const body = event.body;
    const data = body['data'] ?? null;
    const pagination = body['pagination'];
    const unwrapped = isRecord(pagination) ? { items: data, pagination } : data;
    return event.clone({ body: unwrapped });
  }),
  catchError((error: unknown) => {
    if (!(error instanceof HttpErrorResponse) || !isRecord(error.error)) {
      return throwError(() => error);
    }
    const localizedError = new HttpErrorResponse({
      error: {
        ...error.error,
        message: errorMessage(error),
      },
      headers: error.headers,
      status: error.status,
      statusText: error.statusText,
      url: error.url ?? undefined,
    });
    return throwError(() => localizedError);
  }),
);
