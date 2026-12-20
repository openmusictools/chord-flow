import {cpSync,mkdirSync,rmSync} from 'node:fs'
// Pages serves main at the repository root. Keep only the current web build.
rmSync('app',{recursive:true,force:true})
cpSync('web-dist','app',{recursive:true})
rmSync("site-dist",{recursive:true,force:true})
mkdirSync('site-dist',{recursive:true})
for(const file of ['index.html','app','sw.js'])cpSync(file,'site-dist/'+file,{recursive:true})
