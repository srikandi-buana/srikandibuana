module.exports=[88641,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529);async function g(a){let b=await (0,f.H)("field:organisasi:review"),g=String(a.get("id")??"").trim(),h=String(a.get("decision")??"").trim(),i=String(a.get("review_note")??"").trim(),j="pengurus"===a.get("return_to"),k=a=>j?`/app/pengurus/persetujuan?result=${encodeURIComponent(a)}`:`/app/bidang/organisasi/pengajuan?result=${encodeURIComponent(a)}`;/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(g)||(0,d.redirect)(k("invalid")),["under_review","approved","rejected"].includes(h)||(0,d.redirect)(k("invalid")),i.length>1e3&&(0,d.redirect)(k("invalid"));let l=(0,e.y)(),m=await l`
    WITH target AS (
      SELECT *
      FROM v9.membership_interests
      WHERE id = ${g}
        AND organization_id = ${b.organizationId}
        AND status IN ('submitted', 'under_review')
        AND EXISTS (SELECT 1 FROM v9.organizations WHERE id = ${b.organizationId} AND status = 'active')
      FOR UPDATE
    ),
    organization AS (
      SELECT id
      FROM v9.organizations
      WHERE id = ${b.organizationId}
        AND status = 'active'
      LIMIT 1
    ),
    matched_person AS (
      SELECT
        target.id AS interest_id,
        target.applicant_name,
        target.phone,
        target.address,
        target.email,
        target.email_verified_at,
        matched.id AS person_id
      FROM target
      LEFT JOIN LATERAL (
        SELECT person.id
        FROM v9.people AS person
        WHERE lower(person.full_name) = lower(target.applicant_name)
          AND person.phone = target.phone
          AND EXISTS (SELECT 1 FROM v9.memberships WHERE person_id = person.id AND organization_id = ${b.organizationId})
        ORDER BY person.created_at DESC
        LIMIT 1
      ) AS matched ON true
    ),
    inserted_person AS (
      INSERT INTO v9.people (full_name, phone, address, email, email_verified_at, status)
      SELECT applicant_name, phone, address, email, email_verified_at, 'active'
      FROM matched_person
      WHERE person_id IS NULL
        AND ${h} = 'approved'
      RETURNING id
    ),
    -- Email pendaftaran dibawa ke profil orang: verifikasi menang; email mentah hanya
    -- mengisi bila belum ada. Undangan portal memakai email ini tanpa input petugas.
    updated_person AS (
      UPDATE v9.people AS person
      SET
        email = CASE
          WHEN matched.email IS NOT NULL AND (matched.email_verified_at IS NOT NULL OR person.email IS NULL)
            THEN matched.email
          ELSE person.email
        END,
        email_verified_at = COALESCE(matched.email_verified_at, person.email_verified_at),
        updated_at = now()
      FROM matched_person AS matched
      WHERE person.id = matched.person_id
        AND matched.person_id IS NOT NULL
        AND ${h} = 'approved'
        AND matched.email IS NOT NULL
      RETURNING person.id
    ),
    resolved_person AS (
      SELECT person_id AS id
      FROM matched_person
      WHERE person_id IS NOT NULL
      UNION ALL
      SELECT id FROM inserted_person
    ),
    existing_membership AS (
      SELECT membership.id
      FROM v9.memberships AS membership
      INNER JOIN resolved_person AS person
        ON person.id = membership.person_id
      CROSS JOIN organization
      WHERE membership.organization_id = organization.id
        AND membership.status IN ('pending', 'active')
      ORDER BY membership.created_at DESC
      LIMIT 1
    ),
    inserted_membership AS (
      INSERT INTO v9.memberships (
        organization_id,
        person_id,
        status,
        valid_from
      )
      SELECT organization.id, person.id, 'pending', NULL::date
      FROM resolved_person AS person
      CROSS JOIN organization
      WHERE ${h} = 'approved'
        AND NOT EXISTS (SELECT 1 FROM existing_membership)
      RETURNING id, person_id, organization_id
    ),
    updated_interest AS (
      UPDATE v9.membership_interests AS interest
      SET
        status = ${h},
        reviewed_by = ${b.userId},
        reviewed_at = now(),
        review_note = NULLIF(${i}, ''),
        updated_at = now()
      FROM target
      WHERE interest.id = target.id
      RETURNING interest.id, interest.reference_no, interest.status
    ),
    audit AS (
      INSERT INTO v9.audit_events (
        organization_id,
        actor_user_id,
        action,
        entity_type,
        entity_id,
        after_state
      )
      SELECT
        organization.id,
        ${b.userId},
        'membership_interest.' || updated_interest.status,
        'membership_interest',
        updated_interest.id::text,
        jsonb_build_object(
          'reference_no', updated_interest.reference_no,
          'status', updated_interest.status,
          'membership_id', COALESCE(
            (SELECT id FROM inserted_membership LIMIT 1),
            (SELECT id FROM existing_membership LIMIT 1)
          )
        )
      FROM updated_interest
      CROSS JOIN organization
      RETURNING id
    )
    SELECT
      updated_interest.reference_no,
      COALESCE(
        (SELECT id FROM inserted_membership LIMIT 1),
        (SELECT id FROM existing_membership LIMIT 1)
      ) AS membership_id
    FROM updated_interest
    INNER JOIN audit ON true
  `;1!==(0,e._)(m).length&&(0,d.redirect)(k("stale")),(0,c.revalidatePath)("/app/bidang/organisasi/pengajuan"),(0,c.revalidatePath)("/app/pengurus/anggota"),(0,c.revalidatePath)("/app/pengurus/persetujuan"),(0,d.redirect)(k(h))}(0,a.i(13095).ensureServerEntryExports)([g]),(0,b.registerServerReference)(g,"4038f46c54b231de43622611e07e9b701876097b37",null),a.s(["f",0,g])}];

//# sourceMappingURL=src_app_actions_membership_ts_1aq-hryxxi8xf._.js.map