module.exports=[23322,t=>{"use strict";async function e(){}async function n(e,n,r){try{let i=JSON.stringify({name:String(e?.name??"unknown").slice(0,80),message:String(e?.message??e).slice(0,500),digest:e?.digest??null,stack:String(e?.stack??"").split("\n").slice(0,12).join(" | ").slice(0,800),route:String(n?.url??"?").slice(0,300),method:String(n?.method??"?"),routerKind:String(r?.routerKind??"?"),routePath:String(r?.routePath??"?")}),{getV9Sql:s}=await t.A(74311),a=s();await a`
      INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id, after_state)
      VALUES (NULL, NULL, 'runtime.page_error', 'http_request', ${String(n?.url??"unknown").slice(0,300)}, ${i}::jsonb)
    `}catch{}}t.s(["onRequestError",0,n,"register",0,e])},74311,t=>{t.v(e=>Promise.all(["server/chunks/[externals]__1npn_2lwhnm68._.js","server/chunks/src_lib_db_ts_1njyaxwxcktvz._.js"].map(e=>t.l(e))).then(()=>e(10657)))}];

//# sourceMappingURL=src_0zo46qyet2x95._.js.map