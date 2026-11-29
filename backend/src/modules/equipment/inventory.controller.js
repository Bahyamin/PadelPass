import { inventoryService } from './inventory.service.js';

// HTTP layer: reads the request, calls the service, sends the response.
export const inventoryController = {
  async listTypes(req, res) {
    res.json(await inventoryService.listTypes());
  },

  async createType(req, res) {
    res.status(201).json(await inventoryService.createType(req.body));
  },

  async updateType(req, res) {
    res.json(
      await inventoryService.updateType(Number(req.params.id), req.body),
    );
  },

  async addItem(req, res) {
    res.status(201).json(await inventoryService.addItem(req.body));
  },

  async changeItemStatus(req, res) {
    res.json(
      await inventoryService.changeItemStatus(
        Number(req.params.id),
        req.body.status,
      ),
    );
  },
};
