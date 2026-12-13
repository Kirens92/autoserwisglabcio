import fs from "node:fs";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
function digest(file){
 const hash=createHash("sha256"),buffer=Buffer.allocUnsafe(1024*1024),fd=fs.openSync(file,"r");
 try{let n;while((n=fs.readSync(fd,buffer,0,buffer.length,null))>0)hash.update(buffer.subarray(0,n));return hash.digest("hex");}finally{fs.closeSync(fd);}
}
function walk(root,relative=""){
 const entries=[];
 for(const item of fs.readdirSync(path.join(root,relative),{withFileTypes:true})){
  const rel=path.join(relative,item.name);
  if(item.isSymbolicLink()||(!item.isDirectory()&&!item.isFile()))throw Error("Unsupported file: "+rel);
  if(item.isDirectory())entries.push(...walk(root,rel));
  else entries.push({path:rel.split(path.sep).join("/"),size:fs.statSync(path.join(root,rel)).size,sha256:digest(path.join(root,rel))});
 }
 return entries.sort((a,b)=>a.path.localeCompare(b.path));
}
function checkPaths(source,dest){
 source=fs.realpathSync(source);dest=path.resolve(dest);
 if(!fs.statSync(source).isDirectory())throw Error("Source must be a directory");
 const parent=fs.realpathSync(path.dirname(dest));dest=path.join(parent,path.basename(dest));
 if(dest===source||dest.startsWith(source+path.sep)||source.startsWith(dest+path.sep)||fs.existsSync(dest))throw Error("Use a new directory outside the source");
 return [source,dest];
}
function copyVerified(source,dest,files,manifest){
 const temp=dest+".tmp-"+randomUUID();
 fs.mkdirSync(temp,{mode:0o700});
 try{
  const target=manifest?path.join(temp,"data"):temp;
  if(manifest)fs.mkdirSync(target,{mode:0o700});
  for(const entry of files){
   const from=path.join(source,entry.path),to=path.join(target,entry.path);
   fs.mkdirSync(path.dirname(to),{recursive:true,mode:0o700});
   fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);fs.chmodSync(to,0o600);
  }
  if(JSON.stringify(walk(target))!==JSON.stringify(files))throw Error("Checksum verification failed");
  if(JSON.stringify(walk(source))!==JSON.stringify(files))throw Error("Source changed during copy; stop writes and retry");
  if(manifest)fs.writeFileSync(path.join(temp,"manifest.json"),JSON.stringify(manifest,null,2),{flag:"wx",mode:0o600});
  if(fs.existsSync(dest))throw Error("Destination exists");
  fs.renameSync(temp,dest);
 }finally{if(fs.existsSync(temp))fs.rmSync(temp,{recursive:true,force:true});}
}
export function backup(source,destination){
 const [src,dest]=checkPaths(source,destination);
 const files=walk(src);
 if(!files.length)throw Error("Refusing empty backup");
 const manifest={version:1,createdAt:new Date().toISOString(),files};
 copyVerified(src,dest,files,manifest);return manifest;
}
export function verifyBackup(directory){
 const root=fs.realpathSync(directory),payload=path.join(root,"data"),manifestPath=path.join(root,"manifest.json");
 if(!fs.lstatSync(payload).isDirectory()||!fs.lstatSync(manifestPath).isFile())throw Error("Invalid backup");
 const manifest=JSON.parse(fs.readFileSync(manifestPath,"utf8"));
 if(manifest.version!==1||!Array.isArray(manifest.files)||!manifest.files.length)throw Error("Invalid manifest");
 const actual=walk(payload);
 if(JSON.stringify(actual)!==JSON.stringify(manifest.files))throw Error("Backup checksum mismatch");
 return manifest;
}
export function restore(directory,destination){
 const [src,dest]=checkPaths(directory,destination);
 const manifest=verifyBackup(src);
 copyVerified(path.join(src,"data"),dest,manifest.files,null);return manifest;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{
  const [cmd,src,dest]=process.argv.slice(2);
  if(!src||!["backup","verify","restore"].includes(cmd)||(cmd!=="verify"&&!dest))throw Error("Usage: node scripts/seo-backup.mjs backup DATA_DIR NEW_BACKUP_DIR | verify BACKUP_DIR | restore BACKUP_DIR NEW_DATA_DIR");
  const result=cmd==="backup"?backup(src,dest):cmd==="restore"?restore(src,dest):verifyBackup(src);
  console.log("OK: "+result.files.length+" files; backup created "+result.createdAt);
 }catch(e){console.error(e.message);process.exitCode=1;}
}
