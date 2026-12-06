module.exports=[56400,e=>{"use strict";var t=e.i(47909),a=e.i(74017),i=e.i(96250),r=e.i(59756),n=e.i(61916),s=e.i(74677),o=e.i(69741),l=e.i(16795),d=e.i(87718),u=e.i(95169),c=e.i(47587),f=e.i(66012),p=e.i(70101),_=e.i(26937),h=e.i(10372),R=e.i(93695),E=e.i(9580);e.i(52474);var m=e.i(220);let v=new t.AppRouteRouteModule({definition:{kind:a.f.APP_ROUTE,page:"/api/files/[id]/share/route",pathname:"/api/files/[id]/share",filename:"route",bundlePath:""},distDir:".next",relativeProjectDir:"",resolvedPagePath:"[project]/src/app/api/files/[id]/share/route.ts",nextConfigOutput:"",userland:()=>e.r(13054),...{}}),{workAsyncStorage:w,workUnitAsyncStorage:x,serverHooks:N}=v;async function k(e,t,a){a.requestMeta&&(0,r.R)(e,a.requestMeta),v.isDev&&(0,r.i)(e,"devRequestTimingInternalsEnd",process.hrtime.bigint());let i="/api/files/[id]/share/route";i=i.replace(/\/index$/,"")||"/";let{instrumentation:s}=await v.ensureInstrumentation(e,{deferSpans:!0});return v.traceRequest(e,{tracer:(0,n.v)(),spanName:`${e.method||"GET"} ${i}`,httpTarget:e.url,instrumentation:s},(r,n)=>S(e,t,a,i,!1,r,n))}async function S(e,t,i,w,x,N,k){let S=await v.prepare(e,t,{srcPage:w,multiZoneDraftMode:x});if(!S)return t.statusCode=400,t.end("Bad Request"),null==i.waitUntil||i.waitUntil.call(i,Promise.resolve()),null;let{buildId:A,deploymentId:g,params:T,nextConfig:I,parsedUrl:O,isDraftMode:y,prerenderManifest:C,routerServerContext:b,isOnDemandRevalidate:$,revalidateOnlyGenerated:L,resolvedPathname:U,clientReferenceManifest:D,serverActionsManifest:M,previewProps:P}=S,F=(0,o.f)(w),H=!!C.routes[U]&&(v.isDev||(0,E.f)(U,v.cacheOwner,C.routes[U])),j=!!(C.dynamicRoutes[F]||H),q=async()=>((null==b?void 0:b.render404)?await b.render404(e,t,O,!1):t.end("This page could not be found"),null);if(j&&!y){let e=C.dynamicRoutes[F];if(e&&!1===e.fallback&&!H){if(I.adapterPath)return await q();throw new R.NoFallbackError}}let z=null;!j||v.isDev||y||(z="/index"===(z=U)?"/":z),M&&D&&(0,s.f)({page:w,clientReferenceManifest:D,serverActionsManifest:M});let G=e.method||"GET",W=(0,n.v)(),V=!!(null==b?void 0:b.isWrappedByNextServer),B=!!(0,r.w)(e,"minimalMode"),J=(0,r.w)(e,"incrementalCache")||await v.getIncrementalCache(e,I,P,C,B);null==J||J.resetRequestCache(),globalThis.__incrementalCache=J;let K={params:T,previewProps:P,renderOpts:{experimental:{authInterrupts:!!I.experimental.authInterrupts,useCacheTimeout:I.experimental.useCacheTimeout,durableUseCacheEntries:!!I.experimental.durableUseCacheEntries},cacheComponents:!!I.cacheComponents,validationLevel:I.experimental.instantInsights.validationLevel,isDraftMode:y,incrementalCache:J,hmrRefreshHash:(0,r.w)(e,"hmrRefreshHash"),cacheLifeProfiles:I.cacheLife,staticPageGenerationTimeout:I.staticPageGenerationTimeout,waitUntil:i.waitUntil,onClose:e=>{t.on("close",e)},onAfterTaskError:void 0},sharedContext:{buildId:A,deploymentId:g}},Q=new l.x(e),X=new l.e(t),Y=d.k.fromNodeNextRequest(Q,(0,d.t)(t)),Z=async({previousCacheEntry:a})=>{try{if(!B&&$&&L&&!a)return t.statusCode=404,t.setHeader("x-nextjs-cache","REVALIDATED"),t.end("This page could not be found"),null;let r=null===z?await v.handle(Y,K):await v.prerender(Y,K);e.fetchMetrics=K.renderOpts.fetchMetrics;let n=K.renderOpts.pendingWaitUntil;n&&i.waitUntil&&(i.waitUntil(n),n=void 0);let s=K.renderOpts.collectedTags;if(!j)return await (0,f.f)(Q,X,r,n),null;{let e=await r.blob(),t=(0,p.S)(r.headers);s&&(t[h.M]=s),!t["content-type"]&&e.type&&(t["content-type"]=e.type);let a=void 0!==K.renderOpts.collectedRevalidate&&!(K.renderOpts.collectedRevalidate>=h.Q)&&K.renderOpts.collectedRevalidate,i=void 0===K.renderOpts.collectedExpire||K.renderOpts.collectedExpire>=h.Q?!1!==a&&a>0?I.expireTime:void 0:K.renderOpts.collectedExpire;return{value:{kind:m.x.APP_ROUTE,status:r.status,body:Buffer.from(await e.arrayBuffer()),headers:t},cacheControl:{revalidate:a,expire:i}}}}catch(t){throw(null==a?void 0:a.isStale)&&await v.onRequestError(e,t,{routerKind:"App Router",routePath:w,routeType:"route",revalidateReason:(0,c.f)({isStaticGeneration:null!==z,isOnDemandRevalidate:$})},!1,b),t}},ee=async r=>{try{var s,o;let r=await v.handleResponse({req:e,nextConfig:I,cacheKey:z,routeKind:a.f.APP_ROUTE,isFallback:!1,previewProps:P,prerenderManifest:C,isRoutePPREnabled:!1,isOnDemandRevalidate:$,revalidateOnlyGenerated:L,responseGenerator:Z,waitUntil:i.waitUntil,isMinimalMode:B});if(null!==r&&"error"in r)throw r.error;if(!j)return;if((null==r||null==(s=r.value)?void 0:s.kind)!==m.x.APP_ROUTE)throw Error(`Invariant: app-route received invalid cache entry ${null==r||null==(o=r.value)?void 0:o.kind}`);B||t.setHeader("x-nextjs-cache",$?"REVALIDATED":r.isMiss?"MISS":r.isStale?"STALE":"HIT"),y&&t.setHeader("Cache-Control","private, no-cache, no-store, max-age=0, must-revalidate");let n=(0,p.G)(r.value.headers);B&&j||n.delete(h.M),!r.cacheControl||t.getHeader("Cache-Control")||n.get("Cache-Control")||n.set("Cache-Control",(0,_.f)(r.cacheControl)),await (0,f.f)(Q,X,new Response(r.value.body,{headers:n,status:r.value.status||200}));return}catch(a){if(a instanceof R.NoFallbackError||await v.onRequestError(e,a,{routerKind:"App Router",routePath:F,routeType:"route",revalidateReason:(0,c.f)({isStaticGeneration:null!==z,isOnDemandRevalidate:$})},!1,b),j)throw a;if(t.headersSent){if(r){let e=a instanceof Error?a:Error("Unknown app route error");r.recordException(e),r.setStatus({code:n.J.ERROR,message:e.message}),r.setAttribute("error.type",e.name)}t.writableEnded||t.destroyed||t.end()}else await (0,f.f)(Q,X,new Response(null,{status:500}));return}finally{(()=>{if(!r)return;let e=t.statusCode;r.setAttributes({"http.status_code":e,"next.rsc":!1}),e&&e>=500&&(r.setStatus({code:n.J.ERROR}),r.setAttribute("error.type",e.toString()));let a=W.getRootSpanAttributes();if(!a)return;if(a.get("next.span_type")!==u.q.handleRequest)return console.warn(`Unexpected root span type '${a.get("next.span_type")}'. Please report this Next.js issue https://github.com/vercel/next.js`);let i=a.get("next.route")||F,s=`${G} ${i}`;r.setAttributes({"next.route":i,"http.route":i,"next.span_name":s}),r.updateName(s),k&&k!==r&&(k.setAttribute("http.route",i),k.updateName(s))})()}};V||void 0===e.url||null==N||N.setAttribute("http.target",e.url),await ee(N)}e.s(["handler",0,k,"patchFetch",0,function(){return(0,i.f)({workAsyncStorage:w,workUnitAsyncStorage:x})},"routeModule",0,v,"serverHooks",0,N,"workAsyncStorage",0,w,"workUnitAsyncStorage",0,x])},13054,e=>{"use strict";var t=e.i(89171),a=e.i(94548),i=e.i(27567),r=e.i(43793),n=e.i(78467);function s(e=404){return t.NextResponse.json({error:"Berkas tidak ditemukan atau akses tidak diizinkan."},{status:e,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}})}async function o(e,{params:n}){let l=await (0,a.k)();if(!l||!(0,i._)(l,"files:share"))return s(403);let{id:d}=await n;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(d))return s();try{let e=(0,r.getV9Sql)(),a=await e`
      SELECT
        link.id::text AS id,
        link.expires_at::text AS expires_at,
        link.max_downloads,
        link.download_count,
        (link.revoked_at IS NOT NULL) AS revoked,
        (link.expires_at <= now()) AS expired,
        (link.max_downloads IS NOT NULL AND link.download_count >= link.max_downloads) AS exhausted
      FROM v9.file_share_links AS link
      INNER JOIN v9.file_assets AS asset ON asset.id = link.file_asset_id
      WHERE asset.id = ${d}
        AND asset.organization_id = ${l.organizationId}
        AND asset.status = 'active'
        AND (asset.uploaded_by = ${l.userId} OR ${(0,i._)(l,"files:manage")})
        AND NOT EXISTS (
          SELECT 1
          FROM v9.secretariat_document_files AS file
          INNER JOIN v9.secretariat_documents AS document ON document.id = file.document_id
          WHERE file.asset_id = asset.id
            AND (
              document.status <> 'final'
              OR document.visibility <> 'publik'
              OR file.revision_no <> (
                SELECT max(latest.revision_no)
                FROM v9.secretariat_document_files AS latest
                WHERE latest.document_id = file.document_id
              )
            )
        )
      ORDER BY link.created_at DESC
      LIMIT 20
    `;return t.NextResponse.json({links:(0,r.rowsFromResult)(a)},{headers:{"Cache-Control":"no-store"}})}catch{return s(502)}}async function l(e,{params:o}){let d=await (0,a.k)();if(!d||!(0,i._)(d,"files:share"))return s(403);let{id:u}=await o;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(u))return s();if(e.headers.get("origin")!==new URL(e.url).origin)return s(403);try{let a=(0,r.getV9Sql)(),o=await a`
      SELECT asset.*, asset.uploaded_by::text AS uploaded_by
      FROM v9.file_assets AS asset
      WHERE asset.id = ${u}
        AND asset.organization_id = ${d.organizationId}
        AND asset.status = 'active'
        AND (asset.uploaded_by = ${d.userId} OR ${(0,i._)(d,"files:manage")})
        AND NOT EXISTS (
          SELECT 1
          FROM v9.secretariat_document_files AS file
          INNER JOIN v9.secretariat_documents AS document ON document.id = file.document_id
          WHERE file.asset_id = asset.id
            AND (
              document.status <> 'final'
              OR document.visibility <> 'publik'
              OR file.revision_no <> (
                SELECT max(latest.revision_no)
                FROM v9.secretariat_document_files AS latest
                WHERE latest.document_id = file.document_id
              )
            )
        )
      LIMIT 1
    `;if(!(0,r.rowsFromResult)(o)[0])return s();let l=await e.json().catch(()=>({})),c=Number(l?.expiresInDays??7),f=l?.maxDownloads==null?null:Number(l.maxDownloads);if(!Number.isInteger(c)||null!==f&&!Number.isInteger(f))return s(400);let p=Math.min(30,Math.max(1,c)),_=null===f?null:Math.min(1e3,Math.max(1,f)),h=(0,n.y)(),R=(0,n.Q)(h),E=await a`
      WITH link AS (
        INSERT INTO v9.file_share_links (
          file_asset_id, organization_id, created_by, token_hash, expires_at, max_downloads
        )
        VALUES (
          ${u}, ${d.organizationId}, ${d.userId}, ${R},
          now() + (${p}::text || ' days')::interval, ${_}
        )
        RETURNING id, expires_at, max_downloads
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${d.organizationId}, ${d.userId}, 'file.share_link_created',
          'file_asset', ${u},
          jsonb_build_object('share_id', link.id, 'expires_at', link.expires_at, 'max_downloads', link.max_downloads)
        FROM link
        RETURNING id
      )
      SELECT link.id::text AS id, link.expires_at::text AS expires_at, link.max_downloads
      FROM link INNER JOIN audit ON true
    `,m=(0,r.rowsFromResult)(E)[0];if(!m)return s(502);let v="preview"===process.env.VERCEL_ENV&&process.env.VERCEL_URL?`https://${process.env.VERCEL_URL}`:process.env.APP_URL||e.url,w=new URL(v).origin;return t.NextResponse.json({id:m.id,url:`${w}/api/files/share/${h}`,expiresAt:m.expires_at,maxDownloads:m.max_downloads},{headers:{"Cache-Control":"no-store"}})}catch(e){return console.error("[file-share] Link creation failed",e instanceof Error?e.name:"UnknownError"),s(502)}}async function d(e,{params:n}){let o=await (0,a.k)();if(!o||!(0,i._)(o,"files:share"))return s(403);let{id:l}=await n;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(l))return s();try{if(e.headers.get("origin")!==new URL(e.url).origin)return s(403);let a=await e.json().catch(()=>({}));if(!a?.shareId||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(a.shareId))return s(400);let n=a.shareId,d=(0,r.getV9Sql)(),u=await d`
      WITH changed AS (
        UPDATE v9.file_share_links AS link
        SET revoked_at = now()
        FROM v9.file_assets AS asset
        WHERE link.file_asset_id = asset.id
          AND asset.id = ${l}
          AND asset.organization_id = ${o.organizationId}
          AND (asset.uploaded_by = ${o.userId} OR ${(0,i._)(o,"files:manage")})
          AND link.revoked_at IS NULL
          AND link.id = ${n}::uuid
        RETURNING link.id
      ),
      audit AS (
        INSERT INTO v9.audit_events (
          organization_id, actor_user_id, action, entity_type, entity_id, after_state
        )
        SELECT ${o.organizationId}, ${o.userId}, 'file.share_link_revoked',
          'file_asset', ${l}, jsonb_build_object('share_id', changed.id)
        FROM changed
        RETURNING id
      )
      SELECT count(*)::int AS revoked FROM changed
    `;return t.NextResponse.json({revoked:(0,r.rowsFromResult)(u)[0]?.revoked??0},{headers:{"Cache-Control":"no-store"}})}catch{return s(502)}}e.s(["DELETE",0,d,"GET",0,o,"POST",0,l])}];

//# sourceMappingURL=_1qu6mhzyw9emu._.js.map