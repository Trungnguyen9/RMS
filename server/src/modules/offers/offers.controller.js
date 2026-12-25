import { offersService } from './offers.service.js';

export const offersController = {
  async create(req, res) {
    res
      .status(201)
      .json(
        await offersService.create(
          req.params.companyId,
          req.params.applicationId,
          req.membership,
          req.user.id,
          req.body,
        ),
      );
  },
  async send(req, res) {
    res.json(await offersService.send(req.params.companyId, req.params.offerId, req.user.id));
  },
  async withdraw(req, res) {
    res.json(await offersService.withdraw(req.params.companyId, req.params.offerId));
  },
  async listByCompany(req, res) {
    res.json(await offersService.listByCompany(req.params.companyId, req.validatedQuery));
  },
  async listForCandidate(req, res) {
    res.json(await offersService.listForCandidate(req.user.id, req.validatedQuery));
  },
  async respond(req, res) {
    res.json(await offersService.respond(req.user.id, req.params.offerId, req.body));
  },
};
