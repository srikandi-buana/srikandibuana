-- v9chunk:4
-- ==== 0029_member_community_moderated_forum.sql ====
-- Moderated member community: topics, replies and abuse/content reports.
-- Member content is plain text and is never auto-published.

CREATE TABLE IF NOT EXISTS v9.member_community_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  membership_id uuid NOT NULL,
  author_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  updated_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  title text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','published','rejected','hidden','withdrawn')),
  moderated_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  moderated_at timestamptz,
  moderation_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (membership_id, organization_id)
    REFERENCES v9.memberships(id, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(title)) BETWEEN 5 AND 180),
  CHECK (length(btrim(body)) BETWEEN 10 AND 5000),
  CHECK (moderation_note IS NULL OR length(moderation_note) <= 1000),
  CHECK (
    (status IN ('published','rejected','hidden') AND moderated_by IS NOT NULL AND moderated_at IS NOT NULL)
    OR (status IN ('pending','withdrawn') AND moderated_by IS NULL AND moderated_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS member_community_topics_org_status_created_idx
  ON v9.member_community_topics (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS member_community_topics_org_author_created_idx
  ON v9.member_community_topics (organization_id, author_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.member_community_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  topic_id uuid NOT NULL,
  membership_id uuid NOT NULL,
  author_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  updated_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','published','rejected','hidden','withdrawn')),
  moderated_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  moderated_at timestamptz,
  moderation_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (topic_id, organization_id)
    REFERENCES v9.member_community_topics(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (membership_id, organization_id)
    REFERENCES v9.memberships(id, organization_id) ON DELETE RESTRICT,
  CHECK (length(btrim(body)) BETWEEN 2 AND 2500),
  CHECK (moderation_note IS NULL OR length(moderation_note) <= 1000),
  CHECK (
    (status IN ('published','rejected','hidden') AND moderated_by IS NOT NULL AND moderated_at IS NOT NULL)
    OR (status IN ('pending','withdrawn') AND moderated_by IS NULL AND moderated_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS member_community_replies_org_topic_status_idx
  ON v9.member_community_replies (organization_id, topic_id, status, created_at);

CREATE INDEX IF NOT EXISTS member_community_replies_org_author_created_idx
  ON v9.member_community_replies (organization_id, author_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS v9.member_community_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES v9.organizations(id) ON DELETE RESTRICT,
  reporter_membership_id uuid NOT NULL,
  reporter_user_id uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  topic_id uuid,
  reply_id uuid,
  reason text NOT NULL
    CHECK (reason IN ('spam','harassment','personal_data','misinformation','other')),
  details text,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','resolved','dismissed')),
  reviewed_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id),
  FOREIGN KEY (reporter_membership_id, organization_id)
    REFERENCES v9.memberships(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (topic_id, organization_id)
    REFERENCES v9.member_community_topics(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (reply_id, organization_id)
    REFERENCES v9.member_community_replies(id, organization_id) ON DELETE RESTRICT,
  CHECK (
    (topic_id IS NOT NULL AND reply_id IS NULL)
    OR (topic_id IS NULL AND reply_id IS NOT NULL)
  ),
  CHECK (details IS NULL OR length(details) <= 1500),
  CHECK (review_note IS NULL OR length(review_note) <= 1000),
  CHECK (
    (status = 'open' AND reviewed_by IS NULL AND reviewed_at IS NULL)
    OR (status IN ('resolved','dismissed') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS member_community_topic_report_once_idx
  ON v9.member_community_reports (organization_id, topic_id, reporter_membership_id)
  WHERE topic_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS member_community_reply_report_once_idx
  ON v9.member_community_reports (organization_id, reply_id, reporter_membership_id)
  WHERE reply_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS member_community_reports_org_status_created_idx
  ON v9.member_community_reports (organization_id, status, created_at DESC);

CREATE OR REPLACE FUNCTION v9.protect_member_community_topic()
RETURNS trigger
LANGUAGE plpgsql
AS $community_topic_guard$
DECLARE
  membership_person uuid;
  membership_status text;
  member_valid_from date;
  member_valid_until date;
  account_person uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Community topics are retained for moderation and audit; withdraw or hide them instead.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending'
      OR NEW.moderated_by IS NOT NULL
      OR NEW.moderated_at IS NOT NULL
      OR NEW.updated_by <> NEW.author_user_id
    THEN
      RAISE EXCEPTION 'New community topics must enter the moderation queue as pending.';
    END IF;

    SELECT membership.person_id, membership.status, membership.valid_from, membership.valid_until
    INTO membership_person, membership_status, member_valid_from, member_valid_until
    FROM v9.memberships AS membership
    INNER JOIN v9.people AS person
      ON person.id = membership.person_id
      AND person.status = 'active'
    WHERE membership.id = NEW.membership_id
      AND membership.organization_id = NEW.organization_id;

    SELECT account.person_id
    INTO account_person
    FROM v9.user_accounts AS account
    WHERE account.id = NEW.author_user_id
      AND account.status = 'active';

    IF account_person IS NULL
      OR membership_person IS DISTINCT FROM account_person
      OR membership_status IS DISTINCT FROM 'active'
      OR (member_valid_from IS NOT NULL AND member_valid_from > current_date)
      OR (member_valid_until IS NOT NULL AND member_valid_until < current_date)
    THEN
      RAISE EXCEPTION 'Only a currently active member may create a community topic.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.membership_id IS DISTINCT FROM OLD.membership_id
    OR NEW.author_user_id IS DISTINCT FROM OLD.author_user_id
  THEN
    RAISE EXCEPTION 'Community topic ownership and organization cannot be changed.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'pending'
      AND NEW.status = 'withdrawn'
      AND NEW.updated_by = OLD.author_user_id
      AND NEW.moderated_by IS NULL
      AND NEW.moderated_at IS NULL
    THEN
      RETURN NEW;
    END IF;

    IF OLD.status IN ('pending','published','hidden')
      AND NEW.status IN ('published','rejected','hidden')
      AND NEW.moderated_by IS NOT NULL
      AND NEW.moderated_at IS NOT NULL
      AND NEW.updated_by = NEW.moderated_by
    THEN
      IF NEW.status IN ('rejected','hidden')
        AND (NEW.moderation_note IS NULL OR length(btrim(NEW.moderation_note)) < 3)
      THEN
        RAISE EXCEPTION 'Rejecting or hiding a community topic requires a moderation reason.';
      END IF;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Invalid community topic moderation transition.';
  END IF;

  IF NEW.title IS DISTINCT FROM OLD.title OR NEW.body IS DISTINCT FROM OLD.body THEN
    IF OLD.status <> 'pending'
      OR NEW.updated_by <> OLD.author_user_id
      OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
      OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
      OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
    THEN
      RAISE EXCEPTION 'Only the author may edit a pending community topic.';
    END IF;
  ELSIF NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
    OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
    OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
  THEN
    RAISE EXCEPTION 'Moderation metadata may only change with a moderation status transition.';
  END IF;

  RETURN NEW;
END;
$community_topic_guard$;

CREATE OR REPLACE FUNCTION v9.protect_member_community_reply()
RETURNS trigger
LANGUAGE plpgsql
AS $community_reply_guard$
DECLARE
  membership_person uuid;
  membership_status text;
  member_valid_from date;
  member_valid_until date;
  account_person uuid;
  topic_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Community replies are retained for moderation and audit; withdraw or hide them instead.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending'
      OR NEW.moderated_by IS NOT NULL
      OR NEW.moderated_at IS NOT NULL
      OR NEW.updated_by <> NEW.author_user_id
    THEN
      RAISE EXCEPTION 'New community replies must enter the moderation queue as pending.';
    END IF;

    SELECT membership.person_id, membership.status, membership.valid_from, membership.valid_until
    INTO membership_person, membership_status, member_valid_from, member_valid_until
    FROM v9.memberships AS membership
    INNER JOIN v9.people AS person
      ON person.id = membership.person_id
      AND person.status = 'active'
    WHERE membership.id = NEW.membership_id
      AND membership.organization_id = NEW.organization_id;

    SELECT account.person_id
    INTO account_person
    FROM v9.user_accounts AS account
    WHERE account.id = NEW.author_user_id
      AND account.status = 'active';

    SELECT topic.status
    INTO topic_status
    FROM v9.member_community_topics AS topic
    WHERE topic.id = NEW.topic_id
      AND topic.organization_id = NEW.organization_id;

    IF account_person IS NULL
      OR membership_person IS DISTINCT FROM account_person
      OR membership_status IS DISTINCT FROM 'active'
      OR (member_valid_from IS NOT NULL AND member_valid_from > current_date)
      OR (member_valid_until IS NOT NULL AND member_valid_until < current_date)
      OR topic_status IS DISTINCT FROM 'published'
    THEN
      RAISE EXCEPTION 'Only an active member may reply to a published community topic.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.topic_id IS DISTINCT FROM OLD.topic_id
    OR NEW.membership_id IS DISTINCT FROM OLD.membership_id
    OR NEW.author_user_id IS DISTINCT FROM OLD.author_user_id
  THEN
    RAISE EXCEPTION 'Community reply ownership, topic and organization cannot be changed.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'pending'
      AND NEW.status = 'withdrawn'
      AND NEW.updated_by = OLD.author_user_id
      AND NEW.moderated_by IS NULL
      AND NEW.moderated_at IS NULL
    THEN
      RETURN NEW;
    END IF;

    IF OLD.status IN ('pending','published','hidden')
      AND NEW.status IN ('published','rejected','hidden')
      AND NEW.moderated_by IS NOT NULL
      AND NEW.moderated_at IS NOT NULL
      AND NEW.updated_by = NEW.moderated_by
    THEN
      IF NEW.status IN ('rejected','hidden')
        AND (NEW.moderation_note IS NULL OR length(btrim(NEW.moderation_note)) < 3)
      THEN
        RAISE EXCEPTION 'Rejecting or hiding a community reply requires a moderation reason.';
      END IF;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Invalid community reply moderation transition.';
  END IF;

  IF NEW.body IS DISTINCT FROM OLD.body THEN
    IF OLD.status <> 'pending'
      OR NEW.updated_by <> OLD.author_user_id
      OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
      OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
      OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
    THEN
      RAISE EXCEPTION 'Only the author may edit a pending community reply.';
    END IF;
  ELSIF NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
    OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
    OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
  THEN
    RAISE EXCEPTION 'Moderation metadata may only change with a moderation status transition.';
  END IF;

  RETURN NEW;
END;
$community_reply_guard$;

CREATE OR REPLACE FUNCTION v9.protect_member_community_report()
RETURNS trigger
LANGUAGE plpgsql
AS $community_report_guard$
DECLARE
  reporter_person uuid;
  member_person uuid;
  membership_status text;
  member_valid_from date;
  member_valid_until date;
  target_membership uuid;
  target_status text;
  target_author uuid;
  topic_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Community reports are retained for moderation and audit.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'open' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL THEN
      RAISE EXCEPTION 'New community reports must enter the review queue as open.';
    END IF;

    SELECT membership.person_id, membership.status, membership.valid_from, membership.valid_until
    INTO member_person, membership_status, member_valid_from, member_valid_until
    FROM v9.memberships AS membership
    INNER JOIN v9.people AS person
      ON person.id = membership.person_id
      AND person.status = 'active'
    WHERE membership.id = NEW.reporter_membership_id
      AND membership.organization_id = NEW.organization_id;

    SELECT account.person_id
    INTO reporter_person
    FROM v9.user_accounts AS account
    WHERE account.id = NEW.reporter_user_id
      AND account.status = 'active';

    IF reporter_person IS NULL
      OR reporter_person IS DISTINCT FROM member_person
      OR membership_status IS DISTINCT FROM 'active'
      OR (member_valid_from IS NOT NULL AND member_valid_from > current_date)
      OR (member_valid_until IS NOT NULL AND member_valid_until < current_date)
    THEN
      RAISE EXCEPTION 'Only a currently active member may report community content.';
    END IF;

    IF NEW.topic_id IS NOT NULL THEN
      SELECT topic.membership_id, topic.status, topic.author_user_id
      INTO target_membership, target_status, target_author
      FROM v9.member_community_topics AS topic
      WHERE topic.id = NEW.topic_id
        AND topic.organization_id = NEW.organization_id;
      IF target_status IS DISTINCT FROM 'published'
        OR target_membership = NEW.reporter_membership_id
      THEN
        RAISE EXCEPTION 'A member may report published content from another member only.';
      END IF;
    ELSE
      SELECT reply.membership_id, reply.status, reply.author_user_id, topic.status
      INTO target_membership, target_status, target_author, topic_status
      FROM v9.member_community_replies AS reply
      INNER JOIN v9.member_community_topics AS topic
        ON topic.id = reply.topic_id
        AND topic.organization_id = reply.organization_id
      WHERE reply.id = NEW.reply_id
        AND reply.organization_id = NEW.organization_id;
      IF target_status IS DISTINCT FROM 'published'
        OR topic_status IS DISTINCT FROM 'published'
        OR target_membership = NEW.reporter_membership_id
      THEN
        RAISE EXCEPTION 'A member may report published content from another member only.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.reporter_membership_id IS DISTINCT FROM OLD.reporter_membership_id
    OR NEW.reporter_user_id IS DISTINCT FROM OLD.reporter_user_id
    OR NEW.topic_id IS DISTINCT FROM OLD.topic_id
    OR NEW.reply_id IS DISTINCT FROM OLD.reply_id
    OR NEW.reason IS DISTINCT FROM OLD.reason
    OR NEW.details IS DISTINCT FROM OLD.details
  THEN
    RAISE EXCEPTION 'Community report details are immutable after submission.';
  END IF;

  IF OLD.status <> 'open'
    OR NEW.status NOT IN ('resolved','dismissed')
    OR NEW.reviewed_by IS NULL
    OR NEW.reviewed_at IS NULL
  THEN
    RAISE EXCEPTION 'Only open community reports can be resolved or dismissed by a moderator.';
  END IF;

  RETURN NEW;
END;
$community_report_guard$;

DROP TRIGGER IF EXISTS member_community_topics_guard ON v9.member_community_topics;
CREATE TRIGGER member_community_topics_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.member_community_topics
FOR EACH ROW EXECUTE FUNCTION v9.protect_member_community_topic();

DROP TRIGGER IF EXISTS member_community_replies_guard ON v9.member_community_replies;
CREATE TRIGGER member_community_replies_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.member_community_replies
FOR EACH ROW EXECUTE FUNCTION v9.protect_member_community_reply();

DROP TRIGGER IF EXISTS member_community_reports_guard ON v9.member_community_reports;
CREATE TRIGGER member_community_reports_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.member_community_reports
FOR EACH ROW EXECUTE FUNCTION v9.protect_member_community_report();

GRANT SELECT, INSERT, UPDATE ON TABLE v9.member_community_topics TO v9_app;
GRANT SELECT, INSERT, UPDATE ON TABLE v9.member_community_replies TO v9_app;
GRANT SELECT, INSERT, UPDATE ON TABLE v9.member_community_reports TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0029_member_community_moderated_forum.sql', 'sha256:v9-member-community-moderated-forum-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0030_member_community_moderation_separation.sql ====
-- Separation of authors and moderators; a member cannot report or review their own content.
CREATE OR REPLACE FUNCTION v9.protect_member_community_topic()
RETURNS trigger
LANGUAGE plpgsql
AS $community_topic_guard$
DECLARE
  membership_person uuid;
  membership_status text;
  member_valid_from date;
  member_valid_until date;
  account_person uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Community topics are retained for moderation and audit; withdraw or hide them instead.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending'
      OR NEW.moderated_by IS NOT NULL
      OR NEW.moderated_at IS NOT NULL
      OR NEW.updated_by <> NEW.author_user_id
    THEN
      RAISE EXCEPTION 'New community topics must enter the moderation queue as pending.';
    END IF;

    SELECT membership.person_id, membership.status, membership.valid_from, membership.valid_until
    INTO membership_person, membership_status, member_valid_from, member_valid_until
    FROM v9.memberships AS membership
    INNER JOIN v9.people AS person
      ON person.id = membership.person_id
      AND person.status = 'active'
    WHERE membership.id = NEW.membership_id
      AND membership.organization_id = NEW.organization_id;

    SELECT account.person_id
    INTO account_person
    FROM v9.user_accounts AS account
    WHERE account.id = NEW.author_user_id
      AND account.status = 'active';

    IF account_person IS NULL
      OR membership_person IS DISTINCT FROM account_person
      OR membership_status IS DISTINCT FROM 'active'
      OR (member_valid_from IS NOT NULL AND member_valid_from > current_date)
      OR (member_valid_until IS NOT NULL AND member_valid_until < current_date)
    THEN
      RAISE EXCEPTION 'Only a currently active member may create a community topic.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.membership_id IS DISTINCT FROM OLD.membership_id
    OR NEW.author_user_id IS DISTINCT FROM OLD.author_user_id
  THEN
    RAISE EXCEPTION 'Community topic ownership and organization cannot be changed.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'pending'
      AND NEW.status = 'withdrawn'
      AND NEW.updated_by = OLD.author_user_id
      AND NEW.moderated_by IS NULL
      AND NEW.moderated_at IS NULL
    THEN
      RETURN NEW;
    END IF;

    IF OLD.status IN ('pending','published','hidden')
      AND NEW.status IN ('published','rejected','hidden')
      AND NEW.moderated_by IS NOT NULL
      AND NEW.moderated_by IS DISTINCT FROM OLD.author_user_id
      AND NEW.moderated_at IS NOT NULL
      AND NEW.updated_by = NEW.moderated_by
    THEN
      IF NEW.status IN ('rejected','hidden')
        AND (NEW.moderation_note IS NULL OR length(btrim(NEW.moderation_note)) < 3)
      THEN
        RAISE EXCEPTION 'Rejecting or hiding a community topic requires a moderation reason.';
      END IF;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Invalid community topic moderation transition.';
  END IF;

  IF NEW.title IS DISTINCT FROM OLD.title OR NEW.body IS DISTINCT FROM OLD.body THEN
    IF OLD.status <> 'pending'
      OR NEW.updated_by <> OLD.author_user_id
      OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
      OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
      OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
    THEN
      RAISE EXCEPTION 'Only the author may edit a pending community topic.';
    END IF;
  ELSIF NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
    OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
    OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
  THEN
    RAISE EXCEPTION 'Moderation metadata may only change with a moderation status transition.';
  END IF;

  RETURN NEW;
END;
$community_topic_guard$;

CREATE OR REPLACE FUNCTION v9.protect_member_community_reply()
RETURNS trigger
LANGUAGE plpgsql
AS $community_reply_guard$
DECLARE
  membership_person uuid;
  membership_status text;
  member_valid_from date;
  member_valid_until date;
  account_person uuid;
  topic_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Community replies are retained for moderation and audit; withdraw or hide them instead.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending'
      OR NEW.moderated_by IS NOT NULL
      OR NEW.moderated_at IS NOT NULL
      OR NEW.updated_by <> NEW.author_user_id
    THEN
      RAISE EXCEPTION 'New community replies must enter the moderation queue as pending.';
    END IF;

    SELECT membership.person_id, membership.status, membership.valid_from, membership.valid_until
    INTO membership_person, membership_status, member_valid_from, member_valid_until
    FROM v9.memberships AS membership
    INNER JOIN v9.people AS person
      ON person.id = membership.person_id
      AND person.status = 'active'
    WHERE membership.id = NEW.membership_id
      AND membership.organization_id = NEW.organization_id;

    SELECT account.person_id
    INTO account_person
    FROM v9.user_accounts AS account
    WHERE account.id = NEW.author_user_id
      AND account.status = 'active';

    SELECT topic.status
    INTO topic_status
    FROM v9.member_community_topics AS topic
    WHERE topic.id = NEW.topic_id
      AND topic.organization_id = NEW.organization_id;

    IF account_person IS NULL
      OR membership_person IS DISTINCT FROM account_person
      OR membership_status IS DISTINCT FROM 'active'
      OR (member_valid_from IS NOT NULL AND member_valid_from > current_date)
      OR (member_valid_until IS NOT NULL AND member_valid_until < current_date)
      OR topic_status IS DISTINCT FROM 'published'
    THEN
      RAISE EXCEPTION 'Only an active member may reply to a published community topic.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.topic_id IS DISTINCT FROM OLD.topic_id
    OR NEW.membership_id IS DISTINCT FROM OLD.membership_id
    OR NEW.author_user_id IS DISTINCT FROM OLD.author_user_id
  THEN
    RAISE EXCEPTION 'Community reply ownership, topic and organization cannot be changed.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'pending'
      AND NEW.status = 'withdrawn'
      AND NEW.updated_by = OLD.author_user_id
      AND NEW.moderated_by IS NULL
      AND NEW.moderated_at IS NULL
    THEN
      RETURN NEW;
    END IF;

    IF OLD.status IN ('pending','published','hidden')
      AND NEW.status IN ('published','rejected','hidden')
      AND NEW.moderated_by IS NOT NULL
      AND NEW.moderated_by IS DISTINCT FROM OLD.author_user_id
      AND NEW.moderated_at IS NOT NULL
      AND NEW.updated_by = NEW.moderated_by
    THEN
      IF NEW.status IN ('rejected','hidden')
        AND (NEW.moderation_note IS NULL OR length(btrim(NEW.moderation_note)) < 3)
      THEN
        RAISE EXCEPTION 'Rejecting or hiding a community reply requires a moderation reason.';
      END IF;
      RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Invalid community reply moderation transition.';
  END IF;

  IF NEW.body IS DISTINCT FROM OLD.body THEN
    IF OLD.status <> 'pending'
      OR NEW.updated_by <> OLD.author_user_id
      OR NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
      OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
      OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
    THEN
      RAISE EXCEPTION 'Only the author may edit a pending community reply.';
    END IF;
  ELSIF NEW.moderated_by IS DISTINCT FROM OLD.moderated_by
    OR NEW.moderated_at IS DISTINCT FROM OLD.moderated_at
    OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
  THEN
    RAISE EXCEPTION 'Moderation metadata may only change with a moderation status transition.';
  END IF;

  RETURN NEW;
END;
$community_reply_guard$;

CREATE OR REPLACE FUNCTION v9.protect_member_community_report()
RETURNS trigger
LANGUAGE plpgsql
AS $community_report_guard$
DECLARE
  reporter_person uuid;
  member_person uuid;
  membership_status text;
  member_valid_from date;
  member_valid_until date;
  target_membership uuid;
  target_status text;
  target_author uuid;
  topic_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Community reports are retained for moderation and audit.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'open' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL THEN
      RAISE EXCEPTION 'New community reports must enter the review queue as open.';
    END IF;

    SELECT membership.person_id, membership.status, membership.valid_from, membership.valid_until
    INTO member_person, membership_status, member_valid_from, member_valid_until
    FROM v9.memberships AS membership
    INNER JOIN v9.people AS person
      ON person.id = membership.person_id
      AND person.status = 'active'
    WHERE membership.id = NEW.reporter_membership_id
      AND membership.organization_id = NEW.organization_id;

    SELECT account.person_id
    INTO reporter_person
    FROM v9.user_accounts AS account
    WHERE account.id = NEW.reporter_user_id
      AND account.status = 'active';

    IF reporter_person IS NULL
      OR reporter_person IS DISTINCT FROM member_person
      OR membership_status IS DISTINCT FROM 'active'
      OR (member_valid_from IS NOT NULL AND member_valid_from > current_date)
      OR (member_valid_until IS NOT NULL AND member_valid_until < current_date)
    THEN
      RAISE EXCEPTION 'Only a currently active member may report community content.';
    END IF;

    IF NEW.topic_id IS NOT NULL THEN
      SELECT topic.membership_id, topic.status, topic.author_user_id
      INTO target_membership, target_status, target_author
      FROM v9.member_community_topics AS topic
      WHERE topic.id = NEW.topic_id
        AND topic.organization_id = NEW.organization_id;
      IF target_status IS DISTINCT FROM 'published'
        OR target_membership = NEW.reporter_membership_id
        OR target_author IS NOT DISTINCT FROM NEW.reporter_user_id
        OR target_author IS NOT DISTINCT FROM NEW.reporter_user_id
      THEN
        RAISE EXCEPTION 'A member may report published content from another member only.';
      END IF;
    ELSE
      SELECT reply.membership_id, reply.status, reply.author_user_id, topic.status
      INTO target_membership, target_status, target_author, topic_status
      FROM v9.member_community_replies AS reply
      INNER JOIN v9.member_community_topics AS topic
        ON topic.id = reply.topic_id
        AND topic.organization_id = reply.organization_id
      WHERE reply.id = NEW.reply_id
        AND reply.organization_id = NEW.organization_id;
      IF target_status IS DISTINCT FROM 'published'
        OR topic_status IS DISTINCT FROM 'published'
        OR target_membership = NEW.reporter_membership_id
      THEN
        RAISE EXCEPTION 'A member may report published content from another member only.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.reporter_membership_id IS DISTINCT FROM OLD.reporter_membership_id
    OR NEW.reporter_user_id IS DISTINCT FROM OLD.reporter_user_id
    OR NEW.topic_id IS DISTINCT FROM OLD.topic_id
    OR NEW.reply_id IS DISTINCT FROM OLD.reply_id
    OR NEW.reason IS DISTINCT FROM OLD.reason
    OR NEW.details IS DISTINCT FROM OLD.details
  THEN
    RAISE EXCEPTION 'Community report details are immutable after submission.';
  END IF;

  IF OLD.status <> 'open'
    OR NEW.status NOT IN ('resolved','dismissed')
    OR NEW.reviewed_by IS NULL
    OR NEW.reviewed_at IS NULL
    OR NEW.reviewed_by = OLD.reporter_user_id
  THEN
    RAISE EXCEPTION 'Only open community reports can be resolved or dismissed by a moderator.';
  END IF;

  RETURN NEW;
END;
$community_report_guard$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0030_member_community_moderation_separation.sql', 'sha256:v9-member-community-moderation-separation-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0031_business_order_payment_receipts.sql ====
-- Controlled payment receipts for fulfilled business/POS orders.
-- Receipts represent money physically received; they do not post to the general ledger.
-- A Treasurer must link an already-posted sale journal that matches the receipt exactly.

CREATE SEQUENCE IF NOT EXISTS v9.business_payment_reference_seq;

CREATE TABLE IF NOT EXISTS v9.business_order_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  field_key text NOT NULL DEFAULT 'usaha' CHECK (field_key = 'usaha'),
  reference_no text NOT NULL UNIQUE DEFAULT (
    'BYR-' || to_char(current_date, 'YYYY') || '-' ||
    lpad(nextval('v9.business_payment_reference_seq')::text, 6, '0')
  ),
  order_id uuid NOT NULL,
  cash_account_id uuid NOT NULL,
  payment_date date NOT NULL DEFAULT current_date,
  amount numeric(18,2) NOT NULL,
  payment_reference text,
  note text,
  received_by uuid NOT NULL REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  finance_journal_id uuid UNIQUE,
  linked_by uuid REFERENCES v9.user_accounts(id) ON DELETE RESTRICT,
  linked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, organization_id, field_key),
  FOREIGN KEY (order_id, organization_id, field_key)
    REFERENCES v9.business_orders(id, organization_id, field_key) ON DELETE RESTRICT,
  FOREIGN KEY (cash_account_id, organization_id)
    REFERENCES v9.finance_cash_accounts(id, organization_id) ON DELETE RESTRICT,
  FOREIGN KEY (finance_journal_id, organization_id)
    REFERENCES v9.finance_journals(id, organization_id) ON DELETE RESTRICT,
  CHECK (amount > 0),
  CHECK (payment_reference IS NULL OR length(btrim(payment_reference)) <= 160),
  CHECK (note IS NULL OR length(note) <= 1000),
  CHECK (
    (finance_journal_id IS NULL AND linked_by IS NULL AND linked_at IS NULL)
    OR (finance_journal_id IS NOT NULL AND linked_by IS NOT NULL AND linked_at IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS business_order_payments_org_order_date_idx
  ON v9.business_order_payments (organization_id, order_id, payment_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS business_order_payments_org_linked_date_idx
  ON v9.business_order_payments (organization_id, finance_journal_id, payment_date DESC);

CREATE OR REPLACE FUNCTION v9.protect_business_order_payment()
RETURNS trigger
LANGUAGE plpgsql
AS $business_payment_guard$
DECLARE
  order_status text;
  order_total numeric(18,2);
  paid_total numeric(18,2);
  cash_status text;
  cash_currency text;
  cash_ledger_account uuid;
  journal_status text;
  journal_source text;
  journal_reference text;
  journal_total_debit numeric(18,2);
  journal_total_credit numeric(18,2);
  linked_cash_debit numeric(18,2);
  linked_cash_credit numeric(18,2);
  all_cash_debit numeric(18,2);
  all_cash_credit numeric(18,2);
  noncash_credit numeric(18,2);
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Business payment receipts are retained for audit and cannot be deleted.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.finance_journal_id IS NOT NULL OR NEW.linked_by IS NOT NULL OR NEW.linked_at IS NOT NULL THEN
      RAISE EXCEPTION 'A new payment receipt cannot be considered posted before a Treasurer links a journal.';
    END IF;

    SELECT order_row.status, order_row.total_amount
    INTO order_status, order_total
    FROM v9.business_orders AS order_row
    WHERE order_row.id = NEW.order_id
      AND order_row.organization_id = NEW.organization_id
      AND order_row.field_key = NEW.field_key
    FOR UPDATE;

    IF order_status IS DISTINCT FROM 'fulfilled' THEN
      RAISE EXCEPTION 'Payment can only be recorded for a fulfilled order.';
    END IF;

    SELECT cash_account.status, cash_account.currency_code, cash_account.ledger_account_id
    INTO cash_status, cash_currency, cash_ledger_account
    FROM v9.finance_cash_accounts AS cash_account
    WHERE cash_account.id = NEW.cash_account_id
      AND cash_account.organization_id = NEW.organization_id;

    IF cash_status IS DISTINCT FROM 'active'
      OR cash_currency IS DISTINCT FROM 'IDR'
      OR cash_ledger_account IS NULL
    THEN
      RAISE EXCEPTION 'Payment must use an active IDR cash, bank or e-wallet register.';
    END IF;

    SELECT COALESCE(sum(payment.amount), 0)::numeric(18,2)
    INTO paid_total
    FROM v9.business_order_payments AS payment
    WHERE payment.organization_id = NEW.organization_id
      AND payment.order_id = NEW.order_id;

    IF paid_total + NEW.amount > order_total THEN
      RAISE EXCEPTION 'Total received payment cannot exceed the order total.';
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.field_key IS DISTINCT FROM OLD.field_key
    OR NEW.reference_no IS DISTINCT FROM OLD.reference_no
    OR NEW.order_id IS DISTINCT FROM OLD.order_id
    OR NEW.cash_account_id IS DISTINCT FROM OLD.cash_account_id
    OR NEW.payment_date IS DISTINCT FROM OLD.payment_date
    OR NEW.amount IS DISTINCT FROM OLD.amount
    OR NEW.payment_reference IS DISTINCT FROM OLD.payment_reference
    OR NEW.note IS DISTINCT FROM OLD.note
    OR NEW.received_by IS DISTINCT FROM OLD.received_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Payment receipt details are immutable after recording.';
  END IF;

  IF OLD.finance_journal_id IS NOT NULL
    OR NEW.finance_journal_id IS NULL
    OR NEW.linked_by IS NULL
    OR NEW.linked_at IS NULL
  THEN
    RAISE EXCEPTION 'A payment receipt may be linked once to a posted journal and cannot be unlinked.';
  END IF;

  SELECT cash_account.ledger_account_id
  INTO cash_ledger_account
  FROM v9.finance_cash_accounts AS cash_account
  WHERE cash_account.id = NEW.cash_account_id
    AND cash_account.organization_id = NEW.organization_id
    AND cash_account.status IN ('active','inactive')
    AND cash_account.currency_code = 'IDR';

  IF cash_ledger_account IS NULL THEN
    RAISE EXCEPTION 'The payment receipt cash/bank register mapping cannot be found.';
  END IF;

  SELECT
    journal.status,
    journal.source_type,
    journal.source_reference,
    journal.total_debit,
    journal.total_credit,
    COALESCE(sum(line.debit) FILTER (WHERE line.account_id = cash_ledger_account), 0)::numeric(18,2),
    COALESCE(sum(line.credit) FILTER (WHERE line.account_id = cash_ledger_account), 0)::numeric(18,2),
    COALESCE(sum(line.debit) FILTER (WHERE EXISTS (
      SELECT 1 FROM v9.finance_cash_accounts AS any_cash
      WHERE any_cash.organization_id = line.organization_id
        AND any_cash.ledger_account_id = line.account_id
    )), 0)::numeric(18,2),
    COALESCE(sum(line.credit) FILTER (WHERE EXISTS (
      SELECT 1 FROM v9.finance_cash_accounts AS any_cash
      WHERE any_cash.organization_id = line.organization_id
        AND any_cash.ledger_account_id = line.account_id
    )), 0)::numeric(18,2),
    COALESCE(sum(line.credit) FILTER (WHERE NOT EXISTS (
      SELECT 1 FROM v9.finance_cash_accounts AS any_cash
      WHERE any_cash.organization_id = line.organization_id
        AND any_cash.ledger_account_id = line.account_id
    )), 0)::numeric(18,2)
  INTO
    journal_status, journal_source, journal_reference,
    journal_total_debit, journal_total_credit,
    linked_cash_debit, linked_cash_credit,
    all_cash_debit, all_cash_credit, noncash_credit
  FROM v9.finance_journals AS journal
  INNER JOIN v9.finance_journal_lines AS line
    ON line.journal_id = journal.id
    AND line.organization_id = journal.organization_id
  WHERE journal.id = NEW.finance_journal_id
    AND journal.organization_id = NEW.organization_id
  GROUP BY journal.id;

  IF journal_status IS DISTINCT FROM 'posted'
    OR journal_source IS DISTINCT FROM 'sale'
    OR journal_reference IS DISTINCT FROM NEW.reference_no
    OR journal_total_debit IS DISTINCT FROM NEW.amount
    OR journal_total_credit IS DISTINCT FROM NEW.amount
    OR linked_cash_debit IS DISTINCT FROM NEW.amount
    OR linked_cash_credit <> 0
    OR all_cash_debit IS DISTINCT FROM NEW.amount
    OR all_cash_credit <> 0
    OR noncash_credit IS DISTINCT FROM NEW.amount
  THEN
    RAISE EXCEPTION 'Link only a posted sale journal whose exact debit matches this receipt and the selected cash/bank register.';
  END IF;

  RETURN NEW;
END;
$business_payment_guard$;

DROP TRIGGER IF EXISTS business_order_payments_guard
  ON v9.business_order_payments;

CREATE TRIGGER business_order_payments_guard
BEFORE INSERT OR UPDATE OR DELETE ON v9.business_order_payments
FOR EACH ROW EXECUTE FUNCTION v9.protect_business_order_payment();

GRANT SELECT, INSERT, UPDATE ON TABLE v9.business_order_payments TO v9_app;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0031_business_order_payment_receipts.sql', 'sha256:v9-business-order-payment-receipts-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0031_member_community_reply_self_report_guard.sql ====
-- Close the multi-membership self-report edge case for both topic and reply reports.
-- 0030 was already applied and remains immutable.
CREATE OR REPLACE FUNCTION v9.protect_member_community_report()
RETURNS trigger
LANGUAGE plpgsql
AS $community_report_guard$
DECLARE
  reporter_person uuid;
  member_person uuid;
  membership_status text;
  member_valid_from date;
  member_valid_until date;
  target_membership uuid;
  target_status text;
  target_author uuid;
  topic_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Community reports are retained for moderation and audit.';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'open' OR NEW.reviewed_by IS NOT NULL OR NEW.reviewed_at IS NOT NULL THEN
      RAISE EXCEPTION 'New community reports must enter the review queue as open.';
    END IF;

    SELECT membership.person_id, membership.status, membership.valid_from, membership.valid_until
    INTO member_person, membership_status, member_valid_from, member_valid_until
    FROM v9.memberships AS membership
    INNER JOIN v9.people AS person
      ON person.id = membership.person_id
      AND person.status = 'active'
    WHERE membership.id = NEW.reporter_membership_id
      AND membership.organization_id = NEW.organization_id;

    SELECT account.person_id
    INTO reporter_person
    FROM v9.user_accounts AS account
    WHERE account.id = NEW.reporter_user_id
      AND account.status = 'active';

    IF reporter_person IS NULL
      OR reporter_person IS DISTINCT FROM member_person
      OR membership_status IS DISTINCT FROM 'active'
      OR (member_valid_from IS NOT NULL AND member_valid_from > current_date)
      OR (member_valid_until IS NOT NULL AND member_valid_until < current_date)
    THEN
      RAISE EXCEPTION 'Only a currently active member may report community content.';
    END IF;

    IF NEW.topic_id IS NOT NULL THEN
      SELECT topic.membership_id, topic.status, topic.author_user_id
      INTO target_membership, target_status, target_author
      FROM v9.member_community_topics AS topic
      WHERE topic.id = NEW.topic_id
        AND topic.organization_id = NEW.organization_id;
      IF target_status IS DISTINCT FROM 'published'
        OR target_membership = NEW.reporter_membership_id
        OR target_author IS NOT DISTINCT FROM NEW.reporter_user_id
      THEN
        RAISE EXCEPTION 'A member may report published content from another member only.';
      END IF;
    ELSE
      SELECT reply.membership_id, reply.status, reply.author_user_id, topic.status
      INTO target_membership, target_status, target_author, topic_status
      FROM v9.member_community_replies AS reply
      INNER JOIN v9.member_community_topics AS topic
        ON topic.id = reply.topic_id
        AND topic.organization_id = reply.organization_id
      WHERE reply.id = NEW.reply_id
        AND reply.organization_id = NEW.organization_id;
      IF target_status IS DISTINCT FROM 'published'
        OR topic_status IS DISTINCT FROM 'published'
        OR target_membership = NEW.reporter_membership_id
        OR target_author IS NOT DISTINCT FROM NEW.reporter_user_id
      THEN
        RAISE EXCEPTION 'A member may report published content from another member only.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.reporter_membership_id IS DISTINCT FROM OLD.reporter_membership_id
    OR NEW.reporter_user_id IS DISTINCT FROM OLD.reporter_user_id
    OR NEW.topic_id IS DISTINCT FROM OLD.topic_id
    OR NEW.reply_id IS DISTINCT FROM OLD.reply_id
    OR NEW.reason IS DISTINCT FROM OLD.reason
    OR NEW.details IS DISTINCT FROM OLD.details
  THEN
    RAISE EXCEPTION 'Community report details are immutable after submission.';
  END IF;

  IF OLD.status <> 'open'
    OR NEW.status NOT IN ('resolved','dismissed')
    OR NEW.reviewed_by IS NULL
    OR NEW.reviewed_at IS NULL
    OR NEW.reviewed_by = OLD.reporter_user_id
  THEN
    RAISE EXCEPTION 'Only open community reports can be resolved or dismissed by a moderator.';
  END IF;

  RETURN NEW;
END;
$community_report_guard$;

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0031_member_community_reply_self_report_guard.sql', 'sha256:v9-member-community-reply-self-report-guard-20261125')
ON CONFLICT (name) DO NOTHING;
-- ==== 0032_business_order_payment_idempotency.sql ====
-- Add request idempotency to prevent duplicate cashier receipts on form resubmission.
ALTER TABLE v9.business_order_payments
  ADD COLUMN IF NOT EXISTS idempotency_key uuid NOT NULL DEFAULT gen_random_uuid();

CREATE UNIQUE INDEX IF NOT EXISTS business_order_payments_org_idempotency_key
  ON v9.business_order_payments (organization_id, idempotency_key);

INSERT INTO v9.schema_migrations (name, checksum)
VALUES ('0032_business_order_payment_idempotency.sql', 'sha256:v9-business-order-payment-idempotency-20261125')
ON CONFLICT (name) DO NOTHING;
