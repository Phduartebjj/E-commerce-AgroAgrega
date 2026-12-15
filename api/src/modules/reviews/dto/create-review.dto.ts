import { z } from 'zod';

export const createReviewSchema = z
  .object({
    stars: z.number().int().min(1).max(5),
    text: z.string().trim().min(10).max(1000),
  })
  .strict();

export const listReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type CreateReviewDto = z.infer<typeof createReviewSchema>;
export type ListReviewsQueryDto = z.infer<typeof listReviewsQuerySchema>;
