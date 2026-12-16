import { z } from 'zod';

export const createQuestionSchema = z
  .object({
    text: z.string().trim().min(1).max(500),
  })
  .strict();

export const listQuestionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type CreateQuestionDto = z.infer<typeof createQuestionSchema>;
export type ListQuestionsQueryDto = z.infer<typeof listQuestionsQuerySchema>;
