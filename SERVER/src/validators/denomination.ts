import { z } from 'zod';
import { imageSchema, ocrSchema, qualitySchema } from './security.js';
const classes = ['10', '20', '50', '100', '200', '500', 'UNSUPPORTED_2000', 'OTHER_INVALID'];
export const denominationInputSchema = z
  .strictObject({
    front: imageSchema,
    predictions: z
      .array(
        z.strictObject({
          className: z.enum([
            '10',
            '20',
            '50',
            '100',
            '200',
            '500',
            'UNSUPPORTED_2000',
            'OTHER_INVALID',
          ]),
          score: z.number().min(0).max(1),
        }),
      )
      .length(8)
      .refine((items) => items.every((item, index) => item.className === classes[index])),
    ocr: ocrSchema,
    quality: qualitySchema,
  })
  .refine(
    (input) => {
      const top = [...input.predictions].sort((a, b) => b.score - a.score)[0]!;
      const sum = input.predictions.reduce((acc, p) => acc + p.score, 0);
      return (
        Math.abs(sum - 1) <= 0.05 &&
        !input.ocr?.unsupported2000Evidence &&
        classes.indexOf(top.className) < 6 &&
        input.quality.acceptable &&
        !input.quality.multipleNotesLikely
      );
    },
    { message: 'Supported primary model evidence and usable crop required' },
  );
