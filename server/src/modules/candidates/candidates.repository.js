import { query, execute } from '../../config/db.js';

const defaultDb = { query, execute };

export const candidatesRepository = {
  async findProfileByUserId(userId, db = defaultDb) {
    const rows = await db.query(
      `SELECT id, user_id, phone, headline, summary, years_of_experience, location, linkedin_url, portfolio_url, created_at, updated_at
       FROM candidate_profiles WHERE user_id = ? LIMIT 1`,
      [userId],
    );
    return rows[0] ?? null;
  },

  async createProfile(userId, data = {}, db = defaultDb) {
    const res = await db.execute(
      `INSERT INTO candidate_profiles (user_id, phone, headline, summary, years_of_experience, location, linkedin_url, portfolio_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        data.phone ?? null,
        data.headline ?? null,
        data.summary ?? null,
        data.years_of_experience ?? 0,
        data.location ?? null,
        data.linkedin_url || null,
        data.portfolio_url || null,
      ],
    );
    return res.insertId;
  },

  async updateProfile(userId, data, db = defaultDb) {
    await db.execute(
      `UPDATE candidate_profiles
       SET phone = ?, headline = ?, summary = ?, years_of_experience = ?, location = ?, linkedin_url = ?, portfolio_url = ?
       WHERE user_id = ?`,
      [
        data.phone ?? null,
        data.headline ?? null,
        data.summary ?? null,
        data.years_of_experience ?? 0,
        data.location ?? null,
        data.linkedin_url || null,
        data.portfolio_url || null,
        userId,
      ],
    );
  },

  async findResumeByProfileId(candidateProfileId, db = defaultDb) {
    const rows = await db.query(
      `SELECT id, candidate_profile_id, original_name, stored_name, file_path, mime_type, file_size, created_at, updated_at
       FROM resumes WHERE candidate_profile_id = ? LIMIT 1`,
      [candidateProfileId],
    );
    return rows[0] ?? null;
  },

  async upsertResume(candidateProfileId, fileMeta, db = defaultDb) {
    const existing = await this.findResumeByProfileId(candidateProfileId, db);
    if (existing) {
      await db.execute(
        `UPDATE resumes
         SET original_name = ?, stored_name = ?, file_path = ?, mime_type = ?, file_size = ?
         WHERE candidate_profile_id = ?`,
        [
          fileMeta.originalName,
          fileMeta.storedName,
          fileMeta.filePath,
          fileMeta.mimeType,
          fileMeta.fileSize,
          candidateProfileId,
        ],
      );
      return { id: existing.id, previousFilePath: existing.file_path };
    }
    const res = await db.execute(
      `INSERT INTO resumes (candidate_profile_id, original_name, stored_name, file_path, mime_type, file_size)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        candidateProfileId,
        fileMeta.originalName,
        fileMeta.storedName,
        fileMeta.filePath,
        fileMeta.mimeType,
        fileMeta.fileSize,
      ],
    );
    return { id: res.insertId, previousFilePath: null };
  },
};
