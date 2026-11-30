/** Public, non-secret presentation and policy values. Credentials never belong here. */
export const DEFAULT_ACTIVITY_EMAIL_SETTINGS = {
 enabled:true, assigned:true, status:true, agenda:true, reminder:true,
 day_before:true, day_of:true, reminder_hour:8,
 sender_name:'Srikandi Buana', tagline:'Perempuan tani. Penggerak kemandirian.',
 cta_label:'Buka portal Srikandi Buana', footer:'Sekretariat Srikandi Buana',
 primary_color:'#143d2b', accent_color:'#c9a34e',
};
export type ActivityEmailSettings = typeof DEFAULT_ACTIVITY_EMAIL_SETTINGS;
export function normalizeActivityEmailSettings(raw: Partial<ActivityEmailSettings> | null | undefined): ActivityEmailSettings {
 const defaults=DEFAULT_ACTIVITY_EMAIL_SETTINGS;
 const value={...defaults};
 if(!raw || typeof raw!=='object')return value;
 for(const key of ['enabled','assigned','status','agenda','reminder','day_before','day_of'] as const) if(typeof raw[key]==='boolean')value[key]=raw[key];
 if(Number.isInteger(raw.reminder_hour) && Number(raw.reminder_hour)>=0 && Number(raw.reminder_hour)<=23)value.reminder_hour=Number(raw.reminder_hour);
 for(const key of ['sender_name','tagline','cta_label','footer'] as const)if(typeof raw[key]==='string' && raw[key]!.trim() && raw[key]!.length<=160)value[key]=raw[key]!.trim();
 for(const key of ['primary_color','accent_color'] as const)if(/^#[a-f0-9]{6}$/i.test(raw[key]||''))value[key]=raw[key]!;
 return value;
}
export function parseActivityEmailSettings(form:FormData): ActivityEmailSettings | null {
 const value={...DEFAULT_ACTIVITY_EMAIL_SETTINGS};
 for(const key of ['enabled','assigned','status','agenda','reminder','day_before','day_of'] as const)value[key]=form.get(key)==='on';
 const hour=String(form.get('reminder_hour')??'');
 if(!/^\d{1,2}$/.test(hour)||Number(hour)>23)return null;
 value.reminder_hour=Number(hour);
 for(const key of ['sender_name','tagline','cta_label','footer'] as const){const s=String(form.get(key)||'').trim();if(!s||s.length>160||/[\r\n\x00-\x1f]/.test(s))return null;value[key]=s;}
 for(const key of ['primary_color','accent_color'] as const){const s=String(form.get(key)||'');if(!/^#[a-f0-9]{6}$/i.test(s))return null;value[key]=s;}
 if(value.reminder && !value.day_before && !value.day_of)return null;
 return value;
}
