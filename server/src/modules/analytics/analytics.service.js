import { analyticsRepository } from './analytics.repository.js';

export function createAnalyticsService({ redisService = null } = {}) {
  return {
    async getSummary() {
      if (redisService) {
        return redisService.getOrSetAnalyticsSummary(() =>
          analyticsRepository.computeSummary()
        );
      }
      return analyticsRepository.computeSummary();
    },
  };
}
