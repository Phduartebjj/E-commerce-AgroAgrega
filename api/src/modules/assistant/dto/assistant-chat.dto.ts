import { z } from 'zod';

export const assistantChatSchema = z.object({
    message: z.string().trim().min(1).max(500),
});

export type AssistantChatDto = z.infer<typeof assistantChatSchema>;