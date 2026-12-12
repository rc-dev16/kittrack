export function createAnalyticsController(analyticsService) {
  return {
    async getSummary(_req, res, next) {
      try {
        const summary = await analyticsService.getSummary();
        res.status(200).json({ summary });
      } catch (err) {
        next(err);
      }
    },
  };
}
