module.exports=[5441,85611,a=>{"use strict";var b=a.i(65957),c=a.i(61469);let d={chair:"Ketua",secretary:"Sekretaris"},e={penyusun:"Penyusun",penanggung_jawab:"Penanggung Jawab"},f={penyusun:"secretary",penanggung_jawab:"chair"};function g(a){return"chair"===a?"penanggung_jawab":"penyusun"}async function h(a){if(!/^[a-f0-9]{64}$/.test(a))return null;let b=(0,c.y)(),d=await b`
    SELECT endorsement.id::text, endorsement.document_id::text, endorsement.generation_id::text,
      endorsement.revision_no, endorsement.signer_name, endorsement.signer_role,
      endorsement.signed_at::text, endorsement.content_sha256, endorsement.verification_token,
      organization.legal_name AS organization_name, organization.address AS organization_address,
      endorsement.document_snapshot->>'reference_no' AS reference_no,
      endorsement.document_snapshot->>'number' AS document_number,
      (document.status = 'final') AS document_final,
      (organization.status = 'active') AS organization_active
    FROM v9.secretariat_document_endorsements AS endorsement
    INNER JOIN v9.secretariat_documents AS document
      ON document.id = endorsement.document_id AND document.organization_id = endorsement.organization_id
    INNER JOIN v9.organizations AS organization ON organization.id = endorsement.organization_id
    WHERE endorsement.verification_token = ${a} LIMIT 1
  `,e=(0,c._)(d)[0]??null;if(!e)return null;let{chain:f}=await i(e.document_id),g=f.find(a=>a.id===e.id)??null,h=f.find(a=>"chair"===a.signer_role&&a.is_current),j=!!(h&&f.some(a=>"secretary"===a.signer_role&&a.generation_id===h.generation_id)),k=!!(e.document_final&&e.organization_active&&g?.is_current&&j);return{id:e.id,document_id:e.document_id,generation_id:e.generation_id,revision_no:e.revision_no,signer_name:e.signer_name,signer_role:e.signer_role,signed_at:e.signed_at,content_sha256:e.content_sha256,verification_token:e.verification_token,organization_name:e.organization_name,organization_address:e.organization_address,reference_no:e.reference_no,document_number:e.document_number,is_current:k,chain:f,chain_complete:j}}async function i(a){let b=(0,c.y)(),f=await b`
    SELECT endorsement.id::text, endorsement.generation_id::text, endorsement.revision_no,
      endorsement.signer_user_id::text, endorsement.signer_name, endorsement.signer_role,
      endorsement.signed_at::text, endorsement.content_sha256, endorsement.letter_kind,
      generation.content_sha256 AS generation_content_sha256,
      (endorsement.document_snapshot = jsonb_build_object('number', document.number, 'title', document.title,
        'document_date', document.document_date, 'visibility', document.visibility,
        'reference_no', document.reference_no)) AS snapshot_matches,
      document.finalized_by::text AS finalized_by, document.finalized_at::text AS finalized_at
    FROM v9.secretariat_document_endorsements AS endorsement
    INNER JOIN v9.secretariat_document_generations AS generation ON generation.id = endorsement.generation_id
    INNER JOIN v9.secretariat_documents AS document ON document.id = endorsement.document_id
    WHERE endorsement.document_id = ${a}
    ORDER BY endorsement.signed_at ASC
  `,h=await b`
    SELECT id::text AS generation_id FROM v9.secretariat_document_generations
    WHERE document_id = ${a} ORDER BY revision_no DESC LIMIT 1
  `,i=(0,c._)(h)[0]?.generation_id??null;return{chain:(0,c._)(f).map(a=>{let b=a.generation_id===i&&a.content_sha256===a.generation_content_sha256&&a.snapshot_matches;return{id:a.id,signer_role:a.signer_role,signer_role_label:d[a.signer_role],stage_label:e[g(a.signer_role)],signer_name:a.signer_name,signed_at:a.signed_at,generation_id:a.generation_id,revision_no:a.revision_no,letter_kind:a.letter_kind,is_current:b&&("chair"!==a.signer_role||a.finalized_by===a.signer_user_id&&a.finalized_at===a.signed_at)}}),latest_generation_id:i}}async function j(a){let b=(0,c.y)(),d=await b`
    SELECT assignment.role_key, COALESCE(person.full_name, account.email) AS signer_name
    FROM v9.role_assignments AS assignment
    INNER JOIN v9.user_accounts AS account ON account.id = assignment.user_id
    LEFT JOIN v9.people AS person ON person.id = account.person_id
    WHERE assignment.organization_id = ${a}
      AND assignment.is_active = true
      AND assignment.role_key IN ('chair', 'secretary')
    ORDER BY assignment.role_key, assignment.assigned_at ASC, account.email ASC
  `,e={compiler:null,approver:null};for(let a of(0,c._)(d))"secretary"===a.role_key&&null===e.compiler&&(e.compiler=a.signer_name),"chair"===a.role_key&&null===e.approver&&(e.approver=a.signer_name);return e}async function k(a,b){let d=(0,c.y)(),e=await d`
    SELECT role_key FROM v9.role_assignments
    WHERE organization_id = ${a} AND user_id = ${b}
      AND is_active = true AND role_key IN ('chair', 'secretary')
  `;return(0,c._)(e).map(a=>a.role_key)}function l(a){let b=new URL(process.env.DOCUMENT_VERIFICATION_ORIGIN||"https://srikandibuana.vercel.app");if("https:"!==b.protocol||b.username||b.password)throw Error("Verification origin must be trusted HTTPS");return`${b.origin}/verifikasi-surat/${a}`}async function m(a){return b.default.toDataURL(l(a),{errorCorrectionLevel:"M",width:240,margin:4})}a.s(["A",0,d,"E",0,e,"K",0,f,"T",0,function(a,b){return b.includes(f[a])},"_",0,function(a){return"penyusun"===a||"penanggung_jawab"===a},"e",0,g],85611),a.s(["_",0,m,"X",0,l,"Q",0,k,"S",0,h,"n",0,i,"H",0,j],5441)}];

//# sourceMappingURL=src_lib_document-endorsements_ts_0hwqwky33l4_5._.js.map