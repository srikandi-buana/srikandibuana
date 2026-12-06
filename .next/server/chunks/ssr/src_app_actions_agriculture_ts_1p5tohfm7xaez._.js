module.exports=[67618,a=>{"use strict";var b=a.i(37936),c=a.i(18558);a.i(70396);var d=a.i(73727),e=a.i(61469),f=a.i(49529),g=a.i(72288);function h(a){return/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a)}function i(a){if(!/^\d{4}-\d{2}-\d{2}$/.test(a))return!1;let b=new Date(`${a}T00:00:00Z`);return!Number.isNaN(b.getTime())&&b.toISOString().slice(0,10)===a}function j(a){return a.trim().replace(/\s+/g," ")}function k(a,b){console.error(`[${a}] Operation failed:`,b instanceof Error?b.message:"Unknown error")}function l(a){return`/app/bidang/pertanian/data?result=${a}`}function m(a){(0,g._)(a,"field:pertanian:data:write")||(0,d.redirect)("/app")}function n(){(0,c.revalidatePath)("/app/bidang/pertanian"),(0,c.revalidatePath)("/app/bidang/pertanian/data"),(0,c.revalidatePath)("/app/bidang/pertanian/rencana"),(0,c.revalidatePath)("/app/bidang/pertanian/laporan")}async function o(a){let b=await (0,f.H)("field:pertanian:manage");m(b);let c=j(String(a.get("plot_code")??"")),g=j(String(a.get("owner_label")??"")),i=String(a.get("owner_membership_id")??"").trim(),o=j(String(a.get("hamlet")??"")),p=j(String(a.get("village")??"")),q=j(String(a.get("commodity")??"")),r=j(String(a.get("land_use")??"")),s=Number(String(a.get("area_ha")??"").trim()),t=String(a.get("location_note")??"").trim();(c.length<2||c.length>60||g.length<2||g.length>160||i&&!h(i)||o.length>120||p.length<2||p.length>120||q.length<2||q.length>120||r.length>120||!Number.isFinite(s)||s<=0||s>1e5||t.length>1e3)&&(0,d.redirect)(l("invalid"));let u=!1;try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.agriculture_plots (
          organization_id, field_key, plot_code, owner_membership_id, owner_label,
          hamlet, village, commodity, land_use, area_ha, location_note, created_by, updated_by
        )
        SELECT
          application.organization_id,
          application.field_key,
          ${c},
          membership.id,
          COALESCE(person.full_name, ${g}),
          NULLIF(${o}, ''),
          ${p},
          ${q},
          NULLIF(${r}, ''),
          ${s},
          NULLIF(${t}, ''),
          ${b.userId},
          ${b.userId}
        FROM v9.field_applications AS application
        LEFT JOIN v9.memberships AS membership
          ON membership.id = NULLIF(${i}, '')::uuid
          AND membership.organization_id = application.organization_id
          AND membership.status = 'active'
        LEFT JOIN v9.people AS person ON person.id = membership.person_id
        WHERE application.organization_id = ${b.organizationId}
          AND application.field_key = 'pertanian'
          AND application.is_enabled = true
          AND (
            NULLIF(${i}, '') IS NULL
            OR membership.id IS NOT NULL
          )
        RETURNING id, organization_id, field_key, plot_code, owner_label, commodity, area_ha
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'agriculture_plot.created',
          'agriculture_plot',
          id::text,
          jsonb_build_object(
            'field_key', field_key,
            'plot_code', plot_code,
            'owner_label', owner_label,
            'commodity', commodity,
            'area_ha', area_ha
          )
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;u=1===(0,e._)(d).length}catch(a){k("agriculture-plot-create",a),(a instanceof Error?a.message.toLowerCase():"").includes("unique")&&(0,d.redirect)(l("duplicate")),(0,d.redirect)(l("error"))}u||(0,d.redirect)(l("member-unavailable")),n(),(0,d.redirect)(l("plot-created"))}async function p(a){let b=await (0,f.H)("field:pertanian:manage");m(b);let c=String(a.get("plot_id")??"").trim(),g=String(a.get("next_status")??"").trim();h(c)&&["active","paused","archived"].includes(g)||(0,d.redirect)(l("invalid"));let i=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.agriculture_plots AS plot
        SET
          status = ${g},
          updated_by = ${b.userId},
          updated_at = now()
        WHERE plot.id = ${c}
          AND plot.organization_id = ${b.organizationId}
          AND plot.field_key = 'pertanian'
          AND plot.status <> 'archived'
          AND (
            ${g} <> 'archived'
            OR NOT EXISTS (
              SELECT 1 FROM v9.agriculture_cycles AS cycle
              WHERE cycle.plot_id = plot.id
                AND cycle.organization_id = plot.organization_id
                AND cycle.status IN ('planned','planted','growing')
            )
          )
        RETURNING plot.id, plot.organization_id, plot.field_key, plot.plot_code, plot.status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'agriculture_plot.status.' || status,
          'agriculture_plot', id::text,
          jsonb_build_object('field_key', field_key, 'plot_code', plot_code, 'status', status)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      INNER JOIN audit ON true
    `;i=1===(0,e._)(d).length}catch(a){k("agriculture-plot-status",a),(0,d.redirect)(l("error"))}i||(0,d.redirect)(l("plot-stale-or-active-cycle")),n(),(0,d.redirect)(l("plot-updated"))}async function q(a){let b=await (0,f.H)("field:pertanian:manage");m(b);let c=String(a.get("plot_id")??"").trim(),g=j(String(a.get("crop_name")??"")),o=j(String(a.get("variety")??"")),p=j(String(a.get("season_label")??"")),q=String(a.get("planting_date")??"").trim(),r=String(a.get("planned_harvest_date")??"").trim(),s=String(a.get("notes")??"").trim();(!h(c)||g.length<2||g.length>120||o.length>120||p.length>100||q&&!i(q)||r&&!i(r)||q&&r&&r<q||s.length>3e3)&&(0,d.redirect)(l("invalid"));let t=!1;try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.agriculture_cycles (
          organization_id, field_key, plot_id, crop_name, variety, season_label,
          planting_date, planned_harvest_date, status, notes, created_by, updated_by
        )
        SELECT
          plot.organization_id,
          plot.field_key,
          plot.id,
          ${g},
          NULLIF(${o}, ''),
          NULLIF(${p}, ''),
          NULLIF(${q}, '')::date,
          NULLIF(${r}, '')::date,
          'planned',
          NULLIF(${s}, ''),
          ${b.userId},
          ${b.userId}
        FROM v9.agriculture_plots AS plot
        WHERE plot.id = ${c}
          AND plot.organization_id = ${b.organizationId}
          AND plot.field_key = 'pertanian'
          AND plot.status = 'active'
        RETURNING id, organization_id, field_key, plot_id, crop_name, status
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'agriculture_cycle.created',
          'agriculture_cycle',
          id::text,
          jsonb_build_object('field_key', field_key, 'plot_id', plot_id, 'crop_name', crop_name, 'status', status)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;t=1===(0,e._)(d).length}catch(a){k("agriculture-cycle-create",a),(0,d.redirect)(l("error"))}t||(0,d.redirect)(l("plot-unavailable")),n(),(0,d.redirect)(l("cycle-created"))}async function r(a){let b=await (0,f.H)("field:pertanian:manage");m(b);let c=String(a.get("cycle_id")??"").trim(),g=String(a.get("next_status")??"").trim(),j=String(a.get("harvested_on")??"").trim();h(c)&&["planted","growing","harvested","cancelled"].includes(g)&&(!j||i(j))&&("harvested"!==g||i(j))||(0,d.redirect)(l("invalid"));let o=!1;try{let a=(0,e.y)(),d=await a`
      WITH changed AS (
        UPDATE v9.agriculture_cycles AS cycle
        SET
          status = ${g},
          harvested_on = CASE WHEN ${g} = 'harvested' THEN ${j}::date ELSE NULL END,
          updated_by = ${b.userId},
          updated_at = now()
        WHERE cycle.id = ${c}
          AND cycle.organization_id = ${b.organizationId}
          AND cycle.field_key = 'pertanian'
          AND (
            (cycle.status = 'planned' AND ${g} IN ('planted','cancelled'))
            OR (cycle.status = 'planted' AND ${g} IN ('growing','cancelled'))
            OR (cycle.status = 'growing' AND ${g} IN ('harvested','cancelled'))
          )
          AND (
            ${g} <> 'harvested'
            OR (
              EXISTS (
                SELECT 1 FROM v9.agriculture_harvests AS harvest
                WHERE harvest.cycle_id = cycle.id
                  AND harvest.organization_id = cycle.organization_id
              )
              AND NULLIF(${j}, '')::date >= COALESCE(
                (SELECT max(harvest.harvest_date)
                 FROM v9.agriculture_harvests AS harvest
                 WHERE harvest.cycle_id = cycle.id
                   AND harvest.organization_id = cycle.organization_id),
                ${j}::date
              )
            )
          )
        RETURNING cycle.id, cycle.organization_id, cycle.field_key, cycle.plot_id, cycle.crop_name, cycle.status, cycle.harvested_on
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT organization_id, ${b.userId}, 'agriculture_cycle.status.' || status,
          'agriculture_cycle', id::text,
          jsonb_build_object('field_key', field_key, 'plot_id', plot_id, 'crop_name', crop_name, 'status', status, 'harvested_on', harvested_on)
        FROM changed
        RETURNING id
      )
      SELECT changed.id::text AS id
      FROM changed
      INNER JOIN audit ON true
    `;o=1===(0,e._)(d).length}catch(a){k("agriculture-cycle-status",a),(0,d.redirect)(l("error"))}o||(0,d.redirect)(l("cycle-transition-blocked")),n(),(0,d.redirect)(l("cycle-updated"))}async function s(a){let b=await (0,f.H)("field:pertanian:activity:write");m(b);let c=String(a.get("plot_id")??"").trim(),g=String(a.get("cycle_id")??"").trim(),o=String(a.get("visit_date")??"").trim(),p=String(a.get("visit_type")??"").trim(),q=j(String(a.get("observer_label")??"")),r=String(a.get("findings")??"").trim(),s=String(a.get("recommendations")??"").trim();(!h(c)||g&&!h(g)||!i(o)||!["monitoring","budidaya","hama_penyakit","sarana","panen","lainnya"].includes(p)||q.length<2||q.length>160||r.length>5e3||s.length>3e3)&&(0,d.redirect)(l("invalid"));let t=!1;try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.agriculture_visits (
          organization_id, field_key, plot_id, cycle_id, visit_date,
          visit_type, observer_label, findings, recommendations, created_by
        )
        SELECT
          plot.organization_id,
          plot.field_key,
          plot.id,
          cycle.id,
          ${o}::date,
          ${p},
          ${q},
          NULLIF(${r}, ''),
          NULLIF(${s}, ''),
          ${b.userId}
        FROM v9.agriculture_plots AS plot
        LEFT JOIN v9.agriculture_cycles AS cycle
          ON cycle.id = NULLIF(${g}, '')::uuid
          AND cycle.plot_id = plot.id
          AND cycle.organization_id = plot.organization_id
          AND cycle.field_key = plot.field_key
          AND cycle.status <> 'cancelled'
        WHERE plot.id = ${c}
          AND plot.organization_id = ${b.organizationId}
          AND plot.field_key = 'pertanian'
          AND plot.status <> 'archived'
          AND (NULLIF(${g}, '') IS NULL OR cycle.id IS NOT NULL)
        RETURNING id, organization_id, field_key, plot_id, cycle_id, visit_date, visit_type, observer_label
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'agriculture_visit.recorded',
          'agriculture_visit',
          id::text,
          jsonb_build_object('field_key', field_key, 'plot_id', plot_id, 'cycle_id', cycle_id, 'visit_date', visit_date, 'visit_type', visit_type, 'observer_label', observer_label)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;t=1===(0,e._)(d).length}catch(a){k("agriculture-visit-create",a),(0,d.redirect)(l("error"))}t||(0,d.redirect)(l("plot-or-cycle-unavailable")),n(),(0,d.redirect)(l("visit-recorded"))}async function t(a){let b=await (0,f.H)("field:pertanian:activity:write");m(b);let c=String(a.get("cycle_id")??"").trim(),g=String(a.get("harvest_date")??"").trim(),o=j(String(a.get("commodity")??"")),p=Number(String(a.get("weight_kg")??"").trim()),q=j(String(a.get("quality_grade")??"")),r=String(a.get("moisture_percent")??"").trim(),s=""===r?null:Number(r),t=j(String(a.get("recorded_by_label")??"")),u=String(a.get("note")??"").trim();(!h(c)||!i(g)||o.length<2||o.length>120||!Number.isFinite(p)||p<=0||p>1e8||q.length>60||null!==s&&(!Number.isFinite(s)||s<0||s>100)||t.length<2||t.length>160||u.length>3e3)&&(0,d.redirect)(l("invalid"));let v=!1;try{let a=(0,e.y)(),d=await a`
      WITH inserted AS (
        INSERT INTO v9.agriculture_harvests (
          organization_id, field_key, plot_id, cycle_id, harvest_date,
          commodity, weight_kg, quality_grade, moisture_percent,
          recorded_by_label, note, created_by
        )
        SELECT
          cycle.organization_id,
          cycle.field_key,
          cycle.plot_id,
          cycle.id,
          ${g}::date,
          ${o},
          ${p},
          NULLIF(${q}, ''),
          ${s},
          ${t},
          NULLIF(${u}, ''),
          ${b.userId}
        FROM v9.agriculture_cycles AS cycle
        INNER JOIN v9.agriculture_plots AS plot
          ON plot.id = cycle.plot_id
          AND plot.organization_id = cycle.organization_id
          AND plot.field_key = cycle.field_key
        WHERE cycle.id = ${c}
          AND cycle.organization_id = ${b.organizationId}
          AND cycle.field_key = 'pertanian'
          AND cycle.status IN ('growing','harvested')
          AND (cycle.planting_date IS NULL OR ${g}::date >= cycle.planting_date)
          AND plot.status <> 'archived'
        RETURNING id, organization_id, field_key, plot_id, cycle_id, harvest_date, commodity, weight_kg, quality_grade
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT
          organization_id,
          ${b.userId},
          'agriculture_harvest.recorded',
          'agriculture_harvest',
          id::text,
          jsonb_build_object('field_key', field_key, 'plot_id', plot_id, 'cycle_id', cycle_id, 'harvest_date', harvest_date, 'commodity', commodity, 'weight_kg', weight_kg, 'quality_grade', quality_grade)
        FROM inserted
        RETURNING id
      )
      SELECT inserted.id::text AS id
      FROM inserted
      INNER JOIN audit ON true
    `;v=1===(0,e._)(d).length}catch(a){k("agriculture-harvest-create",a),(0,d.redirect)(l("error"))}v||(0,d.redirect)(l("cycle-unavailable")),n(),(0,d.redirect)(l("harvest-recorded"))}(0,a.i(13095).ensureServerEntryExports)([o,p,q,r,s,t]),(0,b.registerServerReference)(o,"40ecd6c5e00f48e0066c35939cad7abd408957eb03",null),(0,b.registerServerReference)(p,"40c5c64e46e9fa8126e09386d2eb880c294a4f189f",null),(0,b.registerServerReference)(q,"4088102542197c10b590acbd0742f40947a3838a00",null),(0,b.registerServerReference)(r,"403dca7dba5ae3539f119166d5527ee35d0433b065",null),(0,b.registerServerReference)(s,"404c51d0bd82aae9da0b60395a6182b13bce55f78b",null),(0,b.registerServerReference)(t,"403e16d0cf0667039ab0d21e843b6db041ceb87d6c",null),a.s(["h",0,q,"G",0,o,"S",0,t,"C",0,s,"z",0,r,"R",0,p])}];

//# sourceMappingURL=src_app_actions_agriculture_ts_1p5tohfm7xaez._.js.map