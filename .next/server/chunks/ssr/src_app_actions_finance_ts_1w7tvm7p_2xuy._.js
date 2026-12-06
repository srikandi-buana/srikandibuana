module.exports=[19447,a=>{"use strict";var b=a.i(37936),c=a.i(66680),d=a.i(18558);a.i(70396);var e=a.i(73727);let f=[{code:"1-1000",name:"Kas Tunal",type:"aset",normal:"debit",group:"Kas & Setara Kas"},{code:"1-1100",name:"Bank BRI — Rekening Organisasi",type:"aset",normal:"debit",group:"Kas & Setara Kas",protected:!0},{code:"1-1200",name:"Piutang Usaha",type:"aset",normal:"debit",group:"Piutang"},{code:"1-1300",name:"Persediaan Produk Jadi",type:"aset",normal:"debit",group:"Persediaan"},{code:"1-1400",name:"Persediaan Bahan Baku",type:"aset",normal:"debit",group:"Persediaan"},{code:"1-1500",name:"Peralatan Produksi",type:"aset",normal:"debit",group:"Aset Tetap"},{code:"1-1510",name:"Akumulasi Penyusutan Peralatan",type:"aset",normal:"kredit",group:"Aset Tetap"},{code:"2-1000",name:"Utang Usaha",type:"kewajiban",normal:"kredit",group:"Utang Jangka Pendek"},{code:"2-1100",name:"Uang Muka Pelanggan",type:"kewajiban",normal:"kredit",group:"Utang Jangka Pendek"},{code:"2-1200",name:"Utang Pajak (bila berlaku)",type:"kewajiban",normal:"kredit",group:"Utang Jangka Pendek",note:"Kebijakan pajak belum ditetapkan (§28)"},{code:"3-1000",name:"Modal Organisasi",type:"ekuitas",normal:"kredit",group:"Ekuitas"},{code:"3-1100",name:"Saldo Dana Operasional",type:"ekuitas",normal:"kredit",group:"Ekuitas"},{code:"3-1200",name:"Saldo Dana Program Terbatas",type:"ekuitas",normal:"kredit",group:"Ekuitas"},{code:"4-1000",name:"Pendapatan Penjualan Produk",type:"pendapatan",normal:"kredit",group:"Pendapatan Usaha"},{code:"4-1100",name:"Pendapatan Pelatihan",type:"pendapatan",normal:"kredit",group:"Pendapatan Usaha"},{code:"4-1200",name:"Kontribusi Anggota",type:"pendapatan",normal:"kredit",group:"Pendapatan Organisasi",note:"Besaran iuran belum ditetapkan (§28)"},{code:"4-1300",name:"Hibah & Bantuan Program",type:"pendapatan",normal:"kredit",group:"Pendapatan Organisasi"},{code:"5-1000",name:"Harga Pokok Penjualan",type:"beban",normal:"debit",group:"Beban Usaha"},{code:"5-1100",name:"Beban Saprodi & Benih",type:"beban",normal:"debit",group:"Beban Program"},{code:"5-1200",name:"Beban Pelatihan",type:"beban",normal:"debit",group:"Beban Program"},{code:"5-1300",name:"Beban Transportasi & Kunjungan",type:"beban",normal:"debit",group:"Beban Operasional"},{code:"5-1400",name:"Beban Alat Tulis & Administrasi",type:"beban",normal:"debit",group:"Beban Operasional"},{code:"5-1500",name:"Beban Listrik, Air & Internet",type:"beban",normal:"debit",group:"Beban Operasional"},{code:"5-1600",name:"Beban Honor Narasumber",type:"beban",normal:"debit",group:"Beban Program"},{code:"5-1700",name:"Beban Penyusutan",type:"beban",normal:"debit",group:"Beban Operasional"}];Object.fromEntries(f.map(a=>[a.code,a]));var g=a.i(61469),h=a.i(49529),i=a.i(72288),j=a.i(13095);let k=["aset","kewajiban","ekuitas","pendapatan","beban"],l=["debit","credit"],m=["manual","cash","bank","contribution","grant","purchase","sale","adjustment","reversal"];function n(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function o(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function p(a){return a.trim().replace(/\s+/g," ")}function q(a,b){let c=new URLSearchParams({result:a});return b&&n(b)&&c.set("journal_id",b),`/app/keuangan/jurnal?${c.toString()}`}function r(a){return`/app/keuangan/bagan-akun?result=${encodeURIComponent(a)}`}function s(a,b){let c=new URLSearchParams({result:a});return b&&n(b)&&c.set("budget_id",b),`/app/keuangan/anggaran?${c.toString()}`}function t(a){return`/app/keuangan/kas-bank?result=${encodeURIComponent(a)}`}function u(a){return`/app/keuangan/pengaturan?result=${encodeURIComponent(a)}`}function v(a){let b;if(a.length>4e4)return null;try{b=JSON.parse(a)}catch{return null}if(!Array.isArray(b)||b.length<1||b.length>100)return null;let c=new Set,d=new Set,e=[];for(let a of b){if(!a||"object"!=typeof a)return null;let b=Number(a.line_number),f=String(a.account_id??"").trim(),g=p(String(a.description??"")),h=Number(a.planned_amount),i=String(a.note??"").trim();if(!Number.isInteger(b)||b<1||b>100||c.has(b)||!n(f)||d.has(f)||g.length<2||g.length>180||!Number.isFinite(h)||h<=0||Math.round(100*h)!==100*h||h>1e16||i.length>500)return null;c.add(b),d.add(f),e.push({line_number:b,account_id:f,description:g,planned_amount:h,note:i||null})}return e.sort((a,b)=>a.line_number-b.line_number)}function w(a,b){console.warn(`[${a}] Operation failed`,b instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(b.name)?b.name:"UnknownError")}function x(){(0,d.revalidatePath)("/app/keuangan"),(0,d.revalidatePath)("/app/keuangan/jurnal"),(0,d.revalidatePath)("/app/keuangan/bagan-akun"),(0,d.revalidatePath)("/app/keuangan/kas-bank"),(0,d.revalidatePath)("/app/keuangan/anggaran"),(0,d.revalidatePath)("/app/keuangan/iuran"),(0,d.revalidatePath)("/app/keuangan/penerimaan"),(0,d.revalidatePath)("/app/keuangan/pembayaran"),(0,d.revalidatePath)("/app/keuangan/buku-besar"),(0,d.revalidatePath)("/app/keuangan/neraca-saldo"),(0,d.revalidatePath)("/app/keuangan/laporan"),(0,d.revalidatePath)("/app/keuangan/pengaturan"),(0,d.revalidatePath)("/app/pengurus/persetujuan")}async function y(){let a=await (0,h.H)("finance:read");(0,i._)(a,"finance:accounts:write")||(0,e.redirect)("/app");let b=f.map(a=>({account_code:a.code,account_name:"1-1100"===a.code?"Bank Organisasi (tentukan bank)":a.name,account_type:a.type,normal_balance:"debit"===a.normal?"debit":"credit",group_label:a.group,note:"1-1100"===a.code?"Nama rekening belum ditetapkan. Sesuaikan sebelum akun diaktifkan.":a.note??null,is_postable:!0})),c=[];try{let d=(0,g.y)(),e=await d`
      WITH template AS MATERIALIZED (
        SELECT
          item.account_code,
          item.account_name,
          item.account_type,
          item.normal_balance,
          item.group_label,
          item.note,
          item.is_postable
        FROM jsonb_to_recordset(${JSON.stringify(b)}::jsonb) AS item(
          account_code text,
          account_name text,
          account_type text,
          normal_balance text,
          group_label text,
          note text,
          is_postable boolean
        )
      ),
      created AS (
        INSERT INTO v9.finance_accounts (
          organization_id, account_code, account_name, account_type,
          normal_balance, group_label, note, is_postable, status,
          created_by, updated_by
        )
        SELECT
          ${a.organizationId},
          template.account_code,
          template.account_name,
          template.account_type,
          template.normal_balance,
          template.group_label,
          template.note,
          template.is_postable,
          'draft',
          ${a.userId},
          ${a.userId}
        FROM template
        WHERE NOT EXISTS (
          SELECT 1 FROM v9.finance_accounts account
          WHERE account.organization_id = ${a.organizationId}
        )
        RETURNING id, organization_id, account_code, account_name, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${a.userId},
          'finance_coa.template_loaded',
          'finance_account',
          id::text,
          jsonb_build_object('account_code', account_code, 'account_name', account_name, 'status', status)
        FROM created
        RETURNING id
      )
      SELECT created.id::text AS id, created.account_code AS reference_no
      FROM created
      INNER JOIN audit ON true
    `;c=(0,g._)(e)}catch(a){w("finance-coa-template",a),(0,e.redirect)(r("error"))}c.length||(0,e.redirect)(r("accounts-already-exist")),x(),(0,e.redirect)(r("template-loaded"))}async function z(a){let b,c=await (0,h.H)("finance:read");(0,i._)(c,"finance:accounts:write")||(0,e.redirect)("/app");let d=p(String(a.get("account_code")??"")),f=p(String(a.get("account_name")??"")),j=String(a.get("account_type")??"").trim(),m=String(a.get("normal_balance")??"").trim(),n=p(String(a.get("group_label")??"")),o=String(a.get("note")??"").trim();(!/^[0-9]+-[0-9]{3,6}$/.test(d)||f.length<2||f.length>180||!k.includes(j)||!l.includes(m)||n.length<2||n.length>120||o.length>2e3)&&(0,e.redirect)(r("invalid"));try{let a=(0,g.y)(),e=await a`
      WITH inserted AS (
        INSERT INTO v9.finance_accounts (
          organization_id, account_code, account_name, account_type,
          normal_balance, group_label, note, status, is_postable,
          created_by, updated_by
        )
        VALUES (
          ${c.organizationId},
          ${d},
          ${f},
          ${j},
          ${m},
          ${n},
          NULLIF(${o}, ''),
          'draft',
          true,
          ${c.userId},
          ${c.userId}
        )
        RETURNING id, organization_id, account_code, account_name, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId}, 'finance_account.created',
          'finance_account', id::text,
          jsonb_build_object('account_code', account_code, 'account_name', account_name, 'status', status)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.account_code AS reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;b=(0,g._)(e)[0]}catch(a){w("finance-account-create",a),(a instanceof Error?a.message.toLowerCase():"").includes("finance_accounts_organization_id_account_code_key")&&(0,e.redirect)(r("duplicate-account-code")),(0,e.redirect)(r("error"))}b||(0,e.redirect)(r("error")),x(),(0,e.redirect)(r("account-created"))}async function A(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:accounts:write")||(0,e.redirect)("/app");let c=String(a.get("account_id")??"").trim(),d=p(String(a.get("account_name")??"")),f=String(a.get("account_type")??"").trim(),j=String(a.get("normal_balance")??"").trim(),m=p(String(a.get("group_label")??"")),o=String(a.get("note")??"").trim();(!n(c)||d.length<2||d.length>180||!k.includes(f)||!l.includes(j)||m.length<2||m.length>120||o.length>2e3)&&(0,e.redirect)(r("invalid"));let q=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_accounts
        SET
          account_name = ${d},
          account_type = ${f},
          normal_balance = ${j},
          group_label = ${m},
          note = NULLIF(${o}, ''),
          updated_by = ${b.userId},
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND status = 'draft'
        RETURNING id, organization_id, account_code, account_name, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_account.draft_updated',
          'finance_account', id::text,
          jsonb_build_object('account_code', account_code, 'account_name', account_name, 'status', status)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;q=1===(0,g._)(e).length}catch(a){w("finance-account-draft-update",a),(0,e.redirect)(r("error"))}q||(0,e.redirect)(r("account-not-draft")),x(),(0,e.redirect)(r("account-updated"))}async function B(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:accounts:approve")||(0,e.redirect)("/app");let c=String(a.get("account_id")??"").trim(),d=String(a.get("status")??"").trim();n(c)&&["active","archived"].includes(d)||(0,e.redirect)(r("invalid"));let f=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_accounts AS account
        SET status = ${d}, updated_by = ${b.userId}, updated_at = now()
        WHERE account.id = ${c}
          AND account.organization_id = ${b.organizationId}
          AND account.status <> 'archived'
          AND (
            ${d} <> 'archived'
            OR (
              NOT EXISTS (
                SELECT 1
                FROM v9.finance_journal_lines AS line
                WHERE line.organization_id = account.organization_id
                  AND line.account_id = account.id
              )
              AND NOT EXISTS (
                SELECT 1
                FROM v9.finance_cash_accounts AS cash_account
                WHERE cash_account.organization_id = account.organization_id
                  AND cash_account.ledger_account_id = account.id
              )
            )
          )
        RETURNING account.id, account.organization_id, account.account_code, account.account_name, account.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_account.status.' || status,
          'finance_account', id::text,
          jsonb_build_object('account_code', account_code, 'account_name', account_name, 'status', status)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;f=1===(0,g._)(e).length}catch(a){w("finance-account-status",a),(0,e.redirect)(r("account-status-blocked"))}f||(0,e.redirect)(r("account-status-blocked")),x(),(0,e.redirect)(r("account-status-updated"))}async function C(a){let b,c=await (0,h.H)("finance:read");(0,i._)(c,"finance:accounts:write")||(0,e.redirect)("/app");let d=String(a.get("ledger_account_id")??"").trim(),f=String(a.get("account_kind")??"").trim(),j=p(String(a.get("display_name")??"")),k=p(String(a.get("institution_name")??"")),l=p(String(a.get("account_holder_label")??"")),m=String(a.get("account_number_last4")??"").trim(),o=String(a.get("currency_code")??"IDR").trim().toUpperCase();(!n(d)||!["cash","bank","e_wallet"].includes(f)||j.length<2||j.length>160||"cash"!==f&&(k.length<2||k.length>160)||l.length>160||m&&!/^\d{4}$/.test(m)||"IDR"!==o)&&(0,e.redirect)(t("mapping-invalid"));try{let a=(0,g.y)(),e=await a`
      WITH eligible AS MATERIALIZED (
        SELECT account.id
        FROM v9.finance_accounts AS account
        WHERE account.id = ${d}
          AND account.organization_id = ${c.organizationId}
          AND account.account_type = 'aset'
          AND account.normal_balance = 'debit'
          AND account.status = 'active'
          AND account.is_postable = true
          AND NOT EXISTS (
            SELECT 1
            FROM v9.finance_cash_accounts AS cash_account
            WHERE cash_account.organization_id = account.organization_id
              AND cash_account.ledger_account_id = account.id
              AND cash_account.status <> 'active'
          )
      ),
      inserted AS (
        INSERT INTO v9.finance_cash_accounts (
          organization_id, ledger_account_id, account_kind, display_name,
          institution_name, account_holder_label, account_number_last4,
          currency_code, status, created_by, updated_by
        )
        SELECT
          ${c.organizationId},
          eligible.id,
          ${f},
          ${j},
          CASE WHEN ${f} = 'cash' THEN NULL ELSE ${k} END,
          NULLIF(${l}, ''),
          CASE WHEN ${f} = 'cash' THEN NULL ELSE NULLIF(${m}, '') END,
          ${o},
          'draft',
          ${c.userId},
          ${c.userId}
        FROM eligible
        RETURNING id, organization_id, ledger_account_id, account_kind,
          display_name, institution_name, account_number_last4, currency_code, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${c.userId},
          'finance_cash_account.created',
          'finance_cash_account',
          id::text,
          jsonb_build_object(
            'ledger_account_id', ledger_account_id,
            'account_kind', account_kind,
            'display_name', display_name,
            'institution_name', institution_name,
            'account_number_last4', account_number_last4,
            'currency_code', currency_code,
            'status', status
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.display_name AS reference_no
      FROM inserted
      INNER JOIN audit ON true
    `;b=(0,g._)(e)[0]}catch(a){w("finance-cash-account-create",a),(a instanceof Error?a.message.toLowerCase():"").includes("finance_cash_accounts_organization_id_ledger_account_id_key")&&(0,e.redirect)(t("mapping-already-exists")),(0,e.redirect)(t("mapping-error"))}b||(0,e.redirect)(t("ledger-account-unavailable")),x(),(0,e.redirect)(t("mapping-created"))}async function D(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:accounts:approve")||(0,e.redirect)("/app");let c=String(a.get("cash_account_id")??"").trim(),d=String(a.get("status")??"").trim();n(c)&&["active","inactive"].includes(d)||(0,e.redirect)(t("mapping-invalid"));let f=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_cash_accounts
        SET status = ${d}, updated_by = ${b.userId}, updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND status <> ${d}
        RETURNING id, organization_id, ledger_account_id, account_kind,
          display_name, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'finance_cash_account.status.' || status,
          'finance_cash_account',
          id::text,
          jsonb_build_object(
            'ledger_account_id', ledger_account_id,
            'account_kind', account_kind,
            'display_name', display_name,
            'status', status
          )
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;f=1===(0,g._)(e).length}catch(a){w("finance-cash-account-status",a),(0,e.redirect)(t("mapping-status-blocked"))}f||(0,e.redirect)(t("mapping-status-blocked")),x(),(0,e.redirect)(t("mapping-status-updated"))}async function E(a){let b,d,f=await (0,h.H)("finance:read");(0,i._)(f,"finance:journal:write")||(0,e.redirect)("/app");let j=String(a.get("journal_date")??"").trim(),k=p(String(a.get("description")??"")),l=String(a.get("source_type")??"manual").trim(),r=String(a.get("budget_id")??"").trim();r&&!n(r)&&(0,e.redirect)(q("invalid-budget"));let s=p(String(a.get("source_reference")??"")),t=String(a.get("lines_json")??"[]");try{let a=JSON.parse(t);if(!Array.isArray(a))throw Error("Journal lines must be an array");b=a}catch{(0,e.redirect)(q("invalid-lines"))}let u=new Set;(!o(j)||k.length<3||k.length>500||!m.includes(l)||s.length>160||b.length<2||b.length>100||t.length>4e4||b.some(a=>{if(!a||!n(String(a.account_id??""))||!Number.isInteger(a.line_number)||a.line_number<1||a.line_number>100||u.has(a.line_number)||(u.add(a.line_number),a.memo&&a.memo.length>500))return!0;let b=Number(a.debit),c=Number(a.credit);return!(Number.isFinite(b)&&Number.isFinite(c))||b<0||c<0||Math.round(100*b)!==100*b||Math.round(100*c)!==100*c||b>1e16||c>1e16||!(b>0&&0===c||c>0&&0===b)}))&&(0,e.redirect)(q("invalid-lines"));let v=(0,c.randomUUID)();try{let a=(0,g.y)(),b=await a`
      WITH input AS MATERIALIZED (
        SELECT item.line_number, item.account_id, item.debit, item.credit, item.memo
        FROM jsonb_to_recordset(${t}::jsonb) AS item(
          line_number smallint, account_id uuid, debit numeric, credit numeric, memo text
        )
      ),
      selected_accounts AS MATERIALIZED (
        SELECT
          input.line_number,
          input.account_id,
          input.debit,
          input.credit,
          input.memo
        FROM input
        INNER JOIN v9.finance_accounts AS account
          ON account.id = input.account_id
          AND account.organization_id = ${f.organizationId}
          AND account.status = 'active'
          AND account.is_postable = true
          AND NOT EXISTS (
            SELECT 1
            FROM v9.finance_cash_accounts AS cash_account
            WHERE cash_account.organization_id = account.organization_id
              AND cash_account.ledger_account_id = account.id
              AND cash_account.status <> 'active'
          )
          AND (
            account.account_type <> 'beban'
            OR ${r} = ''
            OR EXISTS (
              SELECT 1
              FROM v9.finance_budget_lines AS budget_line
              WHERE budget_line.organization_id = account.organization_id
                AND budget_line.budget_id = NULLIF(${r}, '')::uuid
                AND budget_line.account_id = account.id
            )
          )
      ),
      valid_budget AS MATERIALIZED (
        SELECT budget.id
        FROM v9.finance_budgets AS budget
        WHERE ${r} <> ''
          AND budget.id = NULLIF(${r}, '')::uuid
          AND budget.organization_id = ${f.organizationId}
          AND budget.status = 'approved'
          AND ${j}::date BETWEEN budget.period_start AND budget.period_end
      ),
      inserted AS (
        INSERT INTO v9.finance_journals (
          organization_id, journal_date, description, source_type,
          source_reference, budget_id, idempotency_key, status, created_by
        )
        SELECT
          ${f.organizationId},
          ${j}::date,
          ${k},
          ${l},
          NULLIF(${s}, ''),
          NULLIF(${r}, '')::uuid,
          ${v},
          'draft',
          ${f.userId}
        WHERE (SELECT count(*) FROM selected_accounts) = (SELECT count(*) FROM input)
          AND (${r} = '' OR EXISTS (SELECT 1 FROM valid_budget))
        RETURNING id, organization_id, reference_no, journal_date, description, status
      ),
      inserted_lines AS (
        INSERT INTO v9.finance_journal_lines (
          organization_id, journal_id, account_id, line_number, memo, debit, credit
        )
        SELECT
          inserted.organization_id,
          inserted.id,
          selected_accounts.account_id,
          selected_accounts.line_number,
          NULLIF(selected_accounts.memo, ''),
          selected_accounts.debit,
          selected_accounts.credit
        FROM inserted
        CROSS JOIN selected_accounts
        RETURNING journal_id, debit, credit
      ),
      totals AS (
        SELECT
          journal_id,
          sum(debit)::numeric(18,2) AS debit_total,
          sum(credit)::numeric(18,2) AS credit_total
        FROM inserted_lines
        GROUP BY journal_id
      ),
      updated AS (
        UPDATE v9.finance_journals AS journal
        SET
          total_debit = totals.debit_total,
          total_credit = totals.credit_total,
          updated_at = now()
        FROM totals
        WHERE journal.id = totals.journal_id
          AND journal.organization_id = ${f.organizationId}
        RETURNING journal.id, journal.organization_id, journal.reference_no,
          journal.journal_date, journal.description, journal.status,
          journal.total_debit, journal.total_credit
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${f.userId}, 'finance_journal.draft_created',
          'finance_journal', id::text,
          jsonb_build_object('reference_no', reference_no, 'journal_date', journal_date,
            'description', description, 'status', status, 'total_debit', total_debit,
            'total_credit', total_credit)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id, updated.reference_no
      FROM updated
      INNER JOIN audit ON true
    `;d=(0,g._)(b)[0]}catch(a){w("finance-journal-create",a),(0,e.redirect)(q("error"))}d||(0,e.redirect)(q(r?"budget-or-account-unavailable":"account-unavailable")),x(),(0,e.redirect)(q("journal-created",d.id))}async function F(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:journal:write")||(0,e.redirect)("/app");let c=String(a.get("journal_id")??"").trim();n(c)||(0,e.redirect)(q("invalid",c));let d=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_journals AS journal
        SET status = 'submitted',
          submitted_by = ${b.userId},
          submitted_at = now(),
          updated_at = now()
        WHERE journal.id = ${c}
          AND journal.organization_id = ${b.organizationId}
          AND journal.status = 'draft'
          AND (
            journal.source_type = 'reversal'
            OR NOT EXISTS (
              SELECT 1
              FROM v9.finance_journal_lines AS line
              INNER JOIN v9.finance_cash_accounts AS cash_account
                ON cash_account.organization_id = line.organization_id
                AND cash_account.ledger_account_id = line.account_id
              WHERE line.organization_id = journal.organization_id
                AND line.journal_id = journal.id
                AND cash_account.status <> 'active'
            )
          )
        RETURNING journal.id, journal.organization_id, journal.reference_no, journal.status,
          journal.total_debit, journal.total_credit
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_journal.submitted',
          'finance_journal', id::text,
          jsonb_build_object('reference_no', reference_no, 'status', status,
            'total_debit', total_debit, 'total_credit', total_credit)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;d=1===(0,g._)(e).length}catch(a){w("finance-journal-submit",a),(0,e.redirect)(q("journal-not-balanced",c))}d||(0,e.redirect)(q("journal-not-draft",c)),x(),(0,e.redirect)(q("journal-submitted",c))}async function G(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:journal:approve")||(0,e.redirect)("/app");let c=String(a.get("journal_id")??"").trim(),d=String(a.get("decision")??"").trim(),f=String(a.get("review_note")??"").trim(),j="pengurus"===a.get("return_to"),k=a=>j?`/app/pengurus/persetujuan?result=${encodeURIComponent(a)}`:q(a,c);(!n(c)||!["approved","rejected"].includes(d)||"rejected"===d&&f.length<3||f.length>2e3)&&(0,e.redirect)(k("invalid"));let l=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_journals AS journal
        SET
          status = ${d},
          approved_by = CASE WHEN ${d} = 'approved' THEN ${b.userId}::uuid ELSE NULL END,
          approved_at = CASE WHEN ${d} = 'approved' THEN now() ELSE NULL END,
          rejected_by = CASE WHEN ${d} = 'rejected' THEN ${b.userId}::uuid ELSE NULL END,
          rejected_at = CASE WHEN ${d} = 'rejected' THEN now() ELSE NULL END,
          review_note = CASE WHEN ${d} = 'rejected' THEN ${f} ELSE NULL END,
          updated_at = now()
        WHERE journal.id = ${c}
          AND journal.organization_id = ${b.organizationId}
          AND journal.status = 'submitted'
          AND journal.created_by <> ${b.userId}
          AND (
            ${d} = 'rejected'
            OR journal.source_type = 'reversal'
            OR NOT EXISTS (
            SELECT 1
            FROM v9.finance_journal_lines AS line
            INNER JOIN v9.finance_cash_accounts AS cash_account
              ON cash_account.organization_id = line.organization_id
              AND cash_account.ledger_account_id = line.account_id
            WHERE line.organization_id = journal.organization_id
              AND line.journal_id = journal.id
              AND cash_account.status <> 'active'
          )
          )
        RETURNING journal.id, journal.organization_id, journal.reference_no, journal.status, journal.created_by,
          journal.approved_by, journal.rejected_by, journal.review_note, journal.total_debit, journal.total_credit
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_journal.' || status,
          'finance_journal', id::text,
          jsonb_build_object('reference_no', reference_no, 'status', status,
            'created_by', created_by, 'approved_by', approved_by,
            'rejected_by', rejected_by, 'review_note', review_note,
            'total_debit', total_debit, 'total_credit', total_credit)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;l=1===(0,g._)(e).length}catch(a){w("finance-journal-review",a),(0,e.redirect)(k("review-failed"))}l||(0,e.redirect)(k("review-not-eligible")),x(),(0,e.redirect)(k("approved"===d?"journal-approved":"journal-rejected"))}async function H(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:journal:post")||(0,e.redirect)("/app");let c=String(a.get("journal_id")??"").trim();n(c)||(0,e.redirect)(q("invalid",c));let d=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_journals AS journal
        SET status = 'posted',
          posted_by = ${b.userId}::uuid,
          posted_at = now(),
          updated_at = now()
        WHERE journal.id = ${c}
          AND journal.organization_id = ${b.organizationId}
          AND journal.status = 'approved'
          AND (
            journal.source_type = 'reversal'
            OR NOT EXISTS (
              SELECT 1
              FROM v9.finance_journal_lines AS line
              INNER JOIN v9.finance_cash_accounts AS cash_account
                ON cash_account.organization_id = line.organization_id
                AND cash_account.ledger_account_id = line.account_id
              WHERE line.organization_id = journal.organization_id
                AND line.journal_id = journal.id
                AND cash_account.status <> 'active'
            )
          )
        RETURNING journal.id, journal.organization_id, journal.reference_no, journal.journal_date,
          journal.description, journal.status, journal.total_debit, journal.total_credit, journal.approved_by
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_journal.posted',
          'finance_journal', id::text,
          jsonb_build_object('reference_no', reference_no, 'journal_date', journal_date,
            'description', description, 'status', status, 'total_debit', total_debit,
            'total_credit', total_credit, 'approved_by', approved_by)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;d=1===(0,g._)(e).length}catch(a){w("finance-journal-post",a),(0,e.redirect)(q("posting-blocked",c))}d||(0,e.redirect)(q("journal-not-approved",c)),x(),(0,e.redirect)(q("journal-posted",c))}async function I(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:journal:write")||(0,e.redirect)("/app");let c=String(a.get("journal_id")??"").trim();n(c)||(0,e.redirect)(q("invalid",c));let d=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_journals
        SET status = 'draft',
          submitted_by = NULL,
          submitted_at = NULL,
          rejected_by = NULL,
          rejected_at = NULL,
          review_note = NULL,
          updated_at = now()
        WHERE id = ${c}
          AND organization_id = ${b.organizationId}
          AND status = 'rejected'
          AND created_by = ${b.userId}
        RETURNING id, organization_id, reference_no, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_journal.reopened',
          'finance_journal', id::text,
          jsonb_build_object('reference_no', reference_no, 'status', status)
        FROM updated RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;d=1===(0,g._)(e).length}catch(a){w("finance-journal-reopen",a),(0,e.redirect)(q("error",c))}d||(0,e.redirect)(q("journal-not-rejected-or-not-owner",c)),x(),(0,e.redirect)(q("journal-reopened",c))}async function J(a){let b,c=await (0,h.H)("finance:read");(0,i._)(c,"finance:journal:write")||(0,e.redirect)("/app");let d=String(a.get("journal_id")??"").trim(),f=String(a.get("journal_date")??"").trim(),j=p(String(a.get("description")??"")),k=String(a.get("source_type")??"manual").trim(),l=p(String(a.get("source_reference")??"")),r=String(a.get("budget_id")??"").trim();r&&!n(r)&&(0,e.redirect)(q("invalid-budget",d));let s=String(a.get("lines_json")??"[]");try{let a=JSON.parse(s);if(!Array.isArray(a))throw Error("Journal lines must be an array");b=a}catch{(0,e.redirect)(q("invalid-lines",d))}let t=new Set;(!n(d)||!o(f)||j.length<3||j.length>500||!m.includes(k)||l.length>160||b.length<2||b.length>100||s.length>4e4||b.some(a=>{if(!a||!n(String(a.account_id??""))||!Number.isInteger(a.line_number)||a.line_number<1||a.line_number>100||t.has(a.line_number)||(t.add(a.line_number),a.memo&&a.memo.length>500))return!0;let b=Number(a.debit),c=Number(a.credit);return!(Number.isFinite(b)&&Number.isFinite(c))||b<0||c<0||Math.round(100*b)!==100*b||Math.round(100*c)!==100*c||b>1e16||c>1e16||!(b>0&&0===c||c>0&&0===b)}))&&(0,e.redirect)(q("invalid-lines",d));let u=!1;try{let a=(0,g.y)(),b=await a`
      WITH locked_journal AS MATERIALIZED (
        SELECT journal.id, journal.organization_id
        FROM v9.finance_journals AS journal
        WHERE journal.id = ${d}
          AND journal.organization_id = ${c.organizationId}
          AND journal.created_by = ${c.userId}
          AND journal.status = 'draft'
        FOR UPDATE
      ),
      input AS MATERIALIZED (
        SELECT item.line_number, item.account_id, item.debit, item.credit, item.memo
        FROM jsonb_to_recordset(${s}::jsonb) AS item(
          line_number smallint, account_id uuid, debit numeric, credit numeric, memo text
        )
      ),
      selected_accounts AS MATERIALIZED (
        SELECT
          input.line_number,
          input.account_id,
          input.debit,
          input.credit,
          input.memo
        FROM input
        INNER JOIN v9.finance_accounts AS account
          ON account.id = input.account_id
          AND account.organization_id = ${c.organizationId}
          AND account.status = 'active'
          AND account.is_postable = true
          AND NOT EXISTS (
            SELECT 1
            FROM v9.finance_cash_accounts AS cash_account
            WHERE cash_account.organization_id = account.organization_id
              AND cash_account.ledger_account_id = account.id
              AND cash_account.status <> 'active'
          )
          AND (
            account.account_type <> 'beban'
            OR ${r} = ''
            OR EXISTS (
              SELECT 1
              FROM v9.finance_budget_lines AS budget_line
              WHERE budget_line.organization_id = account.organization_id
                AND budget_line.budget_id = NULLIF(${r}, '')::uuid
                AND budget_line.account_id = account.id
            )
          )
      ),
      valid_budget AS MATERIALIZED (
        SELECT budget.id
        FROM v9.finance_budgets AS budget
        WHERE ${r} <> ''
          AND budget.id = NULLIF(${r}, '')::uuid
          AND budget.organization_id = ${c.organizationId}
          AND budget.status = 'approved'
          AND ${f}::date BETWEEN budget.period_start AND budget.period_end
      ),
      deleted_lines AS (
        DELETE FROM v9.finance_journal_lines AS line
        USING locked_journal
        WHERE line.journal_id = locked_journal.id
          AND line.organization_id = locked_journal.organization_id
          AND (SELECT count(*) FROM selected_accounts) = (SELECT count(*) FROM input)
        RETURNING line.id
      ),
      inserted_lines AS (
        INSERT INTO v9.finance_journal_lines (
          organization_id, journal_id, account_id, line_number, memo, debit, credit
        )
        SELECT
          locked_journal.organization_id,
          locked_journal.id,
          selected_accounts.account_id,
          selected_accounts.line_number,
          NULLIF(selected_accounts.memo, ''),
          selected_accounts.debit,
          selected_accounts.credit
        FROM locked_journal
        CROSS JOIN selected_accounts
        WHERE (SELECT count(*) FROM selected_accounts) = (SELECT count(*) FROM input)
          AND (SELECT count(*) FROM deleted_lines) >= 0
        RETURNING journal_id, debit, credit
      ),
      totals AS (
        SELECT
          journal_id,
          sum(debit)::numeric(18,2) AS debit_total,
          sum(credit)::numeric(18,2) AS credit_total,
          count(*)::int AS line_count
        FROM inserted_lines
        GROUP BY journal_id
      ),
      changed AS (
        UPDATE v9.finance_journals AS journal
        SET
          journal_date = ${f}::date,
          description = ${j},
          source_type = ${k},
          source_reference = NULLIF(${l}, ''),
          budget_id = NULLIF(${r}, '')::uuid,
          total_debit = totals.debit_total,
          total_credit = totals.credit_total,
          updated_at = now()
        FROM locked_journal
        INNER JOIN totals ON totals.journal_id = locked_journal.id
        WHERE journal.id = locked_journal.id
          AND journal.organization_id = locked_journal.organization_id
          AND journal.status = 'draft'
          AND totals.line_count = (SELECT count(*) FROM input)
          AND (${r} = '' OR EXISTS (SELECT 1 FROM valid_budget))
        RETURNING journal.id, journal.organization_id, journal.reference_no,
          journal.journal_date, journal.description, journal.status,
          journal.total_debit, journal.total_credit
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${c.userId},
          'finance_journal.draft_updated',
          'finance_journal',
          id::text,
          jsonb_build_object('reference_no', reference_no, 'journal_date', journal_date,
            'description', description, 'status', status,
            'total_debit', total_debit, 'total_credit', total_credit)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;u=1===(0,g._)(b).length}catch(a){w("finance-journal-draft-update",a),(0,e.redirect)(q("error",d))}u||(0,e.redirect)(q("journal-not-draft-or-account-unavailable",d)),x(),(0,e.redirect)(q("journal-updated",d))}async function K(a){let b,d=await (0,h.H)("finance:read");(0,i._)(d,"finance:journal:write")||(0,e.redirect)("/app");let f=String(a.get("journal_id")??"").trim(),j=String(a.get("journal_date")??"").trim(),k=p(String(a.get("reason")??""));(!n(f)||!o(j)||k.length<3||k.length>400)&&(0,e.redirect)(q("invalid-reversal",f));try{let a=(0,g.y)(),e=await a`
      WITH original AS MATERIALIZED (
        SELECT
          journal.id,
          journal.organization_id,
          journal.reference_no,
          journal.description,
          journal.budget_id
        FROM v9.finance_journals AS journal
        WHERE journal.id = ${f}
          AND journal.organization_id = ${d.organizationId}
          AND journal.status = 'posted'
          AND journal.source_type <> 'reversal'
          AND NOT EXISTS (
            SELECT 1
            FROM v9.finance_journals AS existing_reversal
            WHERE existing_reversal.reversal_of_id = journal.id
              AND existing_reversal.organization_id = journal.organization_id
          )
        FOR UPDATE
      ),
      original_lines AS MATERIALIZED (
        SELECT
          line.account_id,
          line.line_number,
          line.memo,
          line.debit,
          line.credit
        FROM v9.finance_journal_lines AS line
        INNER JOIN original
          ON original.id = line.journal_id
          AND original.organization_id = line.organization_id
      ),
      inserted AS (
        INSERT INTO v9.finance_journals (
          organization_id, journal_date, description, source_type,
          source_reference, budget_id, idempotency_key, status, reversal_of_id, created_by
        )
        SELECT
          original.organization_id,
          ${j}::date,
          'Pembalik ' || original.reference_no || ': ' || ${k},
          'reversal',
          original.reference_no,
          original.budget_id,
          ${(0,c.randomUUID)()},
          'draft',
          original.id,
          ${d.userId}
        FROM original
        WHERE (SELECT count(*) FROM original_lines) >= 2
        RETURNING id, organization_id, reference_no, journal_date,
          description, status, reversal_of_id
      ),
      inserted_lines AS (
        INSERT INTO v9.finance_journal_lines (
          organization_id, journal_id, account_id, line_number, memo, debit, credit
        )
        SELECT
          inserted.organization_id,
          inserted.id,
          original_lines.account_id,
          original_lines.line_number,
          concat_ws(' · ', 'Pembalik', NULLIF(original_lines.memo, '')),
          original_lines.credit,
          original_lines.debit
        FROM inserted
        CROSS JOIN original_lines
        RETURNING journal_id, debit, credit
      ),
      totals AS (
        SELECT
          journal_id,
          sum(debit)::numeric(18,2) AS debit_total,
          sum(credit)::numeric(18,2) AS credit_total,
          count(*)::int AS line_count
        FROM inserted_lines
        GROUP BY journal_id
      ),
      updated AS (
        UPDATE v9.finance_journals AS journal
        SET
          total_debit = totals.debit_total,
          total_credit = totals.credit_total,
          updated_at = now()
        FROM inserted
        INNER JOIN totals ON totals.journal_id = inserted.id
        WHERE journal.id = inserted.id
          AND journal.organization_id = inserted.organization_id
          AND totals.line_count = (SELECT count(*) FROM original_lines)
        RETURNING journal.id, journal.organization_id, journal.reference_no,
          journal.journal_date, journal.description, journal.status,
          journal.total_debit, journal.total_credit, journal.reversal_of_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${d.userId},
          'finance_journal.reversal_draft_created',
          'finance_journal',
          id::text,
          jsonb_build_object('reference_no', reference_no, 'journal_date', journal_date,
            'description', description, 'status', status, 'total_debit', total_debit,
            'total_credit', total_credit, 'reversal_of_id', reversal_of_id)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id, updated.reference_no
      FROM updated
      INNER JOIN audit ON true
    `;b=(0,g._)(e)[0]}catch(a){w("finance-journal-reversal-create",a),(a instanceof Error?a.message.toLowerCase():"").includes("finance_journals_reversal_of_id_key")&&(0,e.redirect)(q("reversal-already-exists",f)),(0,e.redirect)(q("reversal-error",f))}b||(0,e.redirect)(q("reversal-not-eligible",f)),x(),(0,e.redirect)(q("reversal-draft-created",b.id))}async function L(a){let b,c=await (0,h.H)("finance:read");(0,i._)(c,"finance:budget:write")||(0,e.redirect)("/app");let d=p(String(a.get("budget_code")??"")),f=p(String(a.get("title")??"")),j=Number(a.get("fiscal_year")),k=String(a.get("period_start")??"").trim(),l=String(a.get("period_end")??"").trim(),m=p(String(a.get("funding_source")??"")),n=p(String(a.get("responsible_label")??"")),q=String(a.get("notes")??"").trim(),r=v(String(a.get("lines_json")??"[]"));(!/^[A-Za-z0-9][A-Za-z0-9._/-]{2,39}$/.test(d)||f.length<3||f.length>180||!Number.isInteger(j)||j<2e3||j>2100||!o(k)||!o(l)||k>l||m.length>160||n.length>160||q.length>2e3||!r)&&(0,e.redirect)(s("invalid"));try{let a=(0,g.y)(),h=await a`
      WITH inserted AS (
        INSERT INTO v9.finance_budgets (
          organization_id, budget_code, title, fiscal_year,
          period_start, period_end, funding_source, responsible_label,
          notes, status, created_by
        )
        VALUES (
          ${c.organizationId}, ${d}, ${f}, ${j},
          ${k}::date, ${l}::date,
          NULLIF(${m}, ''), NULLIF(${n}, ''),
          NULLIF(${q}, ''), 'draft', ${c.userId}
        )
        RETURNING id, organization_id, budget_code, title, fiscal_year,
          period_start, period_end, funding_source, responsible_label, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId}, 'finance_budget.created',
          'finance_budget', id::text,
          jsonb_build_object(
            'budget_code', budget_code, 'title', title, 'fiscal_year', fiscal_year,
            'period_start', period_start, 'period_end', period_end,
            'funding_source', funding_source, 'responsible_label', responsible_label,
            'status', status
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id, inserted.budget_code AS reference_no
      FROM inserted INNER JOIN audit ON true
    `;(b=(0,g._)(h)[0])||(0,e.redirect)(s("invalid"));let i=await a`
      WITH input AS MATERIALIZED (
        SELECT item.line_number, item.account_id, item.description,
          item.planned_amount, item.note
        FROM jsonb_to_recordset(${JSON.stringify(r)}::jsonb) AS item(
          line_number smallint, account_id uuid, description text,
          planned_amount numeric, note text
        )
      ),
      eligible AS MATERIALIZED (
        SELECT input.*
        FROM input
        INNER JOIN v9.finance_accounts AS account
          ON account.id = input.account_id
          AND account.organization_id = ${c.organizationId}
          AND account.account_type = 'beban'
          AND account.normal_balance = 'debit'
          AND account.status = 'active'
          AND account.is_postable = true
      ),
      inserted AS (
        INSERT INTO v9.finance_budget_lines (
          organization_id, budget_id, line_number, account_id,
          description, planned_amount, note
        )
        SELECT
          ${c.organizationId}, ${b.id}::uuid,
          eligible.line_number, eligible.account_id, eligible.description,
          eligible.planned_amount, NULLIF(eligible.note, '')
        FROM eligible
        WHERE (SELECT count(*) FROM eligible) = (SELECT count(*) FROM input)
        RETURNING id
      )
      SELECT count(*)::int AS inserted_count FROM inserted
    `;Number((0,g._)(i)[0]?.inserted_count??0)!==r.length&&(0,e.redirect)(s("lines-invalid",b.id))}catch(a){w("finance-budget-create",a),(a instanceof Error?a.message.toLowerCase():"").includes("finance_budgets_organization_id_budget_code_key")&&(0,e.redirect)(s("duplicate-code")),(0,e.redirect)(s(b?"lines-invalid":"error",b?.id))}x(),(0,e.redirect)(s("budget-created",b.id))}async function M(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:budget:write")||(0,e.redirect)("/app");let c=String(a.get("budget_id")??"").trim(),d=p(String(a.get("budget_code")??"")),f=p(String(a.get("title")??"")),j=Number(a.get("fiscal_year")),k=String(a.get("period_start")??"").trim(),l=String(a.get("period_end")??"").trim(),m=p(String(a.get("funding_source")??"")),q=p(String(a.get("responsible_label")??"")),r=String(a.get("notes")??"").trim(),t=v(String(a.get("lines_json")??"[]"));(!n(c)||!/^[A-Za-z0-9][A-Za-z0-9._/-]{2,39}$/.test(d)||f.length<3||f.length>180||!Number.isInteger(j)||j<2e3||j>2100||!o(k)||!o(l)||k>l||m.length>160||q.length>160||r.length>2e3||!t)&&(0,e.redirect)(s("invalid",c));let u=!1;try{let a=(0,g.y)(),e=await a`
      WITH locked_budget AS MATERIALIZED (
        SELECT budget.id, budget.organization_id
        FROM v9.finance_budgets AS budget
        WHERE budget.id = ${c}
          AND budget.organization_id = ${b.organizationId}
          AND budget.created_by = ${b.userId}
          AND budget.status = 'draft'
        FOR UPDATE
      ),
      input AS MATERIALIZED (
        SELECT item.line_number, item.account_id, item.description,
          item.planned_amount, item.note
        FROM jsonb_to_recordset(${JSON.stringify(t)}::jsonb) AS item(
          line_number smallint, account_id uuid, description text,
          planned_amount numeric, note text
        )
      ),
      eligible AS MATERIALIZED (
        SELECT input.*
        FROM input
        INNER JOIN v9.finance_accounts AS account
          ON account.id = input.account_id
          AND account.organization_id = ${b.organizationId}
          AND account.account_type = 'beban'
          AND account.normal_balance = 'debit'
          AND account.status = 'active'
          AND account.is_postable = true
      ),
      deleted AS (
        DELETE FROM v9.finance_budget_lines AS line
        USING locked_budget
        WHERE line.budget_id = locked_budget.id
          AND line.organization_id = locked_budget.organization_id
          AND (SELECT count(*) FROM eligible) = (SELECT count(*) FROM input)
        RETURNING line.id
      ),
      inserted AS (
        INSERT INTO v9.finance_budget_lines (
          organization_id, budget_id, line_number, account_id,
          description, planned_amount, note
        )
        SELECT
          locked_budget.organization_id, locked_budget.id,
          eligible.line_number, eligible.account_id, eligible.description,
          eligible.planned_amount, NULLIF(eligible.note, '')
        FROM locked_budget
        CROSS JOIN eligible
        WHERE (SELECT count(*) FROM eligible) = (SELECT count(*) FROM input)
          AND (SELECT count(*) FROM deleted) >= 0
        RETURNING id
      ),
      changed AS (
        UPDATE v9.finance_budgets AS budget
        SET budget_code = ${d},
          title = ${f},
          fiscal_year = ${j},
          period_start = ${k}::date,
          period_end = ${l}::date,
          funding_source = NULLIF(${m}, ''),
          responsible_label = NULLIF(${q}, ''),
          notes = NULLIF(${r}, ''),
          updated_at = now()
        FROM locked_budget
        WHERE budget.id = locked_budget.id
          AND budget.organization_id = locked_budget.organization_id
          AND (SELECT count(*) FROM inserted) = (SELECT count(*) FROM input)
        RETURNING budget.id, budget.organization_id, budget.budget_code, budget.title,
          budget.fiscal_year, budget.period_start, budget.period_end,
          budget.funding_source, budget.responsible_label, budget.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_budget.draft_updated',
          'finance_budget', id::text,
          jsonb_build_object('budget_code', budget_code, 'title', title,
            'fiscal_year', fiscal_year, 'period_start', period_start,
            'period_end', period_end, 'funding_source', funding_source,
            'responsible_label', responsible_label, 'status', status)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id FROM changed INNER JOIN audit ON true
    `;u=1===(0,g._)(e).length}catch(a){w("finance-budget-update",a),(a instanceof Error?a.message.toLowerCase():"").includes("finance_budgets_organization_id_budget_code_key")&&(0,e.redirect)(s("duplicate-code",c)),(0,e.redirect)(s("update-error",c))}u||(0,e.redirect)(s("not-draft-or-account-unavailable",c)),x(),(0,e.redirect)(s("budget-updated",c))}async function N(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:budget:write")||(0,e.redirect)("/app");let c=String(a.get("budget_id")??"").trim();n(c)||(0,e.redirect)(s("invalid",c));let d=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_budgets AS budget
        SET status = 'submitted',
          submitted_by = ${b.userId},
          submitted_at = now(),
          updated_at = now()
        WHERE budget.id = ${c}
          AND budget.organization_id = ${b.organizationId}
          AND budget.status = 'draft'
          AND budget.created_by = ${b.userId}
          AND EXISTS (
            SELECT 1 FROM v9.finance_budget_lines AS line
            WHERE line.budget_id = budget.id
              AND line.organization_id = budget.organization_id
          )
        RETURNING budget.id, budget.organization_id, budget.budget_code,
          budget.title, budget.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_budget.submitted',
          'finance_budget', id::text,
          jsonb_build_object('budget_code', budget_code, 'title', title, 'status', status)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;d=1===(0,g._)(e).length}catch(a){w("finance-budget-submit",a),(0,e.redirect)(s("submit-error",c))}d||(0,e.redirect)(s("submit-blocked",c)),x(),(0,e.redirect)(s("budget-submitted",c))}async function O(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:budget:approve")||(0,e.redirect)("/app");let c=String(a.get("budget_id")??"").trim(),d=String(a.get("decision")??"").trim(),f=String(a.get("review_note")??"").trim();(!n(c)||!["approved","rejected"].includes(d)||"rejected"===d&&f.length<3||f.length>2e3)&&(0,e.redirect)(s("invalid-review",c));let j=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_budgets AS budget
        SET status = ${d},
          approved_by = CASE WHEN ${d} = 'approved' THEN ${b.userId}::uuid ELSE NULL END,
          approved_at = CASE WHEN ${d} = 'approved' THEN now() ELSE NULL END,
          rejected_by = CASE WHEN ${d} = 'rejected' THEN ${b.userId}::uuid ELSE NULL END,
          rejected_at = CASE WHEN ${d} = 'rejected' THEN now() ELSE NULL END,
          review_note = CASE WHEN ${d} = 'rejected' THEN ${f} ELSE NULL END,
          updated_at = now()
        WHERE budget.id = ${c}
          AND budget.organization_id = ${b.organizationId}
          AND budget.status = 'submitted'
          AND budget.created_by <> ${b.userId}
        RETURNING budget.id, budget.organization_id, budget.budget_code,
          budget.title, budget.status, budget.created_by,
          budget.approved_by, budget.rejected_by, budget.review_note
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_budget.' || status,
          'finance_budget', id::text,
          jsonb_build_object('budget_code', budget_code, 'title', title,
            'status', status, 'created_by', created_by,
            'approved_by', approved_by, 'rejected_by', rejected_by,
            'review_note', review_note)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;j=1===(0,g._)(e).length}catch(a){w("finance-budget-review",a),(0,e.redirect)(s("review-error",c))}j||(0,e.redirect)(s("review-not-eligible",c)),x(),(0,e.redirect)(s("approved"===d?"budget-approved":"budget-rejected",c))}async function P(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:budget:write")||(0,e.redirect)("/app");let c=String(a.get("budget_id")??"").trim();n(c)||(0,e.redirect)(s("invalid",c));let d=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_budgets AS budget
        SET status = 'draft',
          submitted_by = NULL,
          submitted_at = NULL,
          rejected_by = NULL,
          rejected_at = NULL,
          review_note = NULL,
          updated_at = now()
        WHERE budget.id = ${c}
          AND budget.organization_id = ${b.organizationId}
          AND budget.status = 'rejected'
          AND budget.created_by = ${b.userId}
        RETURNING budget.id, budget.organization_id, budget.budget_code, budget.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_budget.reopened',
          'finance_budget', id::text,
          jsonb_build_object('budget_code', budget_code, 'status', status)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;d=1===(0,g._)(e).length}catch(a){w("finance-budget-reopen",a),(0,e.redirect)(s("reopen-error",c))}d||(0,e.redirect)(s("reopen-not-eligible",c)),x(),(0,e.redirect)(s("budget-reopened",c))}async function Q(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:budget:approve")||(0,e.redirect)("/app");let c=String(a.get("budget_id")??"").trim();n(c)||(0,e.redirect)(s("invalid",c));let d=!1;try{let a=(0,g.y)(),e=await a`
      WITH updated AS (
        UPDATE v9.finance_budgets AS budget
        SET status = 'closed',
          closed_by = ${b.userId},
          closed_at = now(),
          updated_at = now()
        WHERE budget.id = ${c}
          AND budget.organization_id = ${b.organizationId}
          AND budget.status = 'approved'
          AND NOT EXISTS (
            SELECT 1
            FROM v9.finance_journals AS journal
            WHERE journal.organization_id = budget.organization_id
              AND journal.budget_id = budget.id
              AND journal.status <> 'posted'
          )
        RETURNING budget.id, budget.organization_id, budget.budget_code, budget.title, budget.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'finance_budget.closed',
          'finance_budget', id::text,
          jsonb_build_object('budget_code', budget_code, 'title', title, 'status', status)
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;d=1===(0,g._)(e).length}catch(a){w("finance-budget-close",a),(0,e.redirect)(s("close-error",c))}d||(0,e.redirect)(s("close-blocked",c)),x(),(0,e.redirect)(s("budget-closed",c))}async function R(a){let b,c=await (0,h.H)("finance:read");(0,i._)(c,"finance:journal:write")||(0,e.redirect)("/app");let f=String(a.get("journal_id")??"").trim(),j=String(a.get("membership_id")??"").trim(),k=Number(String(a.get("allocation_amount")??"").trim()),l=p(String(a.get("note")??""));(!n(f)||!n(j)||!Number.isFinite(k)||k<=0||Math.round(100*k)!==100*k||k>1e16||l.length>1e3)&&(0,e.redirect)("/app/keuangan/iuran?result=allocation-invalid");try{let a=(0,g.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.finance_contribution_allocations (
          organization_id, journal_id, membership_id, allocation_amount,
          note, created_by, updated_by
        )
        VALUES (
          ${c.organizationId}, ${f}, ${j},
          ${k}, NULLIF(${l}, ''), ${c.userId}, ${c.userId}
        )
        RETURNING id, organization_id, journal_id, membership_id,
          allocation_amount, note
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${c.userId},
          'finance_contribution_allocation.created',
          'finance_contribution_allocation', id::text,
          jsonb_build_object(
            'journal_id', journal_id,
            'membership_id', membership_id,
            'allocation_amount', allocation_amount,
            'note', note
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id FROM inserted INNER JOIN audit ON true
    `;b=(0,g._)(d)[0]}catch(b){w("finance-contribution-allocation-create",b);let a=b instanceof Error?b.message.toLowerCase():"";a.includes("finance_contribution_allocations_organization_id_journal_id_membership_id_key")&&(0,e.redirect)("/app/keuangan/iuran?result=allocation-already-exists"),a.includes("exceed the posted contribution revenue")&&(0,e.redirect)("/app/keuangan/iuran?result=allocation-exceeds"),(0,e.redirect)("/app/keuangan/iuran?result=allocation-blocked")}b||(0,e.redirect)("/app/keuangan/iuran?result=allocation-blocked"),x(),(0,d.revalidatePath)("/app/anggota/kontribusi"),(0,e.redirect)("/app/keuangan/iuran?result=allocation-created")}async function S(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:journal:write")||(0,e.redirect)("/app");let c=String(a.get("allocation_id")??"").trim(),f=String(a.get("membership_id")??"").trim(),j=Number(String(a.get("allocation_amount")??"").trim()),k=p(String(a.get("correction_note")??""));(!n(c)||!n(f)||!Number.isFinite(j)||j<=0||Math.round(100*j)!==100*j||j>1e16||k.length<3||k.length>1e3)&&(0,e.redirect)("/app/keuangan/iuran?result=allocation-invalid");let l=!1;try{let a=(0,g.y)(),d=await a`
      WITH before_row AS MATERIALIZED (
        SELECT allocation.id, allocation.organization_id, allocation.journal_id,
          allocation.membership_id, allocation.allocation_amount, allocation.note
        FROM v9.finance_contribution_allocations AS allocation
        WHERE allocation.id = ${c}
          AND allocation.organization_id = ${b.organizationId}
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.finance_contribution_allocations AS allocation
        SET membership_id = ${f},
          allocation_amount = ${j},
          note = ${k},
          updated_by = ${b.userId},
          updated_at = now()
        FROM before_row
        WHERE allocation.id = before_row.id
          AND allocation.organization_id = before_row.organization_id
        RETURNING allocation.id, allocation.organization_id, allocation.journal_id,
          allocation.membership_id, allocation.allocation_amount, allocation.note
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT
          updated.organization_id,
          ${b.userId},
          'finance_contribution_allocation.corrected',
          'finance_contribution_allocation',
          updated.id::text,
          jsonb_build_object(
            'membership_id', before_row.membership_id,
            'allocation_amount', before_row.allocation_amount,
            'note', before_row.note
          ),
          jsonb_build_object(
            'membership_id', updated.membership_id,
            'allocation_amount', updated.allocation_amount,
            'note', updated.note
          )
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;l=1===(0,g._)(d).length}catch(a){w("finance-contribution-allocation-update",a),(a instanceof Error?a.message.toLowerCase():"").includes("exceed the posted contribution revenue")&&(0,e.redirect)("/app/keuangan/iuran?result=allocation-exceeds"),(0,e.redirect)("/app/keuangan/iuran?result=allocation-correction-blocked")}l||(0,e.redirect)("/app/keuangan/iuran?result=allocation-correction-blocked"),x(),(0,d.revalidatePath)("/app/anggota/kontribusi"),(0,e.redirect)("/app/keuangan/iuran?result=allocation-corrected")}async function T(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:journal:write")||(0,e.redirect)("/app");let c=String(a.get("payment_id")??"").trim(),f=String(a.get("journal_id")??"").trim();n(c)&&n(f)||(0,e.redirect)("/app/keuangan/penerimaan?result=payment-link-invalid");let j=!1;try{let a=(0,g.y)(),d=await a`
      WITH before_row AS MATERIALIZED (
        SELECT
          payment.id,
          payment.organization_id,
          payment.reference_no,
          payment.amount,
          payment.finance_journal_id
        FROM v9.business_order_payments AS payment
        WHERE payment.id = ${c}
          AND payment.organization_id = ${b.organizationId}
          AND payment.finance_journal_id IS NULL
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.business_order_payments AS payment
        SET
          finance_journal_id = journal.id,
          linked_by = ${b.userId},
          linked_at = now()
        FROM before_row
        INNER JOIN v9.finance_journals AS journal
          ON journal.id = ${f}
          AND journal.organization_id = before_row.organization_id
          AND journal.source_type = 'sale'
          AND journal.source_reference = before_row.reference_no
          AND journal.status = 'posted'
        WHERE payment.id = before_row.id
          AND payment.organization_id = before_row.organization_id
          AND payment.finance_journal_id IS NULL
        RETURNING
          payment.id,
          payment.organization_id,
          payment.reference_no,
          payment.amount,
          payment.order_id,
          payment.finance_journal_id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id,
          actor_user_id,
          action,
          entity_type,
          entity_id,
          before_state,
          after_state
        )
        SELECT
          updated.organization_id,
          ${b.userId},
          'business_order_payment.journal_linked',
          'business_order_payment',
          updated.id::text,
          jsonb_build_object(
            'reference_no', updated.reference_no,
            'amount', updated.amount,
            'finance_journal_id', NULL
          ),
          jsonb_build_object(
            'reference_no', updated.reference_no,
            'amount', updated.amount,
            'order_id', updated.order_id,
            'finance_journal_id', updated.finance_journal_id
          )
        FROM updated
        RETURNING id
      )
      SELECT updated.id::text AS id
      FROM updated
      INNER JOIN audit ON true
    `;j=1===(0,g._)(d).length}catch(a){w("business-order-payment-journal-link",a),(0,e.redirect)("/app/keuangan/penerimaan?result=payment-link-mismatch")}j||(0,e.redirect)("/app/keuangan/penerimaan?result=payment-link-stale"),x(),(0,d.revalidatePath)("/app/pos"),(0,d.revalidatePath)("/app/bidang/usaha/pesanan"),(0,e.redirect)("/app/keuangan/penerimaan?result=payment-linked")}async function U(a){let b,c=await (0,h.H)("finance:read");(0,i._)(c,"finance:period:write")||(0,e.redirect)("/app");let d=p(String(a.get("period_code")??"")).toUpperCase(),f=p(String(a.get("title")??"")),j=String(a.get("date_start")??"").trim(),k=String(a.get("date_end")??"").trim();(!/^[A-Z0-9][A-Z0-9._/-]{1,39}$/.test(d)||f.length<3||f.length>160||!o(j)||!o(k)||j>k)&&(0,e.redirect)(u("period-invalid"));try{let a=(0,g.y)(),e=await a`
      WITH created AS (
        INSERT INTO v9.finance_periods (
          organization_id, period_code, title, date_start, date_end,
          status, created_by, updated_by
        )
        VALUES (
          ${c.organizationId}, ${d}, ${f},
          ${j}::date, ${k}::date,
          'open', ${c.userId}, ${c.userId}
        )
        RETURNING id, organization_id, period_code, title, date_start,
          date_end, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id, ${c.userId}, 'finance_period.created',
          'finance_period', id::text,
          jsonb_build_object(
            'period_code', period_code,
            'title', title,
            'date_start', date_start,
            'date_end', date_end,
            'status', status
          )
        FROM created
        RETURNING id
      )
      SELECT created.id::text AS id FROM created INNER JOIN audit ON true
    `;b=(0,g._)(e)[0]}catch(b){w("finance-period-create",b);let a=b instanceof Error?b.message.toLowerCase():"";a.includes("cannot overlap an existing period")&&(0,e.redirect)(u("period-overlap")),a.includes("finance_periods_organization_id_period_code_key")&&(0,e.redirect)(u("period-code-exists")),a.includes("existing unposted journals")&&(0,e.redirect)(u("period-first-journals-open")),(0,e.redirect)(u("period-create-blocked"))}b||(0,e.redirect)(u("period-create-blocked")),x(),(0,e.redirect)(u("period-created"))}async function V(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:period:close")||(0,e.redirect)("/app");let c=String(a.get("period_id")??"").trim(),d=p(String(a.get("close_note")??""));(!n(c)||d.length<3||d.length>1e3)&&(0,e.redirect)(u("period-close-invalid"));let f=!1;try{let a=(0,g.y)(),e=await a`
      WITH before_row AS MATERIALIZED (
        SELECT
          period.id, period.organization_id, period.period_code, period.title,
          period.date_start, period.date_end, period.status, period.created_by
        FROM v9.finance_periods AS period
        WHERE period.id = ${c}
          AND period.organization_id = ${b.organizationId}
          AND period.status = 'open'
          AND period.created_by <> ${b.userId}
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.finance_periods AS period
        SET
          status = 'closed',
          closed_by = ${b.userId},
          closed_at = now(),
          close_note = ${d},
          updated_by = ${b.userId},
          updated_at = now()
        FROM before_row
        WHERE period.id = before_row.id
          AND period.organization_id = before_row.organization_id
        RETURNING period.id, period.organization_id, period.period_code,
          period.title, period.date_start, period.date_end, period.status,
          period.closed_by, period.closed_at, period.close_note
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT
          updated.organization_id, ${b.userId}, 'finance_period.closed',
          'finance_period', updated.id::text,
          jsonb_build_object('status', before_row.status),
          jsonb_build_object(
            'period_code', updated.period_code,
            'title', updated.title,
            'date_start', updated.date_start,
            'date_end', updated.date_end,
            'status', updated.status,
            'closed_at', updated.closed_at,
            'close_note', updated.close_note
          )
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;f=1===(0,g._)(e).length}catch(b){w("finance-period-close",b);let a=b instanceof Error?b.message.toLowerCase():"";a.includes("another authorized user")&&(0,e.redirect)(u("period-close-needs-second-person")),a.includes("all journals in the period must be posted")&&(0,e.redirect)(u("period-has-unposted-journals")),(0,e.redirect)(u("period-close-blocked"))}f||(0,e.redirect)(u("period-close-stale")),x(),(0,e.redirect)(u("period-closed"))}async function W(a){let b=await (0,h.H)("finance:read");(0,i._)(b,"finance:period:close")||(0,e.redirect)("/app");let c=String(a.get("period_id")??"").trim(),d=p(String(a.get("reopen_note")??""));(!n(c)||d.length<3||d.length>1e3)&&(0,e.redirect)(u("period-reopen-invalid"));let f=!1;try{let a=(0,g.y)(),e=await a`
      WITH before_row AS MATERIALIZED (
        SELECT
          period.id, period.organization_id, period.period_code, period.title,
          period.status, period.closed_by, period.closed_at, period.close_note
        FROM v9.finance_periods AS period
        WHERE period.id = ${c}
          AND period.organization_id = ${b.organizationId}
          AND period.status = 'closed'
          AND period.closed_by <> ${b.userId}
        FOR UPDATE
      ),
      updated AS (
        UPDATE v9.finance_periods AS period
        SET
          status = 'open',
          closed_by = NULL,
          closed_at = NULL,
          close_note = NULL,
          reopened_by = ${b.userId},
          reopened_at = now(),
          reopen_note = ${d},
          updated_by = ${b.userId},
          updated_at = now()
        FROM before_row
        WHERE period.id = before_row.id
          AND period.organization_id = before_row.organization_id
        RETURNING period.id, period.organization_id, period.period_code,
          period.title, period.status, period.reopened_by, period.reopened_at,
          period.reopen_note
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id,
          before_state, after_state
        )
        SELECT
          updated.organization_id, ${b.userId}, 'finance_period.reopened',
          'finance_period', updated.id::text,
          jsonb_build_object(
            'status', before_row.status,
            'closed_by', before_row.closed_by,
            'closed_at', before_row.closed_at,
            'close_note', before_row.close_note
          ),
          jsonb_build_object(
            'period_code', updated.period_code,
            'title', updated.title,
            'status', updated.status,
            'reopened_at', updated.reopened_at,
            'reopen_note', updated.reopen_note
          )
        FROM updated
        INNER JOIN before_row ON before_row.id = updated.id
        RETURNING id
      )
      SELECT updated.id::text AS id FROM updated INNER JOIN audit ON true
    `;f=1===(0,g._)(e).length}catch(a){w("finance-period-reopen",a),(a instanceof Error?a.message.toLowerCase():"").includes("different authorized user")&&(0,e.redirect)(u("period-reopen-needs-second-person")),(0,e.redirect)(u("period-reopen-blocked"))}f||(0,e.redirect)(u("period-reopen-stale")),x(),(0,e.redirect)(u("period-reopened"))}(0,j.ensureServerEntryExports)([y,z,A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W]),(0,b.registerServerReference)(y,"002757c5d396c74ec14b780474426fd50f33ffb722",null),(0,b.registerServerReference)(z,"4079a92a3721d790f996cf0d1f29bdd588f6294db4",null),(0,b.registerServerReference)(A,"40881ad5d4be5b079bcfaf0a15b50ae3f5dc96e756",null),(0,b.registerServerReference)(B,"40e5cb7cedf262d591a8797ef72f8f317d46cec148",null),(0,b.registerServerReference)(C,"401fea8e63d2ca9deeca890793e5e83d73ef75c762",null),(0,b.registerServerReference)(D,"4031aa33b5c11fb9e64707222f499a3ee0be657166",null),(0,b.registerServerReference)(E,"4072ffe997cf89d2099a666fdb9853414d5c505957",null),(0,b.registerServerReference)(F,"404c0d93c34509b3cd924932a92e5a84b027be69cb",null),(0,b.registerServerReference)(G,"40be57fed4f4b6d98be4bd64f6b9a2b36047319b74",null),(0,b.registerServerReference)(H,"40a2c72cf767b63315e9a7dfa1b1d329e18334d27d",null),(0,b.registerServerReference)(I,"4069c8105975b6fff9168386cf59e66a7f198a428c",null),(0,b.registerServerReference)(J,"4047fd70a21742a195e7da2cc4bcef8e520584395c",null),(0,b.registerServerReference)(K,"40ae98cc6296c43fdd4d777bf9838cc538fe41e991",null),(0,b.registerServerReference)(L,"409f7da3705039ae978564ab37e3ece0ab324a7c82",null),(0,b.registerServerReference)(M,"408e5125e33c32e7c2057282a86bd48efe65fafa22",null),(0,b.registerServerReference)(N,"4082f8436d5f1db838597cf480d56d81226c6873a0",null),(0,b.registerServerReference)(O,"4067d1406fa4ec8af2d0801fc42619064141e8f34f",null),(0,b.registerServerReference)(P,"40b1051e986b2419c8f3f1ad849639f8bb4ab28d81",null),(0,b.registerServerReference)(Q,"402317d7a23e8f66e621149ad278f3d5ef1bd05a3a",null),(0,b.registerServerReference)(R,"40f0adfb10df53a01aedbd891ec712e49f27b4c41b",null),(0,b.registerServerReference)(S,"40693ffa8d4a9e8f760d71a5df88b4e597b90ae700",null),(0,b.registerServerReference)(T,"40c9ae63884b233dc8e96772e85de0f66166ddb933",null),(0,b.registerServerReference)(U,"4007dba0ba64cd0c05d35c2ee2fc4b1fb0140f0003",null),(0,b.registerServerReference)(V,"40712d6f50cb86dc2029911ea1f92a03719ad63653",null),(0,b.registerServerReference)(W,"40d71d2b154bf1355e44c179c8b6e73f724ea04dee",null),a.s(["u",0,Q,"r",0,V,"U",0,z,"$",0,L,"E",0,C,"t",0,R,"O",0,E,"S",0,U,"V",0,K,"v",0,T,"w",0,y,"x",0,H,"j",0,W,"p",0,P,"C",0,I,"y",0,O,"a",0,G,"F",0,N,"X",0,F,"I",0,A,"g",0,M,"c",0,J,"n",0,B,"z",0,D,"K",0,S],19447)}];

//# sourceMappingURL=src_app_actions_finance_ts_1w7tvm7p_2xuy._.js.map