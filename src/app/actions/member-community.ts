"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getV9Sql, rowsFromResult } from "@/lib/db";
import { can, requireIdentity } from "@/lib/session";

interface MutationRow {
  id: string;
}

function communityPath(result: string, toPublic = false): string {
  return `${toPublic ? "/komunitas" : "/app/anggota/komunitas"}?result=${encodeURIComponent(result)}`;
}

function wantsPublicReturn(formData: FormData): boolean {
  return String(formData.get("return_to") ?? "").trim() === "public";
}

const TOPIC_KINDS = new Set(["diskusi", "pengetahuan", "kolaborasi"]);

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function normalizeBody(value: string): string {
  return value.replace(/\r\n?/g, "\n").trim();
}

function safeErrorType(reason: unknown): string {
  return reason instanceof Error && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason.name)
    ? reason.name
    : "UnknownError";
}

function auditError(area: string, reason: unknown): void {
  console.warn(`[${area}] Mutation failed`, safeErrorType(reason));
}

export async function createMemberCommunityTopic(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const title = normalize(String(formData.get("title") ?? ""));
  const body = normalizeBody(String(formData.get("body") ?? ""));
  const kindRaw = String(formData.get("kind") ?? "").trim();
  const kind = TOPIC_KINDS.has(kindRaw) ? kindRaw : "diskusi";
  const toPublic = wantsPublicReturn(formData);

  if (title.length < 5 || title.length > 180 || body.length < 10 || body.length > 5000) {
    redirect(communityPath("topic-invalid", toPublic));
  }

  let created: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH author_membership AS MATERIALIZED (
        SELECT membership.id
        FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person
          ON person.id = account.person_id
          AND person.status = 'active'
        LEFT JOIN v9.memberships AS membership
          ON membership.person_id = account.person_id
          AND membership.organization_id = ${identity.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= current_date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= current_date)
        WHERE account.id = ${identity.userId}
          AND account.status = 'active'
        ORDER BY (membership.id IS NULL), membership.created_at DESC
        LIMIT 1
      ),
      community_lock AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(${identity.organizationId}::text || ':community:' || ${identity.userId}::text, 0)
        ) AS locked
      ),
      recent AS MATERIALIZED (
        SELECT count(*)::int AS recent_count
        FROM v9.member_community_topics AS topic
        WHERE topic.organization_id = ${identity.organizationId}
          AND topic.author_user_id = ${identity.userId}
          AND topic.created_at > now() - interval '1 hour'
      ),
      inserted AS (
        INSERT INTO v9.member_community_topics (
          organization_id, membership_id, author_user_id, updated_by,
          title, body, kind, status
        )
        SELECT
          ${identity.organizationId}, membership.id, ${identity.userId}, ${identity.userId},
          ${title}, ${body}, ${kind}, 'pending'
        FROM author_membership AS membership
        CROSS JOIN community_lock
        CROSS JOIN recent
        WHERE recent.recent_count < 3
        RETURNING id, organization_id, title, status, membership_id, kind
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id, ${identity.userId}, 'member_community_topic.created',
          'member_community_topic', id::text,
          jsonb_build_object('title', title, 'status', status, 'membership_id', membership_id, 'kind', kind)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;
    created = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    auditError("member-community-topic-create", reason);
    redirect(communityPath("topic-blocked", toPublic));
  }

  if (!created) redirect(communityPath("topic-rate-or-membership-blocked", toPublic));
  revalidatePath("/app/anggota/komunitas");
  revalidatePath("/komunitas");
  redirect(communityPath("topic-submitted", toPublic));
}

export async function createMemberCommunityReply(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const topicId = String(formData.get("topic_id") ?? "").trim();
  const body = normalizeBody(String(formData.get("body") ?? ""));
  const toPublic = wantsPublicReturn(formData);

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(topicId)
    || body.length < 2 || body.length > 2500) {
    redirect(communityPath("reply-invalid", toPublic));
  }

  let created: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH author_membership AS MATERIALIZED (
        SELECT membership.id
        FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person
          ON person.id = account.person_id
          AND person.status = 'active'
        LEFT JOIN v9.memberships AS membership
          ON membership.person_id = account.person_id
          AND membership.organization_id = ${identity.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= current_date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= current_date)
        WHERE account.id = ${identity.userId}
          AND account.status = 'active'
        ORDER BY (membership.id IS NULL), membership.created_at DESC
        LIMIT 1
      ),
      community_lock AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(${identity.organizationId}::text || ':community:' || ${identity.userId}::text, 0)
        ) AS locked
      ),
      recent AS MATERIALIZED (
        SELECT count(*)::int AS recent_count
        FROM v9.member_community_replies AS reply
        WHERE reply.organization_id = ${identity.organizationId}
          AND reply.author_user_id = ${identity.userId}
          AND reply.created_at > now() - interval '1 hour'
      ),
      inserted AS (
        INSERT INTO v9.member_community_replies (
          organization_id, topic_id, membership_id, author_user_id, updated_by,
          body, status
        )
        SELECT
          ${identity.organizationId}, ${topicId}::uuid, membership.id,
          ${identity.userId}, ${identity.userId}, ${body}, 'pending'
        FROM author_membership AS membership
        CROSS JOIN community_lock
        CROSS JOIN recent
        WHERE recent.recent_count < 10
          AND EXISTS (
            SELECT 1
            FROM v9.member_community_topics AS topic
            WHERE topic.id = ${topicId}::uuid
              AND topic.organization_id = ${identity.organizationId}
              AND topic.status = 'published'
          )
        RETURNING id, organization_id, topic_id, body, status, membership_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id, ${identity.userId}, 'member_community_reply.created',
          'member_community_reply', id::text,
          jsonb_build_object('topic_id', topic_id, 'status', status, 'membership_id', membership_id)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `;
    created = rowsFromResult<MutationRow>(result)[0];
  } catch (reason) {
    auditError("member-community-reply-create", reason);
    redirect(communityPath("reply-blocked", toPublic));
  }

  if (!created) redirect(communityPath("reply-rate-or-topic-blocked", toPublic));
  revalidatePath("/app/anggota/komunitas");
  revalidatePath("/komunitas");
  redirect(communityPath("reply-submitted", toPublic));
}

export async function reportMemberCommunityContent(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const targetType = String(formData.get("target_type") ?? "").trim();
  const targetId = String(formData.get("target_id") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const details = normalizeBody(String(formData.get("details") ?? ""));

  if (
    !["topic","reply"].includes(targetType) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId) ||
    !["spam","harassment","personal_data","misinformation","other"].includes(reason) ||
    details.length > 1500
  ) redirect(communityPath("report-invalid"));

  let created: MutationRow | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH author_membership AS MATERIALIZED (
        SELECT membership.id
        FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person
          ON person.id = account.person_id
          AND person.status = 'active'
        LEFT JOIN v9.memberships AS membership
          ON membership.person_id = account.person_id
          AND membership.organization_id = ${identity.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= current_date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= current_date)
        WHERE account.id = ${identity.userId}
          AND account.status = 'active'
        ORDER BY (membership.id IS NULL), membership.created_at DESC
        LIMIT 1
      ),
      inserted AS (
        INSERT INTO v9.member_community_reports (
          organization_id, reporter_membership_id, reporter_user_id,
          topic_id, reply_id, reason, details, status
        )
        SELECT
          ${identity.organizationId}, membership.id, ${identity.userId},
          CASE WHEN ${targetType} = 'topic' THEN ${targetId}::uuid ELSE NULL::uuid END,
          CASE WHEN ${targetType} = 'reply' THEN ${targetId}::uuid ELSE NULL::uuid END,
          ${reason}, NULLIF(${details}, ''), 'open'
        FROM author_membership AS membership
        RETURNING id, organization_id, topic_id, reply_id, reason, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${identity.userId}, 'member_community_report.created',
          'member_community_report', id::text,
          jsonb_build_object('topic_id', topic_id, 'reply_id', reply_id, 'reason', reason, 'status', status)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `;
    created = rowsFromResult<MutationRow>(result)[0];
  } catch (reasonError) {
    auditError("member-community-report-create", reasonError);
    const message = reasonError instanceof Error ? reasonError.message.toLowerCase() : "";
    if (message.includes("member_community_topic_report_once_idx")
      || message.includes("member_community_reply_report_once_idx")) {
      redirect(communityPath("report-duplicate"));
    }
    redirect(communityPath("report-blocked"));
  }

  if (!created) redirect(communityPath("report-membership-blocked"));
  revalidatePath("/app/anggota/komunitas");
  redirect(communityPath("report-submitted"));
}

export async function moderateMemberCommunityTopic(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "member:community:moderate")) redirect("/app");

  const topicId = String(formData.get("topic_id") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const note = normalizeBody(String(formData.get("moderation_note") ?? ""));

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(topicId) ||
    !["published","rejected","hidden"].includes(decision) ||
    (["rejected","hidden"].includes(decision) && note.length < 3) ||
    note.length > 1000
  ) redirect(communityPath("moderation-invalid"));

  let changed = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH before_row AS MATERIALIZED (
        SELECT topic.id, topic.status, topic.title
        FROM v9.member_community_topics AS topic
        WHERE topic.id = ${topicId}
          AND topic.organization_id = ${identity.organizationId}
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.member_community_topics AS topic
        SET status = ${decision},
          moderated_by = ${identity.userId},
          moderated_at = now(),
          moderation_note = NULLIF(${note}, ''),
          updated_by = ${identity.userId},
          updated_at = now()
        FROM before_row
        WHERE topic.id = before_row.id
          AND topic.status IN ('pending','published','hidden')
        RETURNING topic.id, topic.organization_id, topic.status, topic.title
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT updated.organization_id, ${identity.userId},
          'member_community_topic.' || updated.status,
          'member_community_topic', updated.id::text,
          jsonb_build_object('status', before_row.status, 'title', before_row.title),
          jsonb_build_object('status', updated.status, 'title', updated.title, 'moderation_note', ${note}::text)
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;
    changed = rowsFromResult<MutationRow>(result).length === 1;
  } catch (reason) {
    auditError("member-community-topic-moderate", reason);
    redirect(communityPath("topic-moderation-blocked"));
  }

  if (!changed) redirect(communityPath("topic-moderation-stale"));
  revalidatePath("/app/anggota/komunitas");
  redirect(communityPath("moderation-saved"));
}

export async function moderateMemberCommunityReply(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "member:community:moderate")) redirect("/app");

  const replyId = String(formData.get("reply_id") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const note = normalizeBody(String(formData.get("moderation_note") ?? ""));

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(replyId) ||
    !["published","rejected","hidden"].includes(decision) ||
    (["rejected","hidden"].includes(decision) && note.length < 3) ||
    note.length > 1000
  ) redirect(communityPath("moderation-invalid"));

  let changed = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH before_row AS MATERIALIZED (
        SELECT reply.id, reply.status, reply.topic_id
        FROM v9.member_community_replies AS reply
        WHERE reply.id = ${replyId}
          AND reply.organization_id = ${identity.organizationId}
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.member_community_replies AS reply
        SET status = ${decision},
          moderated_by = ${identity.userId},
          moderated_at = now(),
          moderation_note = NULLIF(${note}, ''),
          updated_by = ${identity.userId},
          updated_at = now()
        FROM before_row
        WHERE reply.id = before_row.id
          AND reply.status IN ('pending','published','hidden')
        RETURNING reply.id, reply.organization_id, reply.status, reply.topic_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT updated.organization_id, ${identity.userId},
          'member_community_reply.' || updated.status,
          'member_community_reply', updated.id::text,
          jsonb_build_object('status', before_row.status, 'topic_id', before_row.topic_id),
          jsonb_build_object('status', updated.status, 'topic_id', updated.topic_id, 'moderation_note', ${note}::text)
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;
    changed = rowsFromResult<MutationRow>(result).length === 1;
  } catch (reason) {
    auditError("member-community-reply-moderate", reason);
    redirect(communityPath("reply-moderation-blocked"));
  }

  if (!changed) redirect(communityPath("reply-moderation-stale"));
  revalidatePath("/app/anggota/komunitas");
  redirect(communityPath("moderation-saved"));
}

export async function resolveMemberCommunityReport(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  if (!can(identity, "member:community:moderate")) redirect("/app");

  const reportId = String(formData.get("report_id") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const note = normalizeBody(String(formData.get("review_note") ?? ""));

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reportId) ||
    !["resolved","dismissed"].includes(decision) ||
    note.length > 1000
  ) redirect(communityPath("report-review-invalid"));

  let changed = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH before_row AS MATERIALIZED (
        SELECT report.id, report.status, report.reason
        FROM v9.member_community_reports AS report
        WHERE report.id = ${reportId}
          AND report.organization_id = ${identity.organizationId}
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.member_community_reports AS report
        SET status = ${decision},
          reviewed_by = ${identity.userId},
          reviewed_at = now(),
          review_note = NULLIF(${note}, '')
        FROM before_row
        WHERE report.id = before_row.id
          AND report.status = 'open'
        RETURNING report.id, report.organization_id, report.status, report.reason
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT updated.organization_id, ${identity.userId},
          'member_community_report.' || updated.status,
          'member_community_report', updated.id::text,
          jsonb_build_object('status', before_row.status, 'reason', before_row.reason),
          jsonb_build_object('status', updated.status, 'reason', updated.reason, 'review_note', ${note}::text)
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;
    changed = rowsFromResult<MutationRow>(result).length === 1;
  } catch (reason) {
    auditError("member-community-report-review", reason);
    redirect(communityPath("report-review-blocked"));
  }

  if (!changed) redirect(communityPath("report-review-stale"));
  revalidatePath("/app/anggota/komunitas");
  redirect(communityPath("report-review-saved"));
}


export async function updateOwnCommunityTopic(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const topicId = String(formData.get("topic_id") ?? "").trim();
  const title = normalize(String(formData.get("title") ?? ""));
  const body = normalizeBody(String(formData.get("body") ?? ""));

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(topicId) ||
    title.length < 5 || title.length > 180 ||
    body.length < 10 || body.length > 5000
  ) redirect(communityPath("topic-invalid"));

  let changed = false;
  let resubmitted = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH before_row AS MATERIALIZED (
        SELECT topic.id, topic.organization_id, topic.title, topic.body, topic.status, topic.moderation_note
        FROM v9.member_community_topics AS topic
        WHERE topic.id = ${topicId}
          AND topic.organization_id = ${identity.organizationId}
          AND topic.author_user_id = ${identity.userId}
          AND topic.status IN ('pending','rejected')
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.member_community_topics AS topic
        SET title = ${title},
          body = ${body},
          status = CASE WHEN before_row.status = 'rejected' THEN 'pending' ELSE topic.status END,
          moderated_by = CASE WHEN before_row.status = 'rejected' THEN NULL ELSE topic.moderated_by END,
          moderated_at = CASE WHEN before_row.status = 'rejected' THEN NULL ELSE topic.moderated_at END,
          moderation_note = CASE WHEN before_row.status = 'rejected' THEN NULL ELSE topic.moderation_note END,
          updated_by = ${identity.userId},
          updated_at = now()
        FROM before_row
        WHERE topic.id = before_row.id
        RETURNING topic.id, topic.organization_id, topic.title, topic.body, topic.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT
          updated.organization_id, ${identity.userId},
          CASE WHEN before_row.status = 'rejected' THEN 'member_community_topic.resubmitted' ELSE 'member_community_topic.edited' END,
          'member_community_topic', updated.id::text,
          jsonb_build_object('title', before_row.title, 'body', before_row.body, 'status', before_row.status, 'moderation_note', before_row.moderation_note),
          jsonb_build_object('title', updated.title, 'body', updated.body, 'status', updated.status)
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id, (before_row.status = 'rejected') AS resubmitted
      FROM updated INNER JOIN before_row ON before_row.id = updated.id
      INNER JOIN audit ON true
    `;
    const row = rowsFromResult<{ id: string; resubmitted: boolean }>(result)[0];
    changed = Boolean(row);
    resubmitted = row?.resubmitted === true;
  } catch (reason) {
    auditError("member-community-topic-update", reason);
    redirect(communityPath("topic-update-blocked"));
  }

  if (!changed) redirect(communityPath("topic-update-stale"));
  revalidatePath("/app/anggota/komunitas");
  redirect(communityPath(resubmitted ? "topic-resubmitted" : "topic-updated"));
}

export async function withdrawOwnCommunityTopic(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const topicId = String(formData.get("topic_id") ?? "").trim();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(topicId)) {
    redirect(communityPath("topic-withdraw-blocked"));
  }

  let changed = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH before_row AS MATERIALIZED (
        SELECT topic.id, topic.organization_id, topic.status, topic.title
        FROM v9.member_community_topics AS topic
        WHERE topic.id = ${topicId}
          AND topic.organization_id = ${identity.organizationId}
          AND topic.author_user_id = ${identity.userId}
          AND topic.status = 'pending'
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.member_community_topics AS topic
        SET status = 'withdrawn',
          updated_by = ${identity.userId},
          updated_at = now()
        FROM before_row
        WHERE topic.id = before_row.id
        RETURNING topic.id, topic.organization_id, topic.status, topic.title
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT updated.organization_id, ${identity.userId},
          'member_community_topic.withdrawn', 'member_community_topic', updated.id::text,
          jsonb_build_object('status', before_row.status, 'title', before_row.title),
          jsonb_build_object('status', updated.status, 'title', updated.title)
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;
    changed = rowsFromResult<MutationRow>(result).length === 1;
  } catch (reason) {
    auditError("member-community-topic-withdraw", reason);
    redirect(communityPath("topic-withdraw-blocked"));
  }

  if (!changed) redirect(communityPath("topic-withdraw-stale"));
  revalidatePath("/app/anggota/komunitas");
  redirect(communityPath("topic-withdrawn"));
}

export async function updateOwnCommunityReply(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const replyId = String(formData.get("reply_id") ?? "").trim();
  const body = normalizeBody(String(formData.get("body") ?? ""));

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(replyId) ||
    body.length < 2 || body.length > 2500
  ) redirect(communityPath("reply-invalid"));

  let changed = false;
  let resubmitted = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH before_row AS MATERIALIZED (
        SELECT reply.id, reply.organization_id, reply.body, reply.status, reply.moderation_note
        FROM v9.member_community_replies AS reply
        WHERE reply.id = ${replyId}
          AND reply.organization_id = ${identity.organizationId}
          AND reply.author_user_id = ${identity.userId}
          AND reply.status IN ('pending','rejected')
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.member_community_replies AS reply
        SET body = ${body},
          status = CASE WHEN before_row.status = 'rejected' THEN 'pending' ELSE reply.status END,
          moderated_by = CASE WHEN before_row.status = 'rejected' THEN NULL ELSE reply.moderated_by END,
          moderated_at = CASE WHEN before_row.status = 'rejected' THEN NULL ELSE reply.moderated_at END,
          moderation_note = CASE WHEN before_row.status = 'rejected' THEN NULL ELSE reply.moderation_note END,
          updated_by = ${identity.userId},
          updated_at = now()
        FROM before_row
        WHERE reply.id = before_row.id
        RETURNING reply.id, reply.organization_id, reply.body, reply.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT updated.organization_id, ${identity.userId},
          CASE WHEN before_row.status = 'rejected' THEN 'member_community_reply.resubmitted' ELSE 'member_community_reply.edited' END,
          'member_community_reply', updated.id::text,
          jsonb_build_object('body', before_row.body, 'status', before_row.status, 'moderation_note', before_row.moderation_note),
          jsonb_build_object('body', updated.body, 'status', updated.status)
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id, (before_row.status = 'rejected') AS resubmitted
      FROM updated INNER JOIN before_row ON before_row.id = updated.id
      INNER JOIN audit ON true
    `;
    const row = rowsFromResult<{ id: string; resubmitted: boolean }>(result)[0];
    changed = Boolean(row);
    resubmitted = row?.resubmitted === true;
  } catch (reason) {
    auditError("member-community-reply-update", reason);
    redirect(communityPath("reply-update-blocked"));
  }

  if (!changed) redirect(communityPath("reply-update-stale"));
  revalidatePath("/app/anggota/komunitas");
  redirect(communityPath(resubmitted ? "reply-resubmitted" : "reply-updated"));
}

export async function withdrawOwnCommunityReply(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const replyId = String(formData.get("reply_id") ?? "").trim();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(replyId)) {
    redirect(communityPath("reply-withdraw-blocked"));
  }

  let changed = false;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH before_row AS MATERIALIZED (
        SELECT reply.id, reply.organization_id, reply.status, reply.topic_id
        FROM v9.member_community_replies AS reply
        WHERE reply.id = ${replyId}
          AND reply.organization_id = ${identity.organizationId}
          AND reply.author_user_id = ${identity.userId}
          AND reply.status = 'pending'
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.member_community_replies AS reply
        SET status = 'withdrawn',
          updated_by = ${identity.userId},
          updated_at = now()
        FROM before_row
        WHERE reply.id = before_row.id
        RETURNING reply.id, reply.organization_id, reply.status, reply.topic_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT updated.organization_id, ${identity.userId},
          'member_community_reply.withdrawn', 'member_community_reply', updated.id::text,
          jsonb_build_object('status', before_row.status, 'topic_id', before_row.topic_id),
          jsonb_build_object('status', updated.status, 'topic_id', updated.topic_id)
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;
    changed = rowsFromResult<MutationRow>(result).length === 1;
  } catch (reason) {
    auditError("member-community-reply-withdraw", reason);
    redirect(communityPath("reply-withdraw-blocked"));
  }

  if (!changed) redirect(communityPath("reply-withdraw-stale"));
  revalidatePath("/app/anggota/komunitas");
  redirect(communityPath("reply-withdrawn"));
}

/**
 * Apresiasi (tanda suka) pada topik komunitas yang sudah terbit.
 * Satu akun satu apresiasi per topik; dapat dicabut kembali (toggle).
 * Setiap akun komunitas aktif dapat mengapresiasi; membership_id hanya diisi
 * bila akun tersebut juga memiliki keanggotaan resmi yang aktif.
 */
export async function toggleMemberCommunityAppreciation(formData: FormData): Promise<void> {
  const identity = await requireIdentity();
  const topicId = String(formData.get("topic_id") ?? "").trim();
  const toPublic = wantsPublicReturn(formData);

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(topicId)) {
    redirect(communityPath("appreciation-invalid", toPublic));
  }

  let outcome: { kind: string } | undefined;
  try {
    const sql = getV9Sql();
    const result = await sql`
      WITH author_membership AS MATERIALIZED (
        SELECT membership.id
        FROM v9.user_accounts AS account
        INNER JOIN v9.people AS person
          ON person.id = account.person_id
          AND person.status = 'active'
        LEFT JOIN v9.memberships AS membership
          ON membership.person_id = account.person_id
          AND membership.organization_id = ${identity.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= current_date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= current_date)
        WHERE account.id = ${identity.userId}
          AND account.status = 'active'
        ORDER BY (membership.id IS NULL), membership.created_at DESC
        LIMIT 1
      ),
      inserted AS (
        INSERT INTO v9.member_community_appreciations (
          organization_id, topic_id, membership_id, author_user_id
        )
        SELECT
          ${identity.organizationId}, topic.id, membership.id, ${identity.userId}
        FROM author_membership AS membership
        INNER JOIN v9.member_community_topics AS topic
          ON topic.id = ${topicId}::uuid
          AND topic.organization_id = ${identity.organizationId}
          AND topic.status = 'published'
        ON CONFLICT (topic_id, author_user_id) DO NOTHING
        RETURNING id
      ),
      removed AS (
        DELETE FROM v9.member_community_appreciations AS appreciation
        WHERE appreciation.topic_id = ${topicId}::uuid
          AND appreciation.author_user_id = ${identity.userId}
          AND NOT EXISTS (SELECT 1 FROM inserted)
        RETURNING id
      ),
      audited AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          ${identity.organizationId}::uuid, ${identity.userId}::uuid, 'member_community_appreciation.added',
          'member_community_topic', ${topicId}::text,
          jsonb_build_object('topic_id', ${topicId}::text)
        FROM inserted
        UNION ALL
        SELECT
          ${identity.organizationId}::uuid, ${identity.userId}::uuid, 'member_community_appreciation.removed',
          'member_community_topic', ${topicId}::text,
          jsonb_build_object('topic_id', ${topicId}::text)
        FROM removed
        RETURNING id
      )
      SELECT 'added' AS kind FROM inserted
      UNION ALL
      SELECT 'removed' AS kind FROM removed
    `;
    outcome = rowsFromResult<{ kind: string }>(result)[0];
  } catch (reason) {
    auditError("member-community-appreciation", reason);
    redirect(communityPath("appreciation-blocked", toPublic));
  }

  if (!outcome) redirect(communityPath("appreciation-blocked", toPublic));
  revalidatePath("/komunitas");
  revalidatePath("/app/anggota/komunitas");
  redirect(communityPath(outcome.kind === "added" ? "appreciation-added" : "appreciation-removed", toPublic));
}
