#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const [mode, distArg, snapshotArg] = process.argv.slice(2);
if (!['capture','publish'].includes(mode) || !distArg || !snapshotArg) throw new Error('Usage: publish-primary-edge-policy.mjs <capture|publish> <dist> <snapshot>');
const dist=path.resolve(distArg), snapshot=path.resolve(snapshotArg);
const expectedCommit=process.env.CF_PAGES_COMMIT_SHA||'';
function filename(release){return 'edge-security-policy-'+release.commit.toLowerCase()+'-'+release.edgePolicyFingerprint.toLowerCase()+'.json';}
function primaryFilename(release){return 'edge-security-policy-primary-'+release.commit.toLowerCase()+'-'+release.edgePolicyFingerprint.toLowerCase()+'.json';}
function matches(pathname,pattern){return pattern.endsWith('/*')?pathname.startsWith(pattern.slice(0,-1)):pathname===pattern;}
function effectiveCsp(policy,pathname){let value='';for(const rule of policy.rules){if(matches(pathname,rule.pattern)&&rule.headers?.['Content-Security-Policy'])value=rule.headers['Content-Security-Policy'];}return value||policy.rules.find(rule=>rule.pattern==='/*')?.headers?.['Content-Security-Policy']||'';}
function validate(release,policy,immutableBytes){
 assert.equal(release?.schemaVersion,1,'Primary release marker schema is unsupported.');
 assert.equal(release?.site,'CURIOID','Primary release marker site is invalid.');
 assert.equal(release?.branch,'main','Primary release branch is invalid.');
 assert.equal(release?.environment,'production','Primary release environment is invalid.');
 assert.match(release?.commit||'',/^[a-f0-9]{40,64}$/i,'Primary release commit is invalid.');
 assert.match(release?.edgePolicyFingerprint||'',/^[a-f0-9]{64}$/i,'Primary policy fingerprint is invalid.');
 if(expectedCommit)assert.equal(release.commit.toLowerCase(),expectedCommit.toLowerCase(),'Primary policy snapshot commit differs from Cloudflare Pages commit.');
 assert.equal(policy?.version,1,'Primary edge policy version is unsupported.');
 assert.ok(Array.isArray(policy.rules)&&policy.rules.length,'Primary edge policy has no rules.');
 assert.equal(policy.fingerprint,release.edgePolicyFingerprint,'Primary release and policy fingerprints differ.');
 const digest=createHash('sha256').update(JSON.stringify({version:policy.version,source:policy.source,rules:policy.rules})).digest('hex');
 assert.equal(digest,policy.fingerprint,'Primary edge policy fingerprint does not match exact rules.');
 assert.equal(immutableBytes,JSON.stringify(policy)+'\n','Commit-addressed primary policy is not byte-identical to stable policy.');
 const global=policy.rules.find(rule=>rule.pattern==='/*');
 assert.ok(global,'Primary policy is missing its global header rule.');
 for(const name of ['Strict-Transport-Security','X-Content-Type-Options','X-Frame-Options','Referrer-Policy','Permissions-Policy','Content-Security-Policy'])assert.ok(global.headers?.[name],'Primary policy is missing '+name+'.');
 const csp=global.headers['Content-Security-Policy'];
 for(const [directive,source] of [['default-src',"'self'"],['object-src',"'none'"],['frame-ancestors',"'self'"]]){
  const item=csp.split(';').map(x=>x.trim()).find(x=>x.split(/\s+/,1)[0].toLowerCase()===directive);
  assert.ok(item?.split(/\s+/).includes(source),'Primary CSP is missing '+directive+' '+source+'.');
 }
 assert.ok(!/(?:script-src(?:-elem)?|style-src(?:-elem|-attr)?)[^;]*'unsafe-inline'/i.test(csp),'Primary CSP must not use unsafe-inline.');
 const hypnograft=effectiveCsp(policy,'/curioid/apps/hypnograft/');
 assert.ok(hypnograft.includes("'sha256-P1YPIOZAlreOytTOWOeecXF7uDjBFP6fbxuaCtsY0f8='"),'HYPNOGRAFT primary response CSP is missing its exact inline bootstrap hash.');
}
if(mode==='capture'){
 const markerBytes=fs.readFileSync(path.join(dist,'curioid-release.json'),'utf8');
 const release=JSON.parse(markerBytes);
 const policy=JSON.parse(fs.readFileSync(path.join(dist,'edge-security-policy.json'),'utf8'));
 const immutable=fs.readFileSync(path.join(dist,filename(release)),'utf8');
 validate(release,policy,immutable);
 const appPages=[];
 const visit=(dir,rel='')=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const abs=path.join(dir,entry.name),p=path.posix.join(rel,entry.name);if(entry.isDirectory())visit(abs,p);else if(entry.isFile()&&p.startsWith('apps/')&&/\.html?$/i.test(p))appPages.push(p);}};
 visit(dist);
 assert.ok(appPages.length>=58,'Primary policy build includes only '+appPages.length+' app HTML routes.');
 fs.rmSync(snapshot,{recursive:true,force:true});fs.mkdirSync(snapshot,{recursive:true});
 fs.writeFileSync(path.join(snapshot,'curioid-primary-release.json'),markerBytes);
 fs.writeFileSync(path.join(snapshot,primaryFilename(release)),immutable);
 console.log('Captured primary policy '+release.edgePolicyFingerprint+' for '+release.commit+' across '+appPages.length+' app routes.');
}else{
 const markerBytes=fs.readFileSync(path.join(snapshot,'curioid-primary-release.json'),'utf8'),release=JSON.parse(markerBytes);
 const policyBytes=fs.readFileSync(path.join(snapshot,primaryFilename(release)),'utf8'),policy=JSON.parse(policyBytes);
 validate(release,policy,policyBytes);
 fs.mkdirSync(dist,{recursive:true});
 fs.writeFileSync(path.join(dist,'curioid-primary-release.json'),markerBytes);
 fs.writeFileSync(path.join(dist,primaryFilename(release)),policyBytes);
 assert.equal(fs.readFileSync(path.join(dist,'curioid-primary-release.json'),'utf8'),markerBytes);
 assert.equal(fs.readFileSync(path.join(dist,primaryFilename(release)),'utf8'),policyBytes);
 console.log('Published immutable primary policy files for '+release.commit+'.');
}
