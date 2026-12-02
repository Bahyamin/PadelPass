import { dashboardService } from './dashboard.service.js';

// HTTP layer: reads the request, calls the service, sends the response.
export const dashboardController = {
  async get(req, res) {
    const { from, to } = req.query;
    res.json(await dashboardService.get({ from, to }));
  },
};
