module.exports=[54799,(a,b,c)=>{b.exports=a.x("crypto",()=>require("crypto"))},54993,(a,b,c)=>{b.exports=a.x("diagnostics_channel",()=>require("diagnostics_channel"))},22734,(a,b,c)=>{b.exports=a.x("fs",()=>require("fs"))},4446,(a,b,c)=>{b.exports=a.x("net",()=>require("net"))},70406,(a,b,c)=>{b.exports=a.x("next/dist/compiled/@opentelemetry/api",()=>require("next/dist/compiled/@opentelemetry/api"))},18622,(a,b,c)=>{b.exports=a.x("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js",()=>require("next/dist/compiled/next-server/app-page-turbo.runtime.prod.js"))},20635,(a,b,c)=>{b.exports=a.x("next/dist/server/app-render/action-async-storage.external.js",()=>require("next/dist/server/app-render/action-async-storage.external.js"))},24725,(a,b,c)=>{b.exports=a.x("next/dist/server/app-render/after-task-async-storage.external.js",()=>require("next/dist/server/app-render/after-task-async-storage.external.js"))},56704,(a,b,c)=>{b.exports=a.x("next/dist/server/app-render/work-async-storage.external.js",()=>require("next/dist/server/app-render/work-async-storage.external.js"))},32319,(a,b,c)=>{b.exports=a.x("next/dist/server/app-render/work-unit-async-storage.external.js",()=>require("next/dist/server/app-render/work-unit-async-storage.external.js"))},59043,(a,b,c)=>{b.exports=a.x("next/dist/server/runtime-reacts.external.js",()=>require("next/dist/server/runtime-reacts.external.js"))},81111,(a,b,c)=>{b.exports=a.x("node:stream",()=>require("node:stream"))},46786,(a,b,c)=>{b.exports=a.x("os",()=>require("os"))},88947,(a,b,c)=>{b.exports=a.x("stream",()=>require("stream"))},55004,(a,b,c)=>{b.exports=a.x("tls",()=>require("tls"))},24361,(a,b,c)=>{b.exports=a.x("util",()=>require("util"))},24951,(a,b,c)=>{"use strict";b.exports=a.r(18622)},7997,(a,b,c)=>{"use strict";b.exports=a.r(24951).vendored["react-rsc"].ReactJsxRuntime},11857,(a,b,c)=>{"use strict";b.exports=a.r(24951).vendored["react-rsc"].ReactServerDOMTurbopackServer},717,(a,b,c)=>{"use strict";b.exports=a.r(24951).vendored["react-rsc"].React},54832,a=>{"use strict";var b=a.i(18558),c=a.i(61469),d=a.i(91592);async function e(a){try{let b=(0,c.y)(),e=await b`
      SELECT setting_value,
        to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS version
      FROM v9.system_settings
      WHERE organization_id = ${a}
        AND setting_key = 'design_theme'
        AND visibility IN ('public', 'internal')
      LIMIT 1
    `,f=(0,c._)(e)[0];return{theme:f?(0,d.Y)(f.setting_value):d.m,version:f?.version??"new"}}catch(a){throw console.error("[design-theme] Settings read failed",a instanceof Error?a.name:"UnknownError"),Error("Pengaturan tema organisasi tidak dapat dibaca.")}}async function f(a){try{let b=(0,c.y)(),d=await b`
      SELECT
        to_char(occurred_at AT TIME ZONE 'Asia/Jakarta', 'DD Mon YYYY, HH24:MI') AS changed_at,
        COALESCE(after_state->>'presetName', 'Tema khusus') AS preset_name
      FROM v9.audit_events
      WHERE organization_id = ${a}
        AND action = 'design_theme.settings.updated'
        AND entity_type = 'system_setting'
        AND entity_id = 'design_theme'
      ORDER BY occurred_at DESC
      LIMIT 8
    `;return(0,c._)(d).map(a=>({changedAt:a.changed_at,presetName:a.preset_name}))}catch{return[]}}let g=(0,b.unstable_cache)(async()=>{try{let a=(0,c.y)(),b=await a`
        SELECT setting_value
        FROM v9.system_settings AS setting
        INNER JOIN v9.organizations AS organization
          ON organization.id = setting.organization_id
        WHERE organization.slug = 'srikandi-buana'
          AND organization.status = 'active'
          AND setting.setting_key = 'design_theme'
          AND setting.visibility = 'public'
        ORDER BY setting.updated_at DESC
        LIMIT 1
      `,e=(0,c._)(b)[0];return(0,d.C)(e?(0,d.Y)(e.setting_value):d.m)}catch{return(0,d.C)(d.m)}},["v9-public-design-theme-v1"],{revalidate:60,tags:["v9-public-design-theme"]});async function h(){return g()}a.s(["p",0,e,"h",0,f,"l",0,h])}];

//# sourceMappingURL=%5Broot-of-the-server%5D__0pmfkl21liukt._.js.map