import { updateMyProfileSchema } from './update-my-profile.dto.js';

describe('updateMyProfileSchema', () => {
  it('accepts supported profile fields', () => {
    const result = updateMyProfileSchema.safeParse({
      avatarPreset: 'farmer',
      notificationPreferences: { ordersNotification: false },
    });

    expect(result.success).toBe(true);
  });

  it('rejects unknown presets and empty updates', () => {
    expect(updateMyProfileSchema.safeParse({ avatarPreset: 'dragon' }).success).toBe(false);
    expect(updateMyProfileSchema.safeParse({}).success).toBe(false);
  });

  it('accepts a JPEG data URL up to 200 KB and rejects a larger image', () => {
    const imageBytes = Buffer.alloc(200 * 1024);
    imageBytes.set([0xff, 0xd8, 0xff]);
    const validPhoto = `data:image/jpeg;base64,${imageBytes.toString('base64')}`;
    const oversizedBytes = Buffer.alloc(200 * 1024 + 1);
    oversizedBytes.set([0xff, 0xd8, 0xff]);
    const oversizedPhoto = `data:image/jpeg;base64,${oversizedBytes.toString('base64')}`;

    expect(updateMyProfileSchema.safeParse({ avatarPhoto: validPhoto }).success).toBe(true);
    expect(updateMyProfileSchema.safeParse({ avatarPhoto: oversizedPhoto }).success).toBe(false);
  });

  it('rejects a data URL that is not actually a JPEG', () => {
    const photo = `data:image/jpeg;base64,${Buffer.from('not a jpeg').toString('base64')}`;

    expect(updateMyProfileSchema.safeParse({ avatarPhoto: photo }).success).toBe(false);
  });
});
