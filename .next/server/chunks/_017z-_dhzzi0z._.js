module.exports=[62518,e=>{"use strict";var t=e.i(47909),a=e.i(74017),r=e.i(96250),n=e.i(59756),i=e.i(61916),o=e.i(74677),s=e.i(69741),l=e.i(16795),u=e.i(87718),d=e.i(95169),p=e.i(47587),c=e.i(66012),h=e.i(70101),m=e.i(26937),f=e.i(10372),E=e.i(93695),R=e.i(9580);e.i(52474);var _=e.i(220);let g=new t.AppRouteRouteModule({definition:{kind:a.f.APP_ROUTE,page:"/api/search/route",pathname:"/api/search",filename:"route",bundlePath:""},distDir:".next",relativeProjectDir:"",resolvedPagePath:"[project]/src/app/api/search/route.ts",nextConfigOutput:"",userland:()=>e.r(73415),...{}}),{workAsyncStorage:I,workUnitAsyncStorage:v,serverHooks:w}=g;async function A(e,t,a){a.requestMeta&&(0,n.R)(e,a.requestMeta),g.isDev&&(0,n.i)(e,"devRequestTimingInternalsEnd",process.hrtime.bigint());let r="/api/search/route";r=r.replace(/\/index$/,"")||"/";let{instrumentation:o}=await g.ensureInstrumentation(e,{deferSpans:!0});return g.traceRequest(e,{tracer:(0,i.v)(),spanName:`${e.method||"GET"} ${r}`,httpTarget:e.url,instrumentation:o},(n,i)=>b(e,t,a,r,!1,n,i))}async function b(e,t,r,I,v,w,A){let b=await g.prepare(e,t,{srcPage:I,multiZoneDraftMode:v});if(!b)return t.statusCode=400,t.end("Bad Request"),null==r.waitUntil||r.waitUntil.call(r,Promise.resolve()),null;let{buildId:S,deploymentId:O,params:C,nextConfig:L,parsedUrl:y,isDraftMode:$,prerenderManifest:x,routerServerContext:D,isOnDemandRevalidate:T,revalidateOnlyGenerated:k,resolvedPathname:N,clientReferenceManifest:P,serverActionsManifest:M,previewProps:U}=b,z=(0,s.f)(I),K=!!x.routes[N]&&(g.isDev||(0,R.f)(N,g.cacheOwner,x.routes[N])),F=!!(x.dynamicRoutes[z]||K),j=async()=>((null==D?void 0:D.render404)?await D.render404(e,t,y,!1):t.end("This page could not be found"),null);if(F&&!$){let e=x.dynamicRoutes[z];if(e&&!1===e.fallback&&!K){if(L.adapterPath)return await j();throw new E.NoFallbackError}}let H=null;!F||g.isDev||$||(H="/index"===(H=N)?"/":H),M&&P&&(0,o.f)({page:I,clientReferenceManifest:P,serverActionsManifest:M});let q=e.method||"GET",B=(0,i.v)(),G=!!(null==D?void 0:D.isWrappedByNextServer),W=!!(0,n.w)(e,"minimalMode"),Y=(0,n.w)(e,"incrementalCache")||await g.getIncrementalCache(e,L,U,x,W);null==Y||Y.resetRequestCache(),globalThis.__incrementalCache=Y;let J={params:C,previewProps:U,renderOpts:{experimental:{authInterrupts:!!L.experimental.authInterrupts,useCacheTimeout:L.experimental.useCacheTimeout,durableUseCacheEntries:!!L.experimental.durableUseCacheEntries},cacheComponents:!!L.cacheComponents,validationLevel:L.experimental.instantInsights.validationLevel,isDraftMode:$,incrementalCache:Y,hmrRefreshHash:(0,n.w)(e,"hmrRefreshHash"),cacheLifeProfiles:L.cacheLife,staticPageGenerationTimeout:L.staticPageGenerationTimeout,waitUntil:r.waitUntil,onClose:e=>{t.on("close",e)},onAfterTaskError:void 0},sharedContext:{buildId:S,deploymentId:O}},V=new l.x(e),Q=new l.e(t),Z=u.k.fromNodeNextRequest(V,(0,u.t)(t)),X=async({previousCacheEntry:a})=>{try{if(!W&&T&&k&&!a)return t.statusCode=404,t.setHeader("x-nextjs-cache","REVALIDATED"),t.end("This page could not be found"),null;let n=null===H?await g.handle(Z,J):await g.prerender(Z,J);e.fetchMetrics=J.renderOpts.fetchMetrics;let i=J.renderOpts.pendingWaitUntil;i&&r.waitUntil&&(r.waitUntil(i),i=void 0);let o=J.renderOpts.collectedTags;if(!F)return await (0,c.f)(V,Q,n,i),null;{let e=await n.blob(),t=(0,h.S)(n.headers);o&&(t[f.M]=o),!t["content-type"]&&e.type&&(t["content-type"]=e.type);let a=void 0!==J.renderOpts.collectedRevalidate&&!(J.renderOpts.collectedRevalidate>=f.Q)&&J.renderOpts.collectedRevalidate,r=void 0===J.renderOpts.collectedExpire||J.renderOpts.collectedExpire>=f.Q?!1!==a&&a>0?L.expireTime:void 0:J.renderOpts.collectedExpire;return{value:{kind:_.x.APP_ROUTE,status:n.status,body:Buffer.from(await e.arrayBuffer()),headers:t},cacheControl:{revalidate:a,expire:r}}}}catch(t){throw(null==a?void 0:a.isStale)&&await g.onRequestError(e,t,{routerKind:"App Router",routePath:I,routeType:"route",revalidateReason:(0,p.f)({isStaticGeneration:null!==H,isOnDemandRevalidate:T})},!1,D),t}},ee=async n=>{try{var o,s;let n=await g.handleResponse({req:e,nextConfig:L,cacheKey:H,routeKind:a.f.APP_ROUTE,isFallback:!1,previewProps:U,prerenderManifest:x,isRoutePPREnabled:!1,isOnDemandRevalidate:T,revalidateOnlyGenerated:k,responseGenerator:X,waitUntil:r.waitUntil,isMinimalMode:W});if(null!==n&&"error"in n)throw n.error;if(!F)return;if((null==n||null==(o=n.value)?void 0:o.kind)!==_.x.APP_ROUTE)throw Error(`Invariant: app-route received invalid cache entry ${null==n||null==(s=n.value)?void 0:s.kind}`);W||t.setHeader("x-nextjs-cache",T?"REVALIDATED":n.isMiss?"MISS":n.isStale?"STALE":"HIT"),$&&t.setHeader("Cache-Control","private, no-cache, no-store, max-age=0, must-revalidate");let i=(0,h.G)(n.value.headers);W&&F||i.delete(f.M),!n.cacheControl||t.getHeader("Cache-Control")||i.get("Cache-Control")||i.set("Cache-Control",(0,m.f)(n.cacheControl)),await (0,c.f)(V,Q,new Response(n.value.body,{headers:i,status:n.value.status||200}));return}catch(a){if(a instanceof E.NoFallbackError||await g.onRequestError(e,a,{routerKind:"App Router",routePath:z,routeType:"route",revalidateReason:(0,p.f)({isStaticGeneration:null!==H,isOnDemandRevalidate:T})},!1,D),F)throw a;if(t.headersSent){if(n){let e=a instanceof Error?a:Error("Unknown app route error");n.recordException(e),n.setStatus({code:i.J.ERROR,message:e.message}),n.setAttribute("error.type",e.name)}t.writableEnded||t.destroyed||t.end()}else await (0,c.f)(V,Q,new Response(null,{status:500}));return}finally{(()=>{if(!n)return;let e=t.statusCode;n.setAttributes({"http.status_code":e,"next.rsc":!1}),e&&e>=500&&(n.setStatus({code:i.J.ERROR}),n.setAttribute("error.type",e.toString()));let a=B.getRootSpanAttributes();if(!a)return;if(a.get("next.span_type")!==d.q.handleRequest)return console.warn(`Unexpected root span type '${a.get("next.span_type")}'. Please report this Next.js issue https://github.com/vercel/next.js`);let r=a.get("next.route")||z,o=`${q} ${r}`;n.setAttributes({"next.route":r,"http.route":r,"next.span_name":o}),n.updateName(o),A&&A!==n&&(A.setAttribute("http.route",r),A.updateName(o))})()}};G||void 0===e.url||null==w||w.setAttribute("http.target",e.url),await ee(w)}e.s(["handler",0,A,"patchFetch",0,function(){return(0,r.f)({workAsyncStorage:I,workUnitAsyncStorage:v})},"routeModule",0,g,"serverHooks",0,w,"workAsyncStorage",0,I,"workUnitAsyncStorage",0,v])},73415,e=>{"use strict";var t=e.i(94548),a=e.i(27567),r=e.i(43793);function n(e,t){let a=t.map(t=>({group:e,label:t.label,meta:t.meta,href:t.href,hay:`${t.label} ${t.meta}`.toLocaleLowerCase("id-ID")}));return a.length?{group:e,hits:a}:null}async function i(e,t){let i=t.trim().replace(/\s+/g," ").slice(0,80);if(i.length<2)return[];let o=`%${i}%`,s=(0,r.getV9Sql)(),l=!e.field||(0,a._)(e,"organization:read")||(0,a._)(e,"field:read")?null:e.field,u=[];if((0,a._)(e,"organization:read")||(0,a._)(e,"membership:activate")||(0,a._)(e,"field:organisasi:read")){let t=(0,a._)(e,"membership:activate")?"/app/sekretariat/anggota":(0,a._)(e,"field:organisasi:read")?"/app/bidang/organisasi/data":"/app/pengurus/anggota";u.push(s`
        SELECT
          person.full_name AS label,
          concat_ws(' · ', NULLIF(membership.member_number, ''), membership.status) AS meta,
          ${t} AS href
        FROM v9.memberships AS membership
        INNER JOIN v9.people AS person ON person.id = membership.person_id
        WHERE membership.organization_id = ${e.organizationId}
          AND membership.status IN ('pending', 'active')
          AND (
            person.full_name ILIKE ${o}
            OR COALESCE(person.preferred_name, '') ILIKE ${o}
            OR COALESCE(membership.member_number, '') ILIKE ${o}
          )
        ORDER BY person.full_name
        LIMIT 6
      `.then(e=>n("Anggota",(0,r.rowsFromResult)(e))))}if(((0,a._)(e,"organization:read")||(0,a._)(e,"field:read")||e.field&&(0,a._)(e,`field:${e.field}:read`))&&u.push(s`
        SELECT
          title AS label,
          concat_ws(' · ', reference_no, field_key, status) AS meta,
          ('/app/bidang/' || field_key) AS href
        FROM v9.field_programs
        WHERE organization_id = ${e.organizationId}
          AND (${l}::text IS NULL OR field_key = ${l})
          AND (title ILIKE ${o} OR reference_no ILIKE ${o})
        ORDER BY updated_at DESC, title
        LIMIT 6
      `.then(e=>n("Program",(0,r.rowsFromResult)(e)))),(0,a._)(e,"organization:read")||(0,a._)(e,"catalog:read")||(0,a._)(e,"field:usaha:read")){let t=(0,a._)(e,"pos:sell")&&!(0,a._)(e,"field:usaha:read")?"/app/pos":"/app/bidang/usaha/data";u.push(s`
        SELECT
          product_name AS label,
          concat_ws(' · ', reference_no, sku, status) AS meta,
          ${t} AS href
        FROM v9.business_products
        WHERE organization_id = ${e.organizationId}
          AND (${(0,a._)(e,"organization:read")||(0,a._)(e,"field:usaha:read")} = true
            OR (status = 'active' AND publication_status = 'published'))
          AND status <> 'archived'
          AND (product_name ILIKE ${o} OR sku ILIKE ${o} OR reference_no ILIKE ${o})
        ORDER BY updated_at DESC, product_name
        LIMIT 6
      `.then(e=>n("Produk",(0,r.rowsFromResult)(e))))}if(((0,a._)(e,"organization:read")||(0,a._)(e,"field:read")||e.field&&(0,a._)(e,`field:${e.field}:read`))&&u.push(s`
        SELECT
          plot.plot_code AS label,
          concat_ws(' · ', plot.commodity, plot.village, plot.status) AS meta,
          '/app/bidang/pertanian/data' AS href
        FROM v9.agriculture_plots AS plot
        WHERE plot.organization_id = ${e.organizationId}
          AND (${l}::text IS NULL OR plot.field_key = ${l})
          AND (
            plot.plot_code ILIKE ${o}
            OR plot.owner_label ILIKE ${o}
            OR plot.commodity ILIKE ${o}
            OR plot.village ILIKE ${o}
          )
        ORDER BY plot.updated_at DESC, plot.plot_code
        LIMIT 6
      `.then(e=>n("Lahan",(0,r.rowsFromResult)(e)))),(0,a._)(e,"documents:read")){let t=(0,a._)(e,"organization:read")||(0,a._)(e,"documents:publish");u.push(s`
        SELECT
          title AS label,
          concat_ws(' · ', reference_no, category, status) AS meta,
          ${t?"/app/sekretariat/dokumen":"/dokumen"} AS href
        FROM v9.secretariat_documents
        WHERE organization_id = ${e.organizationId}
          AND (
            (status = 'final' AND visibility = 'publik')
            OR (
              ${t}
              AND status <> 'arsip'
            )
          )
          AND (title ILIKE ${o} OR reference_no ILIKE ${o} OR number ILIKE ${o})
        ORDER BY updated_at DESC, title
        LIMIT 6
      `.then(e=>n("Dokumen",(0,r.rowsFromResult)(e))))}return(0,a._)(e,"finance:read")&&u.push(s`
        SELECT
          reference_no AS label,
          concat_ws(' · ', journal_date::text, description, status) AS meta,
          '/app/keuangan/jurnal' AS href
        FROM v9.finance_journals
        WHERE organization_id = ${e.organizationId}
          AND (reference_no ILIKE ${o} OR description ILIKE ${o})
        ORDER BY journal_date DESC, created_at DESC
        LIMIT 6
      `.then(e=>n("Jurnal",(0,r.rowsFromResult)(e)))),(await Promise.all(u)).filter(e=>null!==e)}let o={"Cache-Control":"private, no-store, max-age=0",Vary:"Cookie","X-Content-Type-Options":"nosniff"};async function s(e){try{let a=await (0,t.k)();if(!a)return Response.json({error:"Sesi masuk diperlukan."},{status:401,headers:o});let r=(new URL(e.url).searchParams.get("q")??"").trim().replace(/\s+/g," ").slice(0,80);if(r.length<2)return Response.json({groups:[]},{headers:o});let n=await i(a,r);return Response.json({groups:n},{headers:o})}catch(e){return console.warn("[search] Operational index unavailable",e instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(e.name)?e.name:"UnknownError"),Response.json({error:"Pencarian data belum tersedia. Menu aplikasi tetap dapat digunakan."},{status:503,headers:o})}}e.s(["GET",0,s,"dynamic",0,"force-dynamic","runtime",0,"nodejs"],73415)}];

//# sourceMappingURL=_017z-_dhzzi0z._.js.map