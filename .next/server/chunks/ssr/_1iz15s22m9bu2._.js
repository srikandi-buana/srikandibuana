module.exports=[21184,a=>{"use strict";var b=a.i(19789),c=a.i(37936),d=a.i(18558),e=a.i(61469),f=a.i(49529),g=a.i(72288),h=a.i(67230);async function i(a,b){let c=await (0,f.H)(),i=String(b.get("taskId")??""),j=(0,h.T)(c);if(!j.allowed||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(i))return{message:"Notifikasi tidak tersedia untuk akun ini."};try{let a=(0,e.y)(),b=(0,e._)(await a`
      WITH receipt AS (
        INSERT INTO v9.task_notification_reads (organization_id, user_id, task_id)
        SELECT task.organization_id, ${c.userId}, task.id
        FROM v9.field_tasks AS task
        WHERE task.id = ${i}::uuid AND task.organization_id = ${c.organizationId}
          AND task.assigned_to_user_id = ${c.userId}
          AND task.status IN ('belum', 'proses')
          AND (${j.organization} OR task.field_key = ${j.field} OR ${(0,g._)(c,"member:self")})
        ON CONFLICT (organization_id, user_id, task_id) DO NOTHING
        RETURNING task_id, organization_id
      ), audit AS (
        INSERT INTO v9.audit_events (organization_id, actor_user_id, action, entity_type, entity_id)
        SELECT organization_id, ${c.userId}, 'notification.read', 'field_task', task_id::text
        FROM receipt RETURNING id
      )
      SELECT id::text FROM audit
    `);return(0,d.revalidatePath)("/app/notifikasi"),{message:b.length?"Notifikasi ditandai dibaca.":"Tidak ada perubahan: sudah dibaca atau tugas tidak lagi tersedia."}}catch{return console.error("[notifications] mark-read failed"),{message:"Status baca gagal disimpan. Silakan coba kembali."}}}(0,a.i(13095).ensureServerEntryExports)([i]),(0,c.registerServerReference)(i,"602e5ce006f60a72cfc460cb48a7a7c5ed9fadb99d",null),a.s(["00a2e4197f58a9a2ba29c3c580f0502a28cd20ee4a",()=>b.C,"40f93d2f7a9cfbf82557ec6834d793f8d546d3bf85",()=>b.m,"602e5ce006f60a72cfc460cb48a7a7c5ed9fadb99d",0,i],21184)},13095,(a,b,c)=>{"use strict";function d(a){for(let b=0;b<a.length;b++){let c=a[b];if("function"!=typeof c)throw Error(`A "use server" file can only export async functions, found ${typeof c}.
Read more: https://nextjs.org/docs/messages/invalid-use-server-value`)}}Object.defineProperty(c,"__esModule",{value:!0}),Object.defineProperty(c,"ensureServerEntryExports",{enumerable:!0,get:function(){return d}})},37936,(a,b,c)=>{"use strict";Object.defineProperty(c,"__esModule",{value:!0}),Object.defineProperty(c,"registerServerReference",{enumerable:!0,get:function(){return d.registerServerReference}});let d=a.r(11857)},67230,a=>{"use strict";var b=a.i(61469),c=a.i(72288);function d(a){let b=(0,c._)(a,"organization:read"),d=a.field&&(0,c._)(a,`field:${a.field}:read`)?a.field:null;return{organization:b,field:d,allowed:b||!!d||(0,c._)(a,"member:self")}}async function e(a){let e=d(a);if(!e.allowed)return[];let f=(0,b.y)();return(0,b._)(await f`
    SELECT task.id::text, task.title, task.reference_no, task.field_key,
      to_char(task.due_date, 'YYYY-MM-DD') AS due_date, task.priority,
      receipt.read_at::text,
      COALESCE(task.due_date < (now() AT TIME ZONE 'Asia/Jakarta')::date, false) AS overdue
    FROM v9.field_tasks AS task
    LEFT JOIN v9.task_notification_reads AS receipt
      ON receipt.task_id = task.id AND receipt.organization_id = task.organization_id
      AND receipt.user_id = ${a.userId}
    WHERE task.organization_id = ${a.organizationId}
      AND task.assigned_to_user_id = ${a.userId}
      AND task.status IN ('belum', 'proses')
      AND (${e.organization} OR task.field_key = ${e.field} OR ${(0,c._)(a,"member:self")})
    ORDER BY (receipt.read_at IS NULL) DESC, task.due_date ASC NULLS LAST, task.created_at DESC, task.id
    LIMIT 100
  `)}a.s(["d",0,e,"T",0,d])},13306,a=>{"use strict";var b=a.i(66680);let c="scrypt$16384$8$1$00000000000000000000000000000000$"+"0".repeat(128);function d(a,c){return new Promise((d,e)=>{(0,b.scrypt)(a,c,64,{N:16384,r:8,p:1,maxmem:0x4000000},(a,b)=>{a?e(a):d(b)})})}async function e(a){if(a.length<12||a.length>256)throw Error("Password must contain 12 to 256 characters.");let c=(0,b.randomBytes)(16),e=await d(a,c);return["scrypt$16384$8$1",c.toString("hex"),e.toString("hex")].join("$")}async function f(a,c){if("string"!=typeof a||a.length>256)return!1;if(c.startsWith("scrypt:")){let e=c.split(":"),f=a.length<=128&&3===e.length&&"scrypt"===e[0]&&/^[a-f0-9]{32}$/.test(e[1])&&/^[a-f0-9]{128}$/.test(e[2]),g=await d(a,f?e[1]:"00000000000000000000000000000000"),h=f?Buffer.from(e[2],"hex"):Buffer.alloc(64);return f&&h.length===g.length&&(0,b.timingSafeEqual)(h,g)}let e=c.split("$");if(6!==e.length||"scrypt"!==e[0])return!1;let f=Number(e[1]),g=Number(e[2]),h=Number(e[3]),i=e[4],j=e[5];if(16384!==f||8!==g||1!==h||!/^[a-f0-9]{32}$/i.test(i)||!/^[a-f0-9]{128}$/i.test(j))return!1;let k=Buffer.from(j,"hex"),l=await d(a,Buffer.from(i,"hex"));return k.length===l.length&&(0,b.timingSafeEqual)(k,l)}async function g(a,b){return f(a,b??c)}a.s(["Z",0,e,"_",0,function(a){if(!a)return!1;let b=a.split(":");return 3===b.length&&"scrypt"===b[0]&&/^[a-f0-9]{32}$/.test(b[1])&&/^[a-f0-9]{128}$/.test(b[2])},"O",0,g])}];

//# sourceMappingURL=_1iz15s22m9bu2._.js.map