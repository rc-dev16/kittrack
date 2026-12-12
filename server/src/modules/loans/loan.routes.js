import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import {
  borrowBodySchema,
  listAllLoansQuerySchema,
  listMyLoansQuerySchema,
  loanIdParamsSchema,
} from './loan.validation.js';
import { createLoanController } from './loan.controller.js';

export function createLoanRoutes({ loanService, authenticate, requireRole }) {
  const router = Router();
  const controller = createLoanController(loanService);

  router.get(
    '/my',
    authenticate,
    validate({ query: listMyLoansQuerySchema }),
    controller.listMyLoans
  );

  router.get(
    '/',
    authenticate,
    requireRole('admin'),
    validate({ query: listAllLoansQuerySchema }),
    controller.listAllLoans
  );

  router.post(
    '/',
    authenticate,
    validate({ body: borrowBodySchema }),
    controller.borrow
  );

  router.post(
    '/reconcile',
    authenticate,
    requireRole('admin'),
    controller.reconcile
  );

  router.post(
    '/:id/return',
    authenticate,
    validate({ params: loanIdParamsSchema }),
    controller.returnLoan
  );

  router.post(
    '/:id/lost',
    authenticate,
    requireRole('admin'),
    validate({ params: loanIdParamsSchema }),
    controller.markLost
  );

  return router;
}
