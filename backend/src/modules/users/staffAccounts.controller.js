import { staffAccountsService } from './staffAccounts.service.js';

// HTTP layer: reads the request, calls the service, sends the response.
// req.user is set by the authenticate middleware.
export const staffAccountsController = {
  async list(req, res) {
    res.json(await staffAccountsService.list());
  },

  async create(req, res) {
    res.status(201).json(await staffAccountsService.create(req.body));
  },

  async update(req, res) {
    res.json(
      await staffAccountsService.update(
        req.user,
        Number(req.params.id),
        req.body,
      ),
    );
  },
};
