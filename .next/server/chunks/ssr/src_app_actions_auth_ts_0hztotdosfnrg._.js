module.exports=[19789,a=>{"use strict";var b=a.i(37936),c=a.i(66680),d=a.i(5246);a.i(70396);var e=a.i(73727),f=a.i(61469),g=a.i(13306),h=a.i(72288),i=a.i(49529),j=a.i(13095);let k={platform_admin:"/studio",organization_admin:"/app/pengurus",chair:"/app/pengurus",secretary:"/app/sekretariat",treasurer:"/app/keuangan",field_coordinator:"/app/bidang",field_staff:"/app/bidang",cashier:"/app/pos",member:"/app/anggota",government_viewer:"/portal",ngo_viewer:"/portal",partner_viewer:"/portal"};function l(a,b){return(0,c.createHmac)("sha256",a).update(b).digest("hex")}async function m(a,b,c){await a`
    WITH login_context AS MATERIALIZED (
      SELECT
        set_config('v9.auth_flow', 'login', true),
        set_config('v9.login_subject_hash', ${b}, true),
        set_config('v9.login_ip_hash', ${c}, true)
    )
    INSERT INTO v9.login_rate_limits (
      subject_hash, ip_hash, attempt_count, window_started_at, updated_at
    )
    SELECT ${b}, ${c}, 1, now(), now()
    FROM login_context
    ON CONFLICT (subject_hash, ip_hash)
    DO UPDATE SET
      attempt_count = CASE
        WHEN v9.login_rate_limits.window_started_at < now() - interval '15 minutes'
          THEN 1
        ELSE v9.login_rate_limits.attempt_count + 1
      END,
      window_started_at = CASE
        WHEN v9.login_rate_limits.window_started_at < now() - interval '15 minutes'
          THEN now()
        ELSE v9.login_rate_limits.window_started_at
      END,
      locked_until = CASE
        WHEN v9.login_rate_limits.window_started_at < now() - interval '15 minutes'
          THEN NULL
        WHEN v9.login_rate_limits.attempt_count + 1 >= 8
          THEN now() + interval '15 minutes'
        ELSE v9.login_rate_limits.locked_until
      END,
      updated_at = now()
  `}async function n(a,b){let i=String(b.get("email")??"").trim().toLowerCase(),j=String(b.get("password")??"");if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i)||i.length>254)return{error:"Masukkan alamat email yang valid."};if(!j||j.length>256)return{error:"Masukkan kata sandi akun."};let n="/app";try{let a=process.env.V9_HASH_PEPPER;if(!a||a.length<32)throw Error("V9_HASH_PEPPER is not configured.");let b=await (0,d.headers)(),e=b.get("x-forwarded-for")?.split(",")[0]?.trim()||b.get("x-real-ip")||"unknown",o=l(a,`email:${i}`),p=l(a,`ip:${e}`),q=(0,f.y)(),r=(0,f._)(await q`
        WITH login_context AS MATERIALIZED (
          SELECT
            set_config('v9.auth_flow', 'login', true),
            set_config('v9.login_subject_hash', ${o}, true),
            set_config('v9.login_ip_hash', ${p}, true)
        )
        SELECT limits.locked_until
        FROM v9.login_rate_limits AS limits
        CROSS JOIN login_context
        WHERE limits.subject_hash = ${o}
          AND limits.ip_hash = ${p}
        LIMIT 1
      `),s=r[0]?.locked_until;if(s&&new Date(s).getTime()>Date.now())return{error:"Percobaan masuk terlalu banyak. Silakan coba kembali setelah 15 menit."};let t=(0,f._)(await q`
        WITH login_context AS MATERIALIZED (
          SELECT set_config('v9.login_email', ${i}, true)
        )
        SELECT account.id, account.password_hash, account.status,
          account.email_verified_at, account.legacy_auth_eligible
        FROM v9.user_accounts AS account
        CROSS JOIN login_context
        WHERE lower(account.email) = ${i}
        LIMIT 1
      `)[0],u=await (0,g.O)(j,t?.password_hash);if(!t||!u||"active"!==t.status||!t.email_verified_at&&!t.legacy_auth_eligible)return await m(q,o,p),{error:"Email atau kata sandi belum tepat, atau akun belum aktif."};let v=(0,f._)(await q`
        WITH login_context AS MATERIALIZED (
          SELECT set_config('v9.login_user_id', ${t.id}, true)
        )
        SELECT assignment.role_key, field_app.field_key
        FROM v9.role_assignments AS assignment
        INNER JOIN v9.organizations AS organization
          ON organization.id = assignment.organization_id
        LEFT JOIN v9.field_applications AS field_app
          ON field_app.unit_id = assignment.scope_unit_id
          AND field_app.organization_id = assignment.organization_id
        CROSS JOIN login_context
        WHERE assignment.user_id = ${t.id}
          AND assignment.is_active = true
          AND assignment.valid_from <= now()
          AND (assignment.valid_until IS NULL OR assignment.valid_until > now())
          AND organization.status = 'active'
        ORDER BY
          CASE assignment.role_key
            WHEN 'platform_admin' THEN 1
            WHEN 'organization_admin' THEN 2
            WHEN 'chair' THEN 3
            WHEN 'secretary' THEN 4
            WHEN 'treasurer' THEN 5
            WHEN 'field_coordinator' THEN 6
            WHEN 'field_staff' THEN 7
            WHEN 'cashier' THEN 8
            WHEN 'member' THEN 9
            ELSE 10
          END,
          assignment.created_at
        LIMIT 1
      `)[0];if(!v)return await m(q,o,p),{error:"Akun Anda belum memiliki akses aktif. Hubungi pengurus."};if((0,g._)(t.password_hash)){let a=await (0,g.Z)(j);await q`
        WITH login_context AS MATERIALIZED (
          SELECT set_config('v9.login_user_id', ${t.id}, true)
        )
        UPDATE v9.user_accounts AS account
        SET password_hash = ${a},
            password_changed_at = now(),
            updated_at = now()
        FROM login_context
        WHERE account.id = ${t.id}
          AND account.password_hash = ${t.password_hash}
          AND account.legacy_auth_eligible = true
      `}let w=(0,c.randomBytes)(32).toString("base64url"),x=(0,c.createHash)("sha256").update(w).digest("hex"),y=b.get("user-agent")?.slice(0,512)??null;if(!(0,f._)(await q`
        WITH login_context AS MATERIALIZED (
          SELECT set_config('v9.login_user_id', ${t.id}, true)
        ),
        created_session AS (
          INSERT INTO v9.sessions (
            user_id, token_hash, expires_at, ip_hash, user_agent
          )
          SELECT
            ${t.id}, ${x}, now() + interval '8 hours',
            ${p}, ${y}
          FROM login_context
          RETURNING user_id
        )
        UPDATE v9.user_accounts AS user_account
        SET last_login_at = now(), updated_at = now()
        FROM created_session
        WHERE user_account.id = created_session.user_id
        RETURNING user_account.id
      `)[0])throw Error("The V9 session could not be created.");await q`
      WITH login_context AS MATERIALIZED (
        SELECT
          set_config('v9.auth_flow', 'login', true),
          set_config('v9.login_subject_hash', ${o}, true),
          set_config('v9.login_ip_hash', ${p}, true)
      )
      DELETE FROM v9.login_rate_limits AS limits
      USING login_context
      WHERE limits.subject_hash = ${o}
        AND limits.ip_hash = ${p}
    `,(await (0,d.cookies)()).set(h.J,w,{httpOnly:!0,sameSite:"lax",secure:!0,path:"/",maxAge:28800}),n=("field_coordinator"===v.role_key||"field_staff"===v.role_key)&&v.field_key?`/app/bidang/${v.field_key}`:k[v.role_key]??"/app"}catch(a){return console.error("[auth] Login service failed",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),{error:"Layanan masuk sedang tidak tersedia. Silakan coba kembali."}}(0,e.redirect)(n)}async function o(){await (0,i.l)(),(0,e.redirect)("/masuk")}async function p(a){let b=await (0,i.H)(),c=String(a.get("assignment_id")??"").trim(),f=(b.contexts??[]).find(a=>a.assignmentId===c);f||(0,e.redirect)("/app"),(await (0,d.cookies)()).set(h.h,f.assignmentId,{httpOnly:!0,sameSite:"lax",secure:!0,path:"/",maxAge:28800}),(0,e.redirect)(f.home)}(0,j.ensureServerEntryExports)([n,o,p]),(0,b.registerServerReference)(n,"6031ba18498cac423dba38a01c83ef207cdd27da27",null),(0,b.registerServerReference)(o,"00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",null),(0,b.registerServerReference)(p,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",null),a.s(["N",0,n,"C",0,o,"m",0,p])}];

//# sourceMappingURL=src_app_actions_auth_ts_0hztotdosfnrg._.js.map