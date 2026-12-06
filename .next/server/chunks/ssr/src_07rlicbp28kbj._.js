module.exports=[92393,a=>{"use strict";var b=a.i(7997),c=a.i(49529),d=a.i(56092),e=a.i(25671);async function f({children:a}){let g=await (0,c.H)(),h=await (0,d.f)();return(0,b.jsx)(e.MemberShell,{identity:g,showPublicActivities:h.features.activities,showPublicProducts:h.features.productCatalogue,children:a})}a.s(["default",0,f])},8225,function(a){a.n(a.i(92393))},35862,a=>{"use strict";let b=(0,a.i(11857).registerClientReference)(function(){throw Error("Attempted to call MemberShell() from the server but MemberShell is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/src/components/member-shell.tsx","MemberShell");a.s(["MemberShell",0,b])},25671,a=>{"use strict";var b=a.i(35862);a.n(b)},56092,a=>{"use strict";var b=a.i(717),c=a.i(61469),d=a.i(50286),e=a.i(8917);async function f(){try{let a=(0,c.y)(),b=await a`SELECT setting_key, setting_value
       FROM v9.system_settings
       WHERE organization_id = (
         SELECT id FROM v9.organizations
         WHERE slug = 'srikandi-buana' AND status = 'active'
         LIMIT 1
       )
         AND setting_key IN ('public_site', 'public_profile_content')
         AND visibility = 'public'
       ORDER BY CASE setting_key WHEN 'public_site' THEN 0 ELSE 1 END`,d=(0,c._)(b),f=d.find(a=>"public_site"===a.setting_key),g=d.find(a=>"public_profile_content"===a.setting_key);return(0,e.m)(f?.setting_value,g?.setting_value)}catch(a){return console.warn("[public-site-settings] Defaults used",a instanceof Error&&/^[A-Za-z][A-Za-z0-9]{0,63}$/.test(a.name)?a.name:"UnknownError"),e.U}}let g=(0,b.cache)(()=>(0,d.B)("public-site-settings",3e4,f));a.s(["f",0,g])}];

//# sourceMappingURL=src_07rlicbp28kbj._.js.map