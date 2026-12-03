import { z } from 'zod';

import { PAISE_MAX, uuid } from './commonValidator.js';

const conditionType = z.enum(['description_contains', 'amount_greater_than']);

const conditionValue = z
  .string()
  .trim()
  .min(1, 'Condition value is required')
  .max(200);

const priority = z.int('Priority must be an integer').min(0);

function isValidAmountCondition(value) {
  if (!/^\d+$/.test(value)) return false;
  const amount = Number(value);
  return amount > 0 && amount <= PAISE_MAX;
}

function refineCondition(data, ctx) {
  if (
    data.conditionType === 'amount_greater_than' &&
    !isValidAmountCondition(data.conditionValue)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['conditionValue'],
      message: 'Amount condition must be a positive whole number of paise',
    });
  }
}

export const createRuleSchema = z
  .object({
    priority: priority.optional(),
    conditionType,
    conditionValue,
    actionCategoryId: uuid,
    isActive: z.boolean().optional(),
  })
  .superRefine(refineCondition);

export const updateRuleSchema = z
  .object({
    priority: priority.optional(),
    conditionType: conditionType.optional(),
    conditionValue: conditionValue.optional(),
    actionCategoryId: uuid.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  })
  .superRefine((data, ctx) => {
    const hasType = data.conditionType !== undefined;
    const hasValue = data.conditionValue !== undefined;

    if (hasType !== hasValue) {
      ctx.addIssue({
        code: 'custom',
        path: [hasType ? 'conditionValue' : 'conditionType'],
        message: 'conditionType and conditionValue must be provided together',
      });
      return;
    }

    refineCondition(data, ctx);
  });

export const reorderRulesSchema = z.object({
  ruleIds: z.array(uuid).min(1, 'At least one rule id is required'),
});

export const idParamSchema = z.object({ id: uuid });
