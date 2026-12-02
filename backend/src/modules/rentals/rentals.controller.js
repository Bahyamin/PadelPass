import { rentalsService } from './rentals.service.js';

// HTTP layer: reads the request, calls the service, sends the response.
export const rentalsController = {
  async getPickUp(req, res) {
    res.json(await rentalsService.get(Number(req.params.id)));
  },

  async pickUp(req, res) {
    res
      .status(201)
      .json(await rentalsService.pickUp(Number(req.params.id), req.body.codes));
  },

  async returnItems(req, res) {
    res.json(
      await rentalsService.returnItems(
        req.user,
        Number(req.params.id),
        req.body.items,
      ),
    );
  },
};
