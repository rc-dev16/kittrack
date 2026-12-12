export function createUserController(userService) {
  return {
    async getMe(req, res, next) {
      try {
        const user = await userService.getProfile(req.user.id);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },

    async listUsers(req, res, next) {
      try {
        const result = await userService.listUsers(req.validated.query);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async updateStatus(req, res, next) {
      try {
        const user = await userService.updateStatus(
          req.validated.params.id,
          req.validated.body.isActive,
          req.user.id
        );
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },

    async updateRole(req, res, next) {
      try {
        const user = await userService.updateRole(
          req.validated.params.id,
          req.validated.body.role,
          req.user.id
        );
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },
  };
}
