#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const dist = path.resolve(process.argv[2] || 'website/v2/dist');
const markerPath = path.join(dist, 'curioid-release.json');
const wellKnownMarkerPath = path.join(dist, '.well-known', 'curioid-release.json');
const policyPath = path.join(dist, 'static-security-policy.json');
for (const file of [markerPath, policyPath]) if (!fs.existsSync(file)) throw new Error('Required release/policy file is missing: ' + file);
const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8'));
const policy = JSON.parse(fs.readFileSync(policyPath, 'utf8'));
const commit = process.env.CURIOID_SOURCE_SHA || process.env.GITHUB_SHA || '';
if (!/^[a-f0-9]{40,64}$/i.test(commit) || marker.commit !== commit) throw new Error('The immutable policy cannot be bound to a missing or mismatched GitHub production commit.');
if (marker.site !== 'CURIOID' || marker.branch !== 'main' || marker.environment !== 'production') throw new Error('The release marker is not a canonical CURIOID production release.');
if (policy.version !== 1 || !Array.isArray(policy.rules) || !policy.rules.length || !/^[a-f0-9]{64}$/i.test(policy.fingerprint || '')) throw new Error('The final static security policy has an unsupported schema or fingerprint.');
const calculatedFingerprint = createHash('sha256').update(JSON.stringify({version:policy.version,source:policy.source,rules:policy.rules})).digest('hex');
if (calculatedFingerprint !== policy.fingerprint) throw new Error('The static security policy fingerprint does not match its final rules.');
const fingerprint = policy.fingerprint.toLowerCase();
marker.staticSecurityFingerprint = fingerprint;
const serializedPolicy = JSON.stringify(policy) + '\n';
const immutablePath = path.join(dist, 'static-security-policy-' + commit.toLowerCase() + '-' + fingerprint + '.json');
fs.writeFileSync(immutablePath, serializedPolicy, 'utf8');
// Keep the commit-only static policy filename current for existing read-only verifiers.
// The Static finalization uses only the fingerprint-addressed immutable path.
fs.writeFileSync(path.join(dist, 'static-security-policy-' + commit.toLowerCase() + '.json'), serializedPolicy, 'utf8');
const serializedMarker = JSON.stringify(marker, null, 2) + '\n';
fs.writeFileSync(markerPath, serializedMarker, 'utf8');
fs.mkdirSync(path.dirname(wellKnownMarkerPath), {recursive:true});
fs.writeFileSync(wellKnownMarkerPath, serializedMarker, 'utf8');
const verified = JSON.parse(fs.readFileSync(immutablePath, 'utf8'));
if (verified.fingerprint !== marker.staticSecurityFingerprint || JSON.stringify(verified.rules) !== JSON.stringify(policy.rules)) throw new Error('Fingerprint-addressed immutable policy failed its final read-back check.');
console.log('Bound production release ' + commit + ' to exact static-policy fingerprint ' + fingerprint + '.');
console.log('Published immutable policy: ' + path.basename(immutablePath) + '.');
