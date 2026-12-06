module.exports=[16427,a=>{"use strict";var b=a.i(37936),c=a.i(66680),d=a.i(18558),e=a.i(61469),f=a.i(49529),g=a.i(13306),h=a.i(16988),i=a.i(21564),j=a.i(13095);let k=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;async function l(a,b){let d=await (0,f.H)("membership:activate"),g=String(b.get("membership_id")??"");if(!k.test(g))return{ok:!1,message:"Permintaan undangan tidak valid."};try{(0,h.z)()}catch{return{ok:!1,message:"Email otomatis belum dikonfigurasi. Periksa akun pengirim, App Password, dan MEMBER_ACTIVATION_ORIGIN pada pengaturan server."}}let i=(0,c.randomBytes)(32).toString("hex"),j=(0,c.createHash)("sha256").update(i).digest("hex");try{let a=(0,e.y)(),b=await a`
      WITH member AS MATERIALIZED (
        SELECT membership.id, membership.organization_id, membership.person_id, person.email
        FROM v9.memberships AS membership JOIN v9.people AS person ON person.id = membership.person_id
        JOIN v9.organizations AS organization ON organization.id = membership.organization_id
        WHERE membership.id = ${g}::uuid AND membership.organization_id = ${d.organizationId}
          AND membership.status = 'active'
          AND (membership.valid_from IS NULL OR membership.valid_from <= current_date)
          AND (membership.valid_until IS NULL OR membership.valid_until >= current_date)
          AND person.status = 'active' AND organization.status = 'active'
          AND person.email IS NOT NULL AND person.email_verified_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM v9.user_accounts WHERE person_id = membership.person_id OR lower(email) = lower(person.email))
        FOR UPDATE OF membership
      ), revoked AS (
        UPDATE v9.member_portal_invitations SET revoked_at = now()
        WHERE membership_id IN (SELECT id FROM member) AND consumed_at IS NULL AND revoked_at IS NULL
        RETURNING id
      ), invitation AS (
        INSERT INTO v9.member_portal_invitations(organization_id,membership_id,email,token_hash,created_by,delivery_method)
        SELECT organization_id,id,email,${j},${d.userId},'email' FROM member
        WHERE (SELECT count(*) FROM revoked) >= 0
        RETURNING id,organization_id,email
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT organization_id,${d.userId},'member.portal.invited','membership',${g},
          jsonb_build_object('invitation_id',id,'email_from_registration',true,'delivery_method','email') FROM invitation RETURNING id
      ) SELECT invitation.id, invitation.email FROM invitation JOIN audit ON true
    `,c=(0,e._)(b);if(!c.length)return{ok:!1,message:"Undangan tidak dibuat. Syaratnya: keanggotaan aktif, email pendaftaran sudah diverifikasi pemiliknya, dan akun belum ada. Jika email belum diverifikasi, kirim ulang tautan verifikasi; jika belum tercatat, arahkan anggota ke formulir pendaftaran."};if(!await (0,h.H)(c[0].email,i))return await a`
        WITH revoked AS (
          UPDATE v9.member_portal_invitations SET revoked_at = now()
          WHERE token_hash = ${j} AND organization_id = ${d.organizationId}
            AND consumed_at IS NULL AND revoked_at IS NULL RETURNING id,organization_id
        ), audit AS (
          INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
          SELECT organization_id,${d.userId},'member.portal.email_failed','member_invitation',id::text,
            jsonb_build_object('smtp_accepted',false) FROM revoked RETURNING id
        ) SELECT id FROM audit
      `,{ok:!1,message:"SMTP tidak mengonfirmasi penerimaan email. Undangan baru dinonaktifkan. Periksa App Password/koneksi, lalu kirim ulang; tidak ada klaim email berhasil masuk."};let f=await a`
      WITH delivered AS (
        UPDATE v9.member_portal_invitations SET smtp_accepted_at = now()
        WHERE token_hash = ${j} AND organization_id = ${d.organizationId}
          AND delivery_method = 'email' AND revoked_at IS NULL AND consumed_at IS NULL AND expires_at > now()
        RETURNING id,organization_id
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT organization_id,${d.userId},'member.portal.email_accepted','member_invitation',id::text,
          jsonb_build_object('smtp_accepted',true) FROM delivered RETURNING id
      ) SELECT id FROM audit
    `;if(!(0,e._)(f).length)return{ok:!1,message:"Email sempat diterima SMTP tetapi undangan sudah berubah/tidak aktif. Kirim ulang undangan; jangan gunakan link lama."};return{ok:!0,message:"Server email menerima pesan aktivasi untuk dikirim ke alamat pendaftaran anggota yang terverifikasi. Minta anggota memeriksa Inbox/Spam. Ini belum membuktikan pesan masuk kotak penerima. Link berlaku 48 jam, sekali pakai; pemilik email membuat kata sandi sendiri."}}catch{return console.warn("[member-onboarding] Invitation or email processing failed"),{ok:!1,message:"Pembuatan/pengiriman undangan belum tuntas. Periksa koneksi dan migrasi 0046/0047/0053. Jika email sempat tiba, link mungkin belum aktif; ulangi dari petugas."}}}async function m(a,b){let d=await (0,f.H)("membership:activate"),g=String(b.get("membership_id")??"");if(!k.test(g))return{ok:!1,message:"Permintaan tidak valid."};try{(0,h.z)()}catch{return{ok:!1,message:"Email otomatis belum dikonfigurasi. Periksa akun pengirim, App Password, dan MEMBER_ACTIVATION_ORIGIN pada pengaturan server."}}let j=(0,c.randomBytes)(32).toString("hex"),l=(0,c.createHash)("sha256").update(j).digest("hex");try{let a=(0,e.y)(),b=(0,e._)(await a`
      WITH member AS MATERIALIZED (
        SELECT person.full_name, person.phone, membership.organization_id
        FROM v9.memberships AS membership JOIN v9.people AS person ON person.id = membership.person_id
        WHERE membership.id = ${g}::uuid AND membership.organization_id = ${d.organizationId}
          AND person.status = 'active'
      ), target AS (
        SELECT interest.id
        FROM v9.membership_interests AS interest, member
        WHERE interest.organization_id = member.organization_id
          AND lower(interest.applicant_name) = lower(member.full_name)
          AND interest.phone = member.phone
          AND interest.email IS NOT NULL
          AND interest.email_verified_at IS NULL
        ORDER BY interest.created_at DESC
        LIMIT 1
      ), rotated AS (
        UPDATE v9.membership_interests AS interest
        SET email_token_hash = ${l}, email_token_expires_at = now() + interval '48 hours', updated_at = now()
        FROM target
        WHERE interest.id = target.id
        RETURNING interest.email
      )
      SELECT email FROM rotated
    `);if(!b.length)return{ok:!1,message:"Tidak ada pendaftaran dengan email yang menunggu verifikasi untuk anggota ini. Jika email belum tercatat, arahkan anggota ke formulir pendaftaran."};return await (0,i.f)(b[0].email,j)?{ok:!0,message:"Tautan verifikasi dikirim ulang ke email pendaftaran anggota. Berlaku 48 jam, sekali pakai; tautan lama tidak berlaku. Setelah anggota memverifikasi, tombol undangan portal aktif otomatis."}:{ok:!1,message:"SMTP tidak mengonfirmasi penerimaan. Tidak ada klaim email berhasil masuk; ulangi beberapa saat lagi."}}catch{return console.warn("[member-onboarding] Resend verification failed"),{ok:!1,message:"Pengiriman ulang belum tuntas. Periksa koneksi; tidak ada perubahan yang dicatat."}}}async function n(a,b){let f=String(b.get("token")??""),h=String(b.get("password")??"");if(!/^[a-f0-9]{64}$/.test(f)||h.length<12||h.length>256||h!==b.get("confirmation"))return{ok:!1,message:"Link tidak valid atau kata sandi belum sesuai. Gunakan 12–256 karakter dan ulangi dengan sama."};let i=(0,c.createHash)("sha256").update(f).digest("hex");try{let a=(0,e.y)();if(!(0,e._)(await a`SELECT id FROM v9.member_portal_invitations
      WHERE token_hash = ${i} AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at > now()
        AND (delivery_method = 'manual' OR smtp_accepted_at IS NOT NULL) LIMIT 1`).length)return{ok:!1,message:"Undangan tidak berlaku, sudah dipakai, atau kedaluwarsa. Minta undangan baru kepada Sekretariat."};let b=await (0,g.Z)(h),c=await a`
      WITH invitation AS MATERIALIZED (
        SELECT invite.id,invite.email,invite.organization_id,invite.delivery_method,invite.pending_assignment,member.person_id
        FROM v9.member_portal_invitations AS invite
        JOIN v9.memberships AS member ON member.id = invite.membership_id AND member.organization_id = invite.organization_id
        JOIN v9.people AS person ON person.id = member.person_id
        JOIN v9.organizations AS organization ON organization.id = invite.organization_id
        WHERE invite.token_hash = ${i} AND invite.consumed_at IS NULL AND invite.revoked_at IS NULL AND invite.expires_at > now()
          AND (invite.delivery_method = 'manual' OR invite.smtp_accepted_at IS NOT NULL)
          AND member.status = 'active'
          AND (member.valid_from IS NULL OR member.valid_from <= current_date)
          AND (member.valid_until IS NULL OR member.valid_until >= current_date)
          AND person.status = 'active' AND organization.status = 'active'
          AND NOT EXISTS (SELECT 1 FROM v9.user_accounts WHERE person_id = member.person_id OR lower(email) = invite.email)
        FOR UPDATE OF invite,member
      ), account AS (
        INSERT INTO v9.user_accounts(person_id,email,password_hash,status,email_verified_at,must_change_password,password_changed_at)
        SELECT person_id,email,${b},'active',now(),false,now() FROM invitation
        RETURNING id
      ), assignment AS (
        INSERT INTO v9.role_assignments(organization_id,user_id,role_key,scope_kind)
        SELECT invitation.organization_id,account.id,'member','self' FROM invitation CROSS JOIN account RETURNING id
      ), officer_assignment AS (
        INSERT INTO v9.role_assignments (
          organization_id, user_id, role_key, scope_kind, scope_unit_id,
          conditions, is_active, valid_from, valid_until
        )
        SELECT
          invitation.organization_id, account.id,
          invitation.pending_assignment->>'role_key',
          invitation.pending_assignment->>'scope_kind',
          NULLIF(invitation.pending_assignment->>'scope_unit_id','')::uuid,
          jsonb_build_object(
            'sk_nomor', invitation.pending_assignment->>'sk_nomor',
            'sk_tanggal', invitation.pending_assignment->>'sk_tanggal',
            'catatan', invitation.pending_assignment->>'catatan',
            'appointed_via', 'officer_invitation'
          ),
          true,
          (invitation.pending_assignment->>'valid_from')::date,
          NULLIF(invitation.pending_assignment->>'valid_until','')::date
        FROM invitation CROSS JOIN account
        WHERE invitation.pending_assignment IS NOT NULL
          AND invitation.pending_assignment ? 'role_key'
          AND invitation.pending_assignment->>'valid_from' IS NOT NULL
          AND invitation.pending_assignment->>'sk_nomor' IS NOT NULL
        RETURNING id
      ), officer_audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT invitation.organization_id,account.id,'role_assignment.created','role_assignment',officer_assignment.id::text,
          jsonb_build_object(
            'user_id',account.id,
            'role_key',invitation.pending_assignment->>'role_key',
            'sk_nomor',invitation.pending_assignment->>'sk_nomor',
            'sk_tanggal',invitation.pending_assignment->>'sk_tanggal',
            'appointed_via','officer_invitation',
            'invitation_id',invitation.id
          )
        FROM invitation CROSS JOIN account CROSS JOIN officer_assignment
        RETURNING id
      ), consumed AS (
        UPDATE v9.member_portal_invitations AS invite SET consumed_at = now()
        FROM invitation,assignment WHERE invite.id = invitation.id RETURNING invite.id
      ), audit AS (
        INSERT INTO v9.audit_events(organization_id,actor_user_id,action,entity_type,entity_id,after_state)
        SELECT invitation.organization_id,account.id,'member.portal.activated','user_account',account.id::text,
          jsonb_build_object('invitation_id',consumed.id,'role','member','verification_method',CASE WHEN invitation.delivery_method = 'email' THEN 'email_link' ELSE 'staff_verified_contact_invitation' END)
        FROM invitation CROSS JOIN account CROSS JOIN consumed RETURNING id
      ) SELECT account.id FROM account JOIN audit ON true
    `;if(!(0,e._)(c).length)return{ok:!1,message:"Aktivasi tidak dapat dilanjutkan. Undangan/status anggota mungkin berubah atau akun sudah tersedia. Hubungi Sekretariat."};return(0,d.revalidatePath)("/app/sekretariat/anggota"),{ok:!0,message:"Akun berhasil diaktifkan. Masuk menggunakan email undangan dan kata sandi yang baru Anda buat."}}catch{return console.warn("[member-onboarding] Activation not persisted"),{ok:!1,message:"Akun belum berhasil dibuat. Coba kembali atau minta Sekretariat memeriksa undangan; jangan menganggap aktivasi berhasil."}}}(0,j.ensureServerEntryExports)([l,m,n]),(0,b.registerServerReference)(l,"6013e6761fa212364360bbf1f999c93b421deda5a5",null),(0,b.registerServerReference)(m,"60768d394ae4e97bdfccfeda111000b4e7ea233ee3",null),(0,b.registerServerReference)(n,"60337e3b07c495ee379de12a64824595be35d9fb66",null),a.s(["w",0,n,"L",0,l,"t",0,m])}];

//# sourceMappingURL=src_app_actions_member-onboarding_ts_03stn78atdel5._.js.map