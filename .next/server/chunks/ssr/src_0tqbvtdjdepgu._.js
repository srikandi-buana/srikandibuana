module.exports=[92304,a=>{"use strict";var b=a.i(7997),c=a.i(49529),d=a.i(72288),e=a.i(34544),f=a.i(11981),g=a.i(61469);async function h({children:a}){let i=await (0,c.H)("organization:read"),j=null;try{let a=(0,g.y)(),b=(0,d._)(i,"approval:read")||(0,d._)(i,"finance:journal:approve"),c=(0,d._)(i,"field:organisasi:review"),e=(0,d._)(i,"approval:read")||(0,d._)(i,"organization:team:approve"),f=[];b&&f.push(a`
        SELECT count(*)::int AS count
        FROM v9.finance_journals
        WHERE organization_id = ${i.organizationId}
          AND status = 'submitted'
      `),c&&f.push(a`
        SELECT count(*)::int AS count
        FROM v9.membership_interests
        WHERE organization_id = ${i.organizationId}
          AND status IN ('submitted', 'under_review')
      `),e&&f.push(a`
        SELECT count(*)::int AS count
        FROM v9.field_workplans
        WHERE organization_id = ${i.organizationId}
          AND status = 'submitted'
      `),j=(await Promise.all(f)).reduce((a,b)=>a+Number((0,g._)(b)[0]?.count??0),0)}catch(a){console.warn("[pengurus-navigation] Approval count unavailable",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError")}return(0,b.jsx)(e.CoreShell,{identity:i,activeApp:"pengurus",nav:[{label:"Pengurus Harian",items:f.e.pengurus.map(a=>({...a,badge:"Persetujuan"===a.label&&null!==j&&j>0?j:void 0}))},{label:"Pintasan",items:[{label:"Aplikasi bidang",href:"/app/bidang"},{label:"Keuangan ringkas",href:"/app/keuangan"},{label:"Semua aplikasi",href:"/app"}]}],children:a})}a.s(["default",0,h])},9208,function(a){a.n(a.i(92304))},66889,a=>{"use strict";let b=(0,a.i(11857).registerClientReference)(function(){throw Error("Attempted to call CoreShell() from the server but CoreShell is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/src/components/core-shell.tsx","CoreShell");a.s(["CoreShell",0,b])},34544,a=>{"use strict";var b=a.i(66889);a.n(b)}];

//# sourceMappingURL=src_0tqbvtdjdepgu._.js.map