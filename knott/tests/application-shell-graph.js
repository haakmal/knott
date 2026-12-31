import {deviceShellAssets} from './device-shell-graph.js';
export const fabricShellScope=new URL('./device-fabric/',import.meta.url);
export const fabricShellRoots=['./','index.html','manifest.webmanifest','../device-offline/icon-192.png','../device-offline/icon-512.png','app.js?v=1.6.0-alpha.4.3','../../../fabric/style.css','../../../fabric/weaves/style.css?v=1.2.0','../../../fabric/weaves/chain.css?v=04.20.7'];
export const applicationShellAssets=()=>deviceShellAssets({scope:fabricShellScope,roots:fabricShellRoots});
