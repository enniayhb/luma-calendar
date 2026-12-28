import {cp,access} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import './prepare-android.mjs';
function cap(...args){
 const result=spawnSync(process.platform==='win32'?'npx.cmd':'npx',['cap',...args],{stdio:'inherit',shell:process.platform==='win32'});
 if(result.status!==0)process.exit(result.status||1);
}
try{await access('android/settings.gradle')}catch{cap('add','android')}
await cp('android-native','android',{recursive:true,force:true});
cap('sync','android');
