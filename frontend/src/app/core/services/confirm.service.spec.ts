import { ConfirmService } from './confirm.service';

describe('ConfirmService', () => {
  it('resolves confirmations in order without replacing an open dialog', async () => {
    const confirmations = new ConfirmService();
    const first = confirmations.confirm({ title: 'Xóa mặt hàng?', message: 'Mặt hàng này sẽ bị gỡ.' });
    const second = confirmations.confirm({ title: 'Lưu thay đổi?', message: 'Thông tin sẽ được cập nhật.' });

    expect(confirmations.active()?.title).toBe('Xóa mặt hàng?');

    confirmations.respond(false);
    await expect(first).resolves.toBe(false);
    expect(confirmations.active()?.title).toBe('Lưu thay đổi?');

    confirmations.respond(true);
    await expect(second).resolves.toBe(true);
    expect(confirmations.active()).toBeNull();
  });
});
