import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/prismaClient.js', () => ({
  default: {
    category: {
      findUnique: vi.fn(),
    },
    financialRule: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

const prisma = (await import('../../src/lib/prismaClient.js')).default;
const {
  createRule,
  deleteRule,
  getRule,
  getRulesForUser,
  reorderRules,
  updateRule,
} = await import('../../src/services/ruleService.js');
const { NotFoundError, ValidationError } =
  await import('../../src/lib/errors.js');

const USER_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_USER_ID = '99999999-9999-9999-9999-999999999999';
const RULE_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const OTHER_RULE_ID = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const CATEGORY_ID = '33333333-3333-3333-3333-333333333333';
const CATEGORY = { id: CATEGORY_ID, name: 'Food & Dining' };

const DATA = {
  conditionType: 'description_contains',
  conditionValue: 'swiggy',
  actionCategoryId: CATEGORY_ID,
};

function ruleRow(overrides = {}) {
  return {
    id: RULE_ID,
    userId: USER_ID,
    priority: 0,
    conditionType: 'description_contains',
    conditionValue: 'swiggy',
    actionCategoryId: CATEGORY_ID,
    isActive: true,
    actionCategory: CATEGORY,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  prisma.category.findUnique.mockResolvedValue({
    id: CATEGORY_ID,
    userId: null,
  });
  prisma.financialRule.findMany.mockResolvedValue([]);
  prisma.$transaction.mockResolvedValue([]);
});

describe('createRule', () => {
  it('appends the rule after the current last priority by default', async () => {
    prisma.financialRule.findFirst.mockResolvedValue({ priority: 4 });
    prisma.financialRule.create.mockResolvedValue(ruleRow({ priority: 5 }));

    await createRule(USER_ID, DATA);

    expect(prisma.financialRule.findFirst).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      orderBy: { priority: 'desc' },
      select: { priority: true },
    });
    expect(prisma.financialRule.create).toHaveBeenCalledWith({
      data: {
        userId: USER_ID,
        priority: 5,
        conditionType: 'description_contains',
        conditionValue: 'swiggy',
        actionCategoryId: CATEGORY_ID,
        isActive: true,
      },
      include: { actionCategory: { select: { id: true, name: true } } },
    });
  });

  it('uses priority 0 for the first rule', async () => {
    prisma.financialRule.findFirst.mockResolvedValue(null);
    prisma.financialRule.create.mockResolvedValue(ruleRow());

    await createRule(USER_ID, DATA);

    expect(prisma.financialRule.create.mock.calls[0][0].data.priority).toBe(0);
  });

  it('honours an explicit priority without looking up the last one', async () => {
    prisma.financialRule.create.mockResolvedValue(ruleRow({ priority: 7 }));

    await createRule(USER_ID, { ...DATA, priority: 7 });

    expect(prisma.financialRule.findFirst).not.toHaveBeenCalled();
    expect(prisma.financialRule.create.mock.calls[0][0].data.priority).toBe(7);
  });

  it('respects isActive when supplied', async () => {
    prisma.financialRule.findFirst.mockResolvedValue(null);
    prisma.financialRule.create.mockResolvedValue(ruleRow({ isActive: false }));

    await createRule(USER_ID, { ...DATA, isActive: false });

    expect(prisma.financialRule.create.mock.calls[0][0].data.isActive).toBe(
      false,
    );
  });

  it('accepts a system category', async () => {
    prisma.financialRule.findFirst.mockResolvedValue(null);
    prisma.financialRule.create.mockResolvedValue(ruleRow());

    await expect(createRule(USER_ID, DATA)).resolves.toBeDefined();
  });

  it('accepts a category owned by the user', async () => {
    prisma.category.findUnique.mockResolvedValue({
      id: CATEGORY_ID,
      userId: USER_ID,
    });
    prisma.financialRule.findFirst.mockResolvedValue(null);
    prisma.financialRule.create.mockResolvedValue(ruleRow());

    await expect(createRule(USER_ID, DATA)).resolves.toBeDefined();
  });

  it('rejects a missing category', async () => {
    prisma.category.findUnique.mockResolvedValue(null);

    await expect(createRule(USER_ID, DATA)).rejects.toBeInstanceOf(
      ValidationError,
    );
    expect(prisma.financialRule.create).not.toHaveBeenCalled();
  });

  it("rejects another user's category", async () => {
    prisma.category.findUnique.mockResolvedValue({
      id: CATEGORY_ID,
      userId: OTHER_USER_ID,
    });

    await expect(createRule(USER_ID, DATA)).rejects.toBeInstanceOf(
      ValidationError,
    );
  });
});

describe('getRulesForUser', () => {
  it('scopes the query to the user and orders by priority', async () => {
    prisma.financialRule.findMany.mockResolvedValue([ruleRow()]);

    const rules = await getRulesForUser(USER_ID);

    expect(prisma.financialRule.findMany).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      orderBy: [{ priority: 'asc' }, { id: 'asc' }],
      include: { actionCategory: { select: { id: true, name: true } } },
    });
    expect(rules).toEqual([ruleRow()]);
  });
});

describe('getRule', () => {
  it('returns the rule when it belongs to the user', async () => {
    prisma.financialRule.findFirst.mockResolvedValue(ruleRow());

    await expect(getRule(USER_ID, RULE_ID)).resolves.toEqual(ruleRow());
  });

  it('throws NotFound for a missing or foreign rule', async () => {
    prisma.financialRule.findFirst.mockResolvedValue(null);

    await expect(getRule(USER_ID, RULE_ID)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe('updateRule', () => {
  it('throws NotFound when the rule is not owned by the user', async () => {
    prisma.financialRule.findFirst.mockResolvedValue(null);

    await expect(
      updateRule(USER_ID, RULE_ID, { isActive: false }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(prisma.financialRule.update).not.toHaveBeenCalled();
  });

  it('validates a replacement category', async () => {
    prisma.financialRule.findFirst.mockResolvedValue({ id: RULE_ID });
    prisma.category.findUnique.mockResolvedValue(null);

    await expect(
      updateRule(USER_ID, RULE_ID, { actionCategoryId: CATEGORY_ID }),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(prisma.financialRule.update).not.toHaveBeenCalled();
  });

  it('updates only the supplied fields', async () => {
    prisma.financialRule.findFirst.mockResolvedValue({ id: RULE_ID });
    prisma.financialRule.update.mockResolvedValue(
      ruleRow({ isActive: false, priority: 3 }),
    );

    await updateRule(USER_ID, RULE_ID, { isActive: false, priority: 3 });

    expect(prisma.financialRule.update).toHaveBeenCalledWith({
      where: { id: RULE_ID },
      data: { isActive: false, priority: 3 },
      include: { actionCategory: { select: { id: true, name: true } } },
    });
  });
});

describe('deleteRule', () => {
  it('throws NotFound when the rule is not owned by the user', async () => {
    prisma.financialRule.findFirst.mockResolvedValue(null);

    await expect(deleteRule(USER_ID, RULE_ID)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(prisma.financialRule.delete).not.toHaveBeenCalled();
  });

  it('deletes an owned rule', async () => {
    prisma.financialRule.findFirst.mockResolvedValue({ id: RULE_ID });
    prisma.financialRule.delete.mockResolvedValue({});

    await deleteRule(USER_ID, RULE_ID);

    expect(prisma.financialRule.delete).toHaveBeenCalledWith({
      where: { id: RULE_ID },
    });
  });
});

describe('reorderRules', () => {
  it('rejects duplicate ids', async () => {
    await expect(
      reorderRules(USER_ID, [RULE_ID, RULE_ID]),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(prisma.financialRule.update).not.toHaveBeenCalled();
  });

  it('rejects ids that do not all belong to the user', async () => {
    prisma.financialRule.findMany.mockResolvedValue([{ id: RULE_ID }]);

    await expect(
      reorderRules(USER_ID, [RULE_ID, OTHER_RULE_ID]),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(prisma.financialRule.update).not.toHaveBeenCalled();
  });

  it('assigns priorities from the given order and returns the new list', async () => {
    prisma.financialRule.findMany
      .mockResolvedValueOnce([{ id: RULE_ID }, { id: OTHER_RULE_ID }])
      .mockResolvedValueOnce([
        ruleRow({ id: OTHER_RULE_ID, priority: 0 }),
        ruleRow({ id: RULE_ID, priority: 1 }),
      ]);

    const rules = await reorderRules(USER_ID, [OTHER_RULE_ID, RULE_ID]);

    expect(prisma.financialRule.update).toHaveBeenNthCalledWith(1, {
      where: { id: OTHER_RULE_ID },
      data: { priority: 0 },
    });
    expect(prisma.financialRule.update).toHaveBeenNthCalledWith(2, {
      where: { id: RULE_ID },
      data: { priority: 1 },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(rules).toHaveLength(2);
  });
});
