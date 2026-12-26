import EmbeddedPostgres from 'embedded-postgres';
import { randomBytes } from 'node:crypto';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import { spawn } from 'node:child_process';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const folder=await mkdtemp(join(tmpdir(),'momsafe-test-pg-'));
const secret=()=>randomBytes(32).toString('base64url');
const password=secret(),appPass=secret(),port=5543;
const pg=new EmbeddedPostgres({databaseDir:folder,user:'postgres',password,port,persistent:false,autoRehydrateSymlinks:true,authMethod:'scram-sha-256',postgresFlags:['-h','127.0.0.1','-c','unix_socket_directories='],onLog:()=>{},onError:e=>console.error('Postgres test error',String(e))});
const env={...process.env,MOMSAFE_MODE:'development',MOMSAFE_ADMIN_DATABASE_URL:`postgresql://postgres:${password}@127.0.0.1:${port}/postgres`,MOMSAFE_APP_DB_PASSWORD:appPass,MOMSAFE_DATABASE_URL:`postgresql://momsafe_app:${appPass}@127.0.0.1:${port}/postgres`,MOMSAFE_ENCRYPTION_KEY:secret(),MOMSAFE_HMAC_KEY:secret()};
const run=(cmd,args)=>new Promise((resolve,reject)=>{let child=spawn(cmd,args,{cwd:root,env,stdio:'inherit'});child.on('error',reject);child.on('exit',c=>c===0?resolve():reject(Error('Command failed: '+c)))});
let started=false;
try{await pg.initialise();await pg.start();started=true;const c=pg.getPgClient();await c.connect();console.log('Testing database:',(await c.query('SHOW server_version')).rows[0].server_version);await c.end();await run('python',['-m','backend.migrate']);await run('python',['-m','unittest','discover','-s','tests','-p','test_*.py','-v']);if(process.argv.includes('--browser'))await run('python',['tests/browser_test.py']);}catch(e){console.error(e.message);process.exitCode=1}finally{if(started)await pg.stop();await rm(folder,{recursive:true,force:true});}
