import { describe, expect, it } from 'vitest';

import { evaluate } from '../../src/services/ruleEngineService.js';

const CATEGORY_FOOD = '11111111-1111-1111-1111-111111111111';
const CATEGORY_TRAVEL = '22222222-2222-2222-2222-222222222222';
const CATEGORY_SHOPPING = '33333333-3333-3333-3333-333333333333';

function rule(overrides = {}) {
  return {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    priority: 0,
    conditionType: 'description_contains',
    conditionValue: 'swiggy',
    actionCategoryId: CATEGORY_FOOD,
    isActive: true,
    ...overrides,
  };
}

const TRANSACTION = {
  description: 'Lunch from Swiggy',
  amount: 45000,
};

describe('evaluate', () => {
  it('returns null when there are no rules', () => {
    expect(evaluate(TRANSACTION, [])).toBeNull();
    expect(evaluate(TRANSACTION)).toBeNull();
  });

  it('matches a description_contains rule case-insensitively', () => {
    expect(evaluate(TRANSACTION, [rule()])).toBe(CATEGORY_FOOD);

    expect(
      evaluate({ description: 'SWIGGY ORDER', amount: 10000 }, [
        rule({ conditionValue: 'Swiggy' }),
      ]),
    ).toBe(CATEGORY_FOOD);
  });

  it('does not match when the description does not contain the value', () => {
    expect(
      evaluate({ description: 'Petrol', amount: 10000 }, [rule()]),
    ).toBeNull();
  });

  it('returns null (not throws/undefined) when rules exist but none match', () => {
    const rules = [
      rule({
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        priority: 1,
        conditionValue: 'uber',
        actionCategoryId: CATEGORY_TRAVEL,
      }),
      rule({
        id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        priority: 2,
        conditionType: 'amount_greater_than',
        conditionValue: '999999',
        actionCategoryId: CATEGORY_SHOPPING,
      }),
    ];

    expect(() => evaluate(TRANSACTION, rules)).not.toThrow();
    expect(evaluate(TRANSACTION, rules)).toBeNull();
  });

  it('treats an empty description_contains value as no match', () => {
    expect(evaluate(TRANSACTION, [rule({ conditionValue: '' })])).toBeNull();
  });

  it('matches amount_greater_than only when the amount is strictly greater', () => {
    const amountRule = rule({
      conditionType: 'amount_greater_than',
      conditionValue: '50000',
      actionCategoryId: CATEGORY_SHOPPING,
    });

    expect(
      evaluate({ description: 'Big buy', amount: 50001 }, [amountRule]),
    ).toBe(CATEGORY_SHOPPING);
    expect(
      evaluate({ description: 'Big buy', amount: 50000 }, [amountRule]),
    ).toBeNull();
    expect(
      evaluate({ description: 'Big buy', amount: 49999 }, [amountRule]),
    ).toBeNull();
  });

  it('does not match amount_greater_than when the value is not an integer', () => {
    const badRule = rule({
      conditionType: 'amount_greater_than',
      conditionValue: 'abc',
    });

    expect(evaluate(TRANSACTION, [badRule])).toBeNull();
  });

  it('returns the first match in priority order', () => {
    const rules = [
      rule({
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        priority: 2,
        actionCategoryId: CATEGORY_TRAVEL,
      }),
      rule({
        id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        priority: 1,
        actionCategoryId: CATEGORY_FOOD,
      }),
    ];

    expect(evaluate(TRANSACTION, rules)).toBe(CATEGORY_FOOD);
  });

  it('ignores earlier rules that do not match and returns the matching one', () => {
    const rules = [
      rule({
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        priority: 1,
        conditionValue: 'uber',
        actionCategoryId: CATEGORY_TRAVEL,
      }),
      rule({
        id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        priority: 2,
        actionCategoryId: CATEGORY_FOOD,
      }),
    ];

    expect(evaluate(TRANSACTION, rules)).toBe(CATEGORY_FOOD);
  });

  it('lets the lower priority number win when two rules could match', () => {
    const rules = [
      rule({
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        priority: 1,
        actionCategoryId: CATEGORY_TRAVEL,
      }),
      rule({
        id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        priority: 5,
        actionCategoryId: CATEGORY_FOOD,
      }),
    ];

    expect(evaluate(TRANSACTION, rules)).toBe(CATEGORY_TRAVEL);
  });

  it('sorts unsorted rules by priority rather than trusting input order', () => {
    const rules = [
      rule({
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        priority: 9,
        actionCategoryId: CATEGORY_FOOD,
      }),
      rule({
        id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        priority: 1,
        actionCategoryId: CATEGORY_TRAVEL,
      }),
    ];

    expect(evaluate(TRANSACTION, rules)).toBe(CATEGORY_TRAVEL);
  });

  it('skips inactive rules even when they would match', () => {
    const rules = [
      rule({
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        priority: 1,
        actionCategoryId: CATEGORY_TRAVEL,
        isActive: false,
      }),
      rule({
        id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        priority: 2,
        actionCategoryId: CATEGORY_FOOD,
      }),
    ];

    expect(evaluate(TRANSACTION, rules)).toBe(CATEGORY_FOOD);
  });

  it('treats a rule without an isActive flag as active', () => {
    const { isActive, ...ruleWithoutFlag } = rule();
    expect(isActive).toBe(true);
    expect(evaluate(TRANSACTION, [ruleWithoutFlag])).toBe(CATEGORY_FOOD);
  });

  it('returns null for an unknown condition type', () => {
    expect(
      evaluate(TRANSACTION, [rule({ conditionType: 'unsupported_condition' })]),
    ).toBeNull();
  });

  it('does not mutate the caller rule list order', () => {
    const rules = [
      rule({
        id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        priority: 2,
      }),
      rule({
        id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        priority: 1,
      }),
    ];
    const originalOrder = rules.map((r) => r.id);

    evaluate(TRANSACTION, rules);

    expect(rules.map((r) => r.id)).toEqual(originalOrder);
  });
});
