import { Router } from 'express';

import * as ruleController from '../controllers/ruleController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.post('/', ruleController.create);
router.get('/', ruleController.list);
router.patch('/reorder', ruleController.reorder);
router.get('/:id', ruleController.getOne);
router.patch('/:id', ruleController.update);
router.delete('/:id', ruleController.remove);

export default router;
