import type {ReactNode} from 'react';
export function LauncherWidgetGrid({settings,widgets}:{settings:{columns:1|2;order:readonly string[]};widgets:Record<string,ReactNode|null|undefined>}){
 return <div className={'mt-8 grid items-start gap-5 '+(settings.columns===2?'lg:grid-cols-2':'grid-cols-1')} data-launcher-columns={settings.columns}>
  {settings.order.map(key=>widgets[key]?<section key={key} className="min-w-0" data-launcher-widget={key}>{widgets[key]}</section>:null)}
 </div>;
}
