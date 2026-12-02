import { config } from '../../config/index.js';
import { cookieOptions } from '../auth/auth.controller.js';
import { usersService } from './users.service.js';

export const usersController = {
  async getMe(req, res) {
    res.json(await usersService.getMe(req.user.id));
  },

  async updateMe(req, res) {
    res.json(await usersService.updateMe(req.user.id, req.body));
  },

  // The browser downloads the answer as a file.
  async exportMe(req, res) {
    const data = await usersService.exportMe(req.user.id);
    res.attachment('padelpass-my-data.json');
    res.json(data);
  },

  // The account is anonymised and this browser is logged out.
  async deleteMe(req, res) {
    await usersService.deleteMe(req.user.id, req.body.password);
    res.clearCookie(config.authCookieName, cookieOptions);
    res.status(204).end();
  },
};
