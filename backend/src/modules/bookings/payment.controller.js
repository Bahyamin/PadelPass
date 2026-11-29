import { paymentService } from './payment.service.js';

// HTTP layer: reads the request, calls the service, sends the response.
export const paymentController = {
  async markAsPaid(req, res) {
    res.json(await paymentService.markAsPaid(req.user, Number(req.params.id)));
  },
};
