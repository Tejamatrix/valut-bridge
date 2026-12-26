import EmbeddedPostgres from 'embedded-postgres';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const local=resolve(process.env.MOMSAFE_LOCAL_DIR||join(root,'.local'));
const dbdir=join(local,'pg');
const config=join(local,'dev-config.json');
const secret=()=>randomBytes(32).toString('base64url');
await mkdir(local,{recursive:true,mode:0o700});
if(!existsSync(config)){
 if(existsSync(join(dbdir,'PG_VERSION')))throw Error('Database exists but key file is missing. Do not generate replacement keys.');
 await writeFile(config,JSON.stringify({password:secret(),appPass:secret(),enc:secret(),mac:secret()}),{flag:'wx',mode:0o600});
}
const c=JSON.parse(await readFile(config,'utf-8'));
const port=5544,webPort=8000,base='http://127.0.0.1:'+webPort;
const pg=new EmbeddedPostgres({databaseDir:dbdir,user:'postgres',password:c.password,port,persistent:true,autoRehydrateSymlinks:true,authMethod:'scram-sha-256',postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{},onError:()=>{}});
const python=process.env.MOMSAFE_PYTHON||'python';
const env={...process.env,MOMSAFE_MODE:'development',MOMSAFE_HTTPS:'0',MOMSAFE_ENABLE_PGVECTOR:'0',MOMSAFE_ADMIN_DATABASE_URL:`postgresql://postgres:${c.password}@127.0.0.1:${port}/postgres`,MOMSAFE_APP_DB_PASSWORD:c.appPass,MOMSAFE_DATABASE_URL:`postgresql://momsafe_app:${c.appPass}@127.0.0.1:${port}/postgres`,MOMSAFE_ENCRYPTION_KEY:c.enc,MOMSAFE_HMAC_KEY:c.mac};
const run=args=>new Promise((resolve,reject)=>{const p=spawn(python,args,{cwd:root,env,stdio:'inherit'});p.on('error',reject);p.on('exit',code=>code===0?resolve():reject(Error('Command failed: '+code)))});
let server,started=false,closing=false;
async function finish(code=0){if(closing)return;closing=true;if(server&&!server.killed)server.kill();if(started)try{await pg.stop()}catch{console.error('Database shutdown needs attention.')}process.exit(code)}
process.on('SIGINT',()=>finish());process.on('SIGTERM',()=>finish());
try{
 console.log('MomSafe development: FICTIONAL DATA ONLY. Starting local PostgreSQL.');
 if(!existsSync(join(dbdir,'PG_VERSION')))await pg.initialise();
 await pg.start();started=true;await run(['-m','backend.migrate']);
 server=spawn(python,['-m','uvicorn','backend.main:app','--host','127.0.0.1','--port',String(webPort),'--no-access-log'],{cwd:root,env,stdio:'inherit'});
 server.on('error',()=>finish(1));server.on('exit',code=>{if(!closing)finish(code||0)});
 let healthy=false;
 for(let i=0;i<80&&!closing;i++){try{let r=await fetch(base+'/api/health');if(r.ok){let h=await r.json();if(h.mode==='development'&&h.clinical_release===false&&h.database==='postgresql'){healthy=true;break}}}catch{}await new Promise(r=>setTimeout(r,250))}
 if(!healthy)throw Error('Application did not become healthy.');
 console.log('MomSafe is ready: '+base+' (keep this window open; Ctrl+C stops it).');
 if(process.env.MOMSAFE_NO_OPEN!=='1'){
  let child=process.platform==='win32'?spawn('cmd.exe',['/d','/c','start','','http://127.0.0.1:8000'],{stdio:'ignore',detached:true}):spawn(process.platform==='darwin'?'open':'xdg-open',[base],{stdio:'ignore',detached:true});
  child.on('error',()=>{});child.unref();
 }
}catch(e){console.error('Startup failed:',e.message);await finish(1)}
