import type {ReactNode} from 'react';
import type {LauncherLayoutSettings,LauncherWidget} from '@/lib/launcher-layout-schema';
export function LauncherWidgetGrid({settings,widgets}:{settings:LauncherLayoutSettings;widgets:Record<LauncherWidget,ReactNode>}){
 return <div className={'mt-8 grid items-start gap-5 '+(settings.columns===2?'lg:grid-cols-2':'grid-cols-1')} data-launcher-columns={settings.columns}>
  {settings.order.map(key=>widgets[key]?<section key={key} className="min-w-0" data-launcher-widget={key}>{widgets[key]}</section>:null)}
 </div>;
}
