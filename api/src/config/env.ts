import z from 'zod';

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().default(3000),
  FRONTEND_URL: z.string().url(),
  MONGODB_URI: z.string().startsWith('mongodb'),
});

export type Env = z.infer<typeof envSchema>;
