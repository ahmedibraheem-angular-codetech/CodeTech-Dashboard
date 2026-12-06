import { ApiError } from '../../../core/http/api-error';
import { userApiFailureMessage } from './user-errors';

describe('userApiFailureMessage', () => {
  it('prefers the backend message', () => {
    const error = new ApiError(422, 'قيمة حقل البريد الإلكتروني مُستخدمة من قبل.', {
      email: ['قيمة حقل البريد الإلكتروني مُستخدمة من قبل.'],
    });
    expect(userApiFailureMessage(error, 'fallback')).toBe(
      'قيمة حقل البريد الإلكتروني مُستخدمة من قبل.',
    );
  });

  it('falls back to the first field error when message is missing', () => {
    const error = new ApiError(422, null, { email: ['Email already taken'] });
    expect(userApiFailureMessage(error, 'fallback')).toBe('Email already taken');
  });

  it('uses the provided fallback for unknown errors', () => {
    expect(userApiFailureMessage(new Error('boom'), 'fallback')).toBe('fallback');
  });
});
