function isActive(rule) {
  return rule.isActive !== false;
}

function byPriority(a, b) {
  return (a.priority ?? 0) - (b.priority ?? 0);
}

function matches(transaction, rule) {
  const value = String(rule.conditionValue ?? '');

  if (rule.conditionType === 'description_contains') {
    if (value.length === 0) return false;
    const description = String(transaction.description ?? '').toLowerCase();
    return description.includes(value.toLowerCase());
  }

  if (rule.conditionType === 'amount_greater_than') {
    const threshold = Number(value);
    if (!Number.isInteger(threshold)) return false;
    return Number(transaction.amount) > threshold;
  }

  return false;
}

export function evaluate(transaction, rules = []) {
  const ordered = rules.filter(isActive).slice().sort(byPriority);

  for (const rule of ordered) {
    if (matches(transaction, rule)) {
      return rule.actionCategoryId;
    }
  }

  return null;
}
