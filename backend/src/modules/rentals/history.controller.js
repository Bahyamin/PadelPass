import { historyService } from './history.service.js';

// HTTP layer: reads the request, calls the service, sends the response.
export const historyController = {
  async ofItem(req, res) {
    res.json(await historyService.ofItem(Number(req.params.id)));
  },

  async ofPlayer(req, res) {
    res.json(await historyService.ofPlayer(Number(req.params.id)));
  },
};
