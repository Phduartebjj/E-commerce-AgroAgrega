import z from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().default(3000),
    FRONTEND_URL: z
      .string()
      .transform((value) => value.split(',').map((url) => url.trim()))
      .pipe(z.array(z.url())),
    MONGODB_URI: z.string().startsWith('mongodb'),
    SEED_ADMIN_EMAIL: z.string().email().optional(),
    SEED_ADMIN_PASSWORD: z.string().min(8).optional(),
    JWT_SECRET: z.string().min(32),
    JWT_EXPIRES_IN: z.string().default('15m'),
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    MP_ACCESS_TOKEN: z.string().min(1).optional(),
    MP_WEBHOOK_SECRET: z.string().min(1).optional(),
    API_PUBLIC_URL: z.url().optional(),
    FRONTEND_PUBLIC_URL: z.url().optional(),
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(1).optional(),
    GEMINI_API_KEY: z.string().min(1).optional(),
    GEMINI_MODEL: z.string().min(1).default('gemini-3.8-flash'),
  })
  .superRefine((config, context) => {
    if (config.NODE_ENV !== 'production') return;

    const required = [
      ['RESEND_API_KEY', config.RESEND_API_KEY],
      ['EMAIL_FROM', config.EMAIL_FROM],
      ['FRONTEND_PUBLIC_URL', config.FRONTEND_PUBLIC_URL],
    ] as const;

    for (const [key, value] of required) {
      if (!value) {
        context.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} é obrigatório em produção.`,
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;
