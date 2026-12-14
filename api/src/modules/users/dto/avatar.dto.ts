import { z } from 'zod';
import { AVATAR_PRESETS } from '../schemas/user.schema.js';

export const updateAvatarSchema = z.object({
  avatarPreset: z.enum(AVATAR_PRESETS).optional(),
  avatarPhoto: z.string().regex(/^data:image\/jpeg;base64,/).max(200 * 1024).nullable().optional(),
}).strict().refine((avatar) => avatar.avatarPreset !== undefined || avatar.avatarPhoto !== undefined);

export type UpdateAvatarDto = z.infer<typeof updateAvatarSchema>;
