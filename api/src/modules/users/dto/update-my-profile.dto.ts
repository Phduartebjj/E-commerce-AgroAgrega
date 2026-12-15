import { z } from 'zod';
import { AVATAR_PRESETS, isValidAvatarPhotoDataUrl } from '../schemas/user.schema.js';

const notificationPreferencesSchema = z
  .object({
    ordersNotification: z.boolean().optional(),
    promotionsNotification: z.boolean().optional(),
  })
  .strict()
  .refine((preferences) => Object.keys(preferences).length > 0);

export const updateMyProfileSchema = z
  .object({
    avatarPreset: z.enum(AVATAR_PRESETS).optional(),
    avatarPhoto: z
      .string()
      .refine(isValidAvatarPhotoDataUrl, 'A foto deve ser JPEG e ter no máximo 200 KB')
      .optional(),
    notificationPreferences: notificationPreferencesSchema.optional(),
  })
  .strict()
  .refine((profile) => Object.keys(profile).length > 0);

export type UpdateMyProfileDto = z.infer<typeof updateMyProfileSchema>;
