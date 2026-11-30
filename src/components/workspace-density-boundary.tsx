'use client';
import {usePathname} from 'next/navigation';
import {densityAppForPath,type WorkspaceDensitySettings} from '@/lib/workspace-density-schema';
export function WorkspaceDensityBoundary({settings,available,children}:{settings:WorkspaceDensitySettings;available:boolean;children:React.ReactNode}){
 const app=densityAppForPath(usePathname());
 return <div className="contents" data-workspace-density={app?settings.apps[app]:'standard'} data-density-source={available?'organization':'fallback'}>{children}</div>;
}
