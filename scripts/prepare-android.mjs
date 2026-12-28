import {mkdir,cp,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
const dir=resolve('android-web');
await rm(dir,{recursive:true,force:true});
await mkdir(dir,{recursive:true});
for(const name of ['index.html','app.js','calendar.js','google-calendar.js','styles.css','manifest.webmanifest','assets','sw.js']){
 await cp(resolve(name),resolve(dir,name),{recursive:true});
}
