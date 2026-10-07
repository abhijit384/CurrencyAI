import { describe,it,expect,vi,afterEach } from 'vitest';
import { resolveTheme,themeBootstrap } from '../lib/theme';
import { greeting } from '../lib/greeting';
import { sniffInput,validateImage,validatePdfPages } from '../lib/image';
import { storeResult,readResult,clearResult } from '../lib/resultSession';
import manifest from '../app/manifest';
afterEach(()=>vi.useRealTimers());
describe('two persisted themes and greetings',()=>{
  it('uses saved light/dark mode over system preference',()=>{expect(resolveTheme('light',true)).toBe('light');expect(resolveTheme('dark',false)).toBe('dark');expect(resolveTheme(null,false)).toBe('light');expect(resolveTheme('invalid',true)).toBe('dark');expect(themeBootstrap).toContain('localStorage');});
  it('uses the account first name without inventing a name',()=>{expect(greeting(' Abhijit Reader ',9)).toBe('Good morning, Abhijit');expect(greeting(null,14)).toBe('Good afternoon');expect(greeting('Reader',19)).toBe('Good evening, Reader');});
});
describe('safe upload formats',()=>{
  it('allows missing/inaccurate MIME with valid extension but still checks real bytes',()=>{
    expect(()=>validateImage({name:'IMG.JPG',type:'',size:200})).not.toThrow();
    expect(()=>validateImage({name:'IMG.heif',type:'application/octet-stream',size:200})).not.toThrow();
    expect(sniffInput(new Uint8Array([255,216,255,1]))).toBe('jpeg');
    expect(()=>sniffInput(new TextEncoder().encode('<script>alert(1)</script>'))).toThrow();
  });
  it('recognizes HEIC, PDF and WebP content and rejects disguised executable content',()=>{
    expect(sniffInput(new TextEncoder().encode('\0\0\0\x18ftypheic'))).toBe('heic');
    expect(sniffInput(new TextEncoder().encode('%PDF-1.7'))).toBe('pdf');
    expect(sniffInput(new TextEncoder().encode('RIFF1234WEBP'))).toBe('webp');
    expect(()=>sniffInput(new TextEncoder().encode('MZexe data'))).toThrow();
  });
  it('never silently picks from multiple PDF pages',()=>{expect(()=>validatePdfPages(1)).not.toThrow();expect(()=>validatePdfPages(2)).toThrow('one currency note');expect(()=>validatePdfPages(0)).toThrow();});
});
describe('result routing and PWA',()=>{
  const data=new Map<string,string>();
  const storage={setItem:(k:string,v:string)=>data.set(k,v),getItem:(k:string)=>data.get(k)??null,removeItem:(k:string)=>data.delete(k)};
  const result={scanId:'current',denomination:100 as const,status:'REAL' as const,reasons:[],limitations:[],message:'Visual only'};
  it('survives a result-route refresh and rejects stale/cross-account results',()=>{storeResult(storage,'one',result);expect(readResult(storage,'one','current')).toEqual(result);expect(readResult(storage,'one','old')).toBeNull();expect(readResult(storage,'two','current')).toBeNull();clearResult(storage);expect(readResult(storage,'one','current')).toBeNull();});
  it('expires the result safely',()=>{vi.useFakeTimers();storeResult(storage,'one',result);vi.advanceTimersByTime(16*60*1000);expect(readResult(storage,'one','current')).toBeNull();});
  it('references supplied derived PWA assets and standalone navigation',()=>{expect(manifest()).toMatchObject({display:'standalone',start_url:'/'});expect(manifest().icons).toEqual(expect.arrayContaining([expect.objectContaining({src:'/icon-192.png'}),expect.objectContaining({src:'/icon-512.png',purpose:'maskable'})]));});
});
