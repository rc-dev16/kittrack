import { ValidationError } from '../../utils/errors.js';

export function createLoanController(loanService) {
  return {
    async borrow(req, res, next) {
      try {
        const rawKey = req.get('idempotency-key');
        let idempotencyKey = null;
        if (rawKey !== undefined) {
          const trimmed = rawKey.trim();
          if (!trimmed || trimmed.length > 128) {
            throw new ValidationError('Idempotency-Key must be between 1 and 128 characters');
          }
          idempotencyKey = trimmed;
        }

        const result = await loanService.borrow({
          userId: req.user.id,
          itemId: req.validated.body.itemId,
          quantity: req.validated.body.quantity,
          dueDate: req.validated.body.dueDate,
          idempotencyKey,
        });

        if (result.replayed) {
          res.setHeader('Idempotent-Replayed', 'true');
        }
        res.status(result.status).json(result.body);
      } catch (err) {
        next(err);
      }
    },

    async returnLoan(req, res, next) {
      try {
        const loan = await loanService.returnLoan(req.validated.params.id, req.user);
        res.status(200).json({ loan });
      } catch (err) {
        next(err);
      }
    },

    async markLost(req, res, next) {
      try {
        const loan = await loanService.markLost(req.validated.params.id, req.user);
        res.status(200).json({ loan });
      } catch (err) {
        next(err);
      }
    },

    async listMyLoans(req, res, next) {
      try {
        const result = await loanService.listMyLoans(req.user.id, req.validated.query);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async listAllLoans(req, res, next) {
      try {
        const result = await loanService.listAllLoans(req.validated.query);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async reconcile(_req, res, next) {
      try {
        const report = await loanService.reconcile();
        res.status(200).json(report);
      } catch (err) {
        next(err);
      }
    },
  };
}
