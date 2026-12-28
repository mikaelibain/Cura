import type { Rect } from './canvas/geometry';
export type PublicShareItem={id:string;parentId?:string;rect:Rect;artHeight:number;imageUrl?:string;link?:string;name?:string;priceLabel?:string;price?:number;currency?:string;bought?:true;placeholder?:true;shape?:string;textColor?:string;fit:'contain'|'cover'};
export type PublicShareElement={id:string;type:string;rect:Rect;rotation:number;z:number;content?:string;imageUrl?:string;color?:string;fill?:string;fontSize:number;fontWeight:number;align:'left'|'center'|'right';shape:string};
export type PublicShareBoard={id:string;name:string;rect:Rect;color?:string;border?:string;backgroundImage?:string;total?:string;elements:PublicShareElement[]};
export type PublicShareSnapshot={version:1;title:string;owner:string;page:{width:number;height:number};boards:PublicShareBoard[];items:PublicShareItem[];sections:{id:string;title:string;rect:Rect;color?:string}[];total?:string;allowCopy:boolean};
export function sanitizeShareSnapshot(raw:unknown):PublicShareSnapshot;
export const MAX_SHARE_BYTES:number;
export function handlePublicShare(request:Request,bucket:unknown):Promise<Response>;
