import { withTransaction } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { applicationsRepository } from '../applications/applications.repository.js';
import { emailService } from '../email/email.service.js';
import { offersRepository } from './offers.repository.js';

const OFFERABLE_APP_STATUSES = new Set(['shortlisted', 'interviewing', 'offered']);

export const offersService = {
  async create(companyId, applicationId, membership, userId, input) {
    const app = await applicationsRepository.findByCompanyAndId(companyId, applicationId);
    if (!app) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy hồ sơ ứng tuyển trong công ty này');
    if (!OFFERABLE_APP_STATUSES.has(app.status)) {
      throw new AppError(
        409,
        'INVALID_APPLICATION_STATE',
        `Chỉ có thể tạo offer cho hồ sơ ở trạng thái shortlisted, interviewing hoặc offered (hiện tại: ${app.status})`,
      );
    }

    const offerId = await withTransaction(async (tx) => {
      const lockedApp = await applicationsRepository.findByIdForUpdate(applicationId, tx);
      if (!lockedApp || lockedApp.company_id !== companyId || !OFFERABLE_APP_STATUSES.has(lockedApp.status)) {
        throw new AppError(409, 'INVALID_APPLICATION_STATE', 'Trạng thái hồ sơ không hợp lệ để tạo offer');
      }

      if (input.send_now) {
        const hasSent = await offersRepository.hasActiveSentOffer(applicationId, null, tx);
        if (hasSent) {
          throw new AppError(
            409,
            'ACTIVE_OFFER_EXISTS',
            'Hồ sơ này đang có một offer chờ phản hồi. Hãy rút offer cũ trước khi gửi offer mới.',
          );
        }
      }

      const offerNumber = await offersRepository.getNextOfferNumber(applicationId, tx);
      const createdId = await offersRepository.create(
        {
          companyId,
          applicationId,
          createdByMembershipId: membership.id,
          offerNumber,
          salaryAmount: input.salary_amount,
          currency: input.currency,
          startDate: input.start_date,
          expiresAt: input.expires_at,
          benefits: input.benefits,
          notes: input.notes,
          status: input.send_now ? 'sent' : 'draft',
          sentAt: input.send_now ? new Date() : null,
        },
        tx,
      );

      if (input.send_now && lockedApp.status !== 'offered') {
        await applicationsRepository.updateStatus(applicationId, 'offered', tx);
        await applicationsRepository.addStatusHistory(
          {
            applicationId,
            fromStatus: lockedApp.status,
            toStatus: 'offered',
            changedByUserId: userId,
            note: `Sent offer #${offerNumber}`,
          },
          tx,
        );
      }

      return createdId;
    });

    const created = await offersRepository.findByCompanyAndId(companyId, offerId);
    if (input.send_now) {
      await emailService.notifyOfferSent({
        companyId: created.company_id,
        offerId: created.id,
        candidateEmail: created.candidate_email,
        candidateName: created.candidate_name,
        jobTitle: created.job_title,
        companyName: created.company_name,
        offerNumber: created.offer_number,
        salaryAmount: created.salary_amount,
        currency: created.currency,
        expiresAt: created.expires_at,
      });
    }
    return created;
  },

  async send(companyId, offerId, userId) {
    const offer = await offersRepository.findByCompanyAndId(companyId, offerId);
    if (!offer) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy offer trong công ty này');
    if (offer.status !== 'draft') {
      throw new AppError(409, 'INVALID_OFFER_STATE', `Chỉ có thể gửi offer ở trạng thái draft (hiện tại: ${offer.status})`);
    }

    await withTransaction(async (tx) => {
      const lockedApp = await applicationsRepository.findByIdForUpdate(offer.application_id, tx);
      if (!OFFERABLE_APP_STATUSES.has(lockedApp.status)) {
        throw new AppError(409, 'INVALID_APPLICATION_STATE', 'Trạng thái hồ sơ không còn cho phép gửi offer');
      }
      const hasSent = await offersRepository.hasActiveSentOffer(offer.application_id, offerId, tx);
      if (hasSent) {
        throw new AppError(
          409,
          'ACTIVE_OFFER_EXISTS',
          'Hồ sơ này đang có một offer chờ phản hồi. Hãy rút offer cũ trước khi gửi offer mới.',
        );
      }

      await offersRepository.markSent(offerId, tx);
      if (lockedApp.status !== 'offered') {
        await applicationsRepository.updateStatus(offer.application_id, 'offered', tx);
        await applicationsRepository.addStatusHistory(
          {
            applicationId: offer.application_id,
            fromStatus: lockedApp.status,
            toStatus: 'offered',
            changedByUserId: userId,
            note: `Sent offer #${offer.offer_number}`,
          },
          tx,
        );
      }
    });

    const sent = await offersRepository.findByCompanyAndId(companyId, offerId);
    await emailService.notifyOfferSent({
      companyId: sent.company_id,
      offerId: sent.id,
      candidateEmail: sent.candidate_email,
      candidateName: sent.candidate_name,
      jobTitle: sent.job_title,
      companyName: sent.company_name,
      offerNumber: sent.offer_number,
      salaryAmount: sent.salary_amount,
      currency: sent.currency,
      expiresAt: sent.expires_at,
    });
    return sent;
  },

  async withdraw(companyId, offerId) {
    const offer = await offersRepository.findByCompanyAndId(companyId, offerId);
    if (!offer) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy offer trong công ty này');
    if (!['draft', 'sent'].includes(offer.status)) {
      throw new AppError(409, 'INVALID_OFFER_STATE', `Không thể rút offer ở trạng thái "${offer.status}"`);
    }
    await offersRepository.markStatus(offerId, 'withdrawn');
    return offersRepository.findByCompanyAndId(companyId, offerId);
  },

  async listByCompany(companyId, queryParams) {
    const { rows, total } = await offersRepository.listByCompany(companyId, queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  async listForCandidate(userId, queryParams) {
    const { rows, total } = await offersRepository.listForCandidate(userId, queryParams);
    return { data: rows, page: queryParams.page, limit: queryParams.limit, total };
  },

  /**
   * Transaction #3: Candidate phản hồi offer (accept/decline).
   * Khóa dòng application bằng SELECT ... FOR UPDATE; nếu accept -> chuyển application sang 'hired',
   * đóng các offer khác thành 'superseded' và ghi application_status_histories.
   */
  async respond(userId, offerId, { decision, response_note }) {
    const initialOffer = await offersRepository.findById(offerId);
    if (!initialOffer) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy offer');
    if (initialOffer.candidate_user_id !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền phản hồi offer của người khác');
    }

    let expiredError = false;

    await withTransaction(async (tx) => {
      const lockedApp = await applicationsRepository.findByIdForUpdate(initialOffer.application_id, tx);
      const offer = await offersRepository.findById(offerId, tx);

      if (!offer || offer.candidate_user_id !== userId) {
        throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền phản hồi offer của người khác');
      }
      if (offer.status !== 'sent') {
        throw new AppError(
          409,
          'OFFER_NOT_RESPONDABLE',
          `Offer đang ở trạng thái "${offer.status}", không thể phản hồi`,
        );
      }

      if (new Date(offer.expires_at).getTime() < Date.now()) {
        await offersRepository.markStatus(offerId, 'expired', null, false, tx);
        expiredError = true;
        return; // commit trạng thái expired rồi báo 409 ngoài transaction
      }

      if (decision === 'accepted') {
        await offersRepository.markStatus(offerId, 'accepted', response_note, true, tx);
        await offersRepository.supersedeOtherOffers(offer.application_id, offerId, tx);
        await applicationsRepository.updateStatus(offer.application_id, 'hired', tx);
        await applicationsRepository.addStatusHistory(
          {
            applicationId: offer.application_id,
            fromStatus: lockedApp.status,
            toStatus: 'hired',
            changedByUserId: userId,
            note: response_note || `Candidate accepted offer #${offer.offer_number}`,
          },
          tx,
        );
      } else {
        await offersRepository.markStatus(offerId, 'declined', response_note, true, tx);
      }
    });

    if (expiredError) {
      throw new AppError(409, 'OFFER_EXPIRED', 'Offer đã hết hạn và không thể phản hồi');
    }

    const updated = await offersRepository.findById(offerId);
    await emailService.notifyOfferResponded({
      companyId: updated.company_id,
      offerId: updated.id,
      recipientEmail: updated.creator_email,
      candidateName: updated.candidate_name,
      jobTitle: updated.job_title,
      companyName: updated.company_name,
      offerNumber: updated.offer_number,
      decision,
    });
    return updated;
  },
};

