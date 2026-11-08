import { z } from 'zod';

export const Dimension = z.strictObject({
  value: z.number(),
  unit: z.enum(['px', 'rem']),
});
const family = z.union([z.string(), z.array(z.string()).min(1)]);
const weight = z.union([
  z.number().min(1).max(1000),
  z.enum([
    'thin',
    'hairline',
    'extra-light',
    'ultra-light',
    'light',
    'normal',
    'regular',
    'book',
    'medium',
    'semi-bold',
    'demi-bold',
    'bold',
    'extra-bold',
    'ultra-bold',
    'black',
    'heavy',
    'extra-black',
    'ultra-black',
  ]),
]);
export const TokenSchemas = {
  color: z.object({
    colorSpace: z.enum([
      'srgb',
      'srgb-linear',
      'hsl',
      'hwb',
      'lab',
      'lch',
      'oklab',
      'oklch',
      'display-p3',
      'a98-rgb',
      'prophoto-rgb',
      'rec2020',
      'xyz-d65',
      'xyz-d50',
    ]),
    components: z.tuple([
      z.union([z.number(), z.literal('none')]),
      z.union([z.number(), z.literal('none')]),
      z.union([z.number(), z.literal('none')]),
    ]),
    alpha: z.number().min(0).max(1).optional(),
    hex: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
  }),
  dimension: Dimension,
  number: z.number(),
  fontFamily: family,
  fontWeight: weight,
  typography: z.strictObject({
    fontFamily: family,
    fontSize: Dimension,
    fontWeight: weight,
    letterSpacing: Dimension,
    lineHeight: z.number(),
  }),
};
export const TokenType = z.enum([
  'color',
  'dimension',
  'number',
  'fontFamily',
  'fontWeight',
  'typography',
]);
export const ResolvedValue = z.union([
  TokenSchemas.color,
  Dimension,
  z.number(),
  family,
  TokenSchemas.typography,
]);
export const ResolvedToken = z
  .strictObject({
    path: z.string().min(1),
    type: TokenType,
    values: z.strictObject({ light: ResolvedValue, dark: ResolvedValue }),
  })
  .superRefine((token, ctx) => {
    for (const theme of ['light', 'dark'] as const)
      if (!TokenSchemas[token.type].safeParse(token.values[theme]).success)
        ctx.addIssue({
          code: 'custom',
          message: `Invalid ${token.type} value`,
          path: ['values', theme],
        });
  });
export type ResolvedToken = z.infer<typeof ResolvedToken>;
