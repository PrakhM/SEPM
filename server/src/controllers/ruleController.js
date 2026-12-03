import * as ruleService from '../services/ruleService.js';
import {
  createRuleSchema,
  idParamSchema,
  reorderRulesSchema,
  updateRuleSchema,
} from '../validators/ruleValidator.js';

export async function create(req, res) {
  const data = createRuleSchema.parse(req.body);
  const rule = await ruleService.createRule(req.user.id, data);
  res.status(201).json({ rule });
}

export async function list(req, res) {
  const rules = await ruleService.getRulesForUser(req.user.id);
  res.json({ rules });
}

export async function getOne(req, res) {
  const { id } = idParamSchema.parse(req.params);
  const rule = await ruleService.getRule(req.user.id, id);
  res.json({ rule });
}

export async function update(req, res) {
  const { id } = idParamSchema.parse(req.params);
  const data = updateRuleSchema.parse(req.body);
  const rule = await ruleService.updateRule(req.user.id, id, data);
  res.json({ rule });
}

export async function remove(req, res) {
  const { id } = idParamSchema.parse(req.params);
  await ruleService.deleteRule(req.user.id, id);
  res.status(204).end();
}

export async function reorder(req, res) {
  const { ruleIds } = reorderRulesSchema.parse(req.body);
  const rules = await ruleService.reorderRules(req.user.id, ruleIds);
  res.json({ rules });
}
