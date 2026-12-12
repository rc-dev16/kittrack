export function createInventoryController(inventoryService) {
  return {
    async listItems(req, res, next) {
      try {
        const result = await inventoryService.listItems(req.validated.query, {
          isAdmin: req.user?.role === 'admin',
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async getItem(req, res, next) {
      try {
        const item = await inventoryService.getItemById(req.validated.params.id);
        res.status(200).json({ item });
      } catch (err) {
        next(err);
      }
    },

    async createItem(req, res, next) {
      try {
        const item = await inventoryService.createItem(req.validated.body, req.user.id);
        res.status(201).json({ item });
      } catch (err) {
        next(err);
      }
    },

    async updateItem(req, res, next) {
      try {
        const item = await inventoryService.updateItem(
          req.validated.params.id,
          req.validated.body,
          req.user.id
        );
        res.status(200).json({ item });
      } catch (err) {
        next(err);
      }
    },

    async retireItem(req, res, next) {
      try {
        const item = await inventoryService.retireItem(req.validated.params.id);
        res.status(200).json({ item });
      } catch (err) {
        next(err);
      }
    },

    async getMovements(req, res, next) {
      try {
        const result = await inventoryService.getItemMovements(
          req.validated.params.id,
          req.validated.query
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
