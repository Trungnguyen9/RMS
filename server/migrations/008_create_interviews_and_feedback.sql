CREATE TABLE interviews (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  application_id BIGINT UNSIGNED NOT NULL,
  scheduled_by_membership_id BIGINT UNSIGNED NOT NULL,
  round_number TINYINT UNSIGNED NOT NULL DEFAULT 1,
  title VARCHAR(200) NOT NULL,
  scheduled_at DATETIME NOT NULL,
  duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 60,
  mode ENUM('online', 'onsite', 'phone') NOT NULL DEFAULT 'online',
  location_or_link VARCHAR(500) NULL,
  notes TEXT NULL,
  status ENUM('scheduled', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_interviews_id_company (id, company_id),
  KEY idx_interviews_app_company (application_id, company_id),
  KEY idx_interviews_company_scheduled (company_id, scheduled_at),
  KEY idx_interviews_scheduler_company (scheduled_by_membership_id, company_id),
  CONSTRAINT fk_interviews_application_company FOREIGN KEY (application_id, company_id) REFERENCES applications (id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_interviews_scheduler_membership FOREIGN KEY (scheduled_by_membership_id, company_id) REFERENCES company_memberships (id, company_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE interview_participants (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  company_id BIGINT UNSIGNED NOT NULL,
  interview_id BIGINT UNSIGNED NOT NULL,
  company_membership_id BIGINT UNSIGNED NOT NULL,
  participant_role ENUM('lead', 'interviewer', 'observer') NOT NULL DEFAULT 'interviewer',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_interview_participants_interview_member (interview_id, company_membership_id),
  KEY idx_interview_participants_interview_company (interview_id, company_id),
  KEY idx_interview_participants_member_company (company_membership_id, company_id),
  CONSTRAINT fk_interview_participants_interview_company FOREIGN KEY (interview_id, company_id) REFERENCES interviews (id, company_id) ON DELETE RESTRICT,
  CONSTRAINT fk_interview_participants_member_company FOREIGN KEY (company_membership_id, company_id) REFERENCES company_memberships (id, company_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE interview_feedback (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  interview_participant_id BIGINT UNSIGNED NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  recommendation ENUM('strong_hire', 'hire', 'neutral', 'no_hire') NOT NULL,
  strengths TEXT NULL,
  weaknesses TEXT NULL,
  comments TEXT NOT NULL,
  submitted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_interview_feedback_participant (interview_participant_id),
  CONSTRAINT chk_interview_feedback_rating CHECK (rating BETWEEN 1 AND 5),
  CONSTRAINT fk_interview_feedback_participant FOREIGN KEY (interview_participant_id) REFERENCES interview_participants (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
