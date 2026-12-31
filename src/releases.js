export const releases='https://github.com/openmusictools/chord-flow/releases'
export function stableUpdate(data,current,platform){
 const parsed=v=>/^v?(\d+)\.(\d+)\.(\d+)(?:\.(\d+))?$/.exec(v)?.slice(1).filter(Boolean).map(Number)
 const version=parsed(data.tag_name),local=parsed(current.split('-')[0])
 if(!version||!local||data.draft||data.prerelease)throw Error('version')
 const delta=[0,1,2,3].map(i=>(version[i]??0)-(local[i]??0)).find(n=>n!==0)
 const newer=delta==null?current.includes('-'):delta>0
 const match={android:/\.apk$/i,portable:/standalone|portable/i,windows:/setup|installer|\.msi$|windows-x64/i}[platform]
 const prefix=releases+'/download/'+data.tag_name+'/'
 const asset=data.assets?.find(a=>match?.test(a.name)&&a.browser_download_url?.startsWith(prefix)&&!a.name.endsWith('.sha256'))
 return {newer,version:version.join('.'),notes:String(data.body||'').slice(0,4000),url:asset?.browser_download_url||releases+'/tag/'+data.tag_name,direct:!!asset}
}
