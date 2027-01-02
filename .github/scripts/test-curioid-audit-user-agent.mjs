#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  createCurioidAuditRequestHeaders,
  createCurioidAuditUserAgent,
} from './curioid-audit-user-agent.mjs';

const userAgent = createCurioidAuditUserAgent(
  { version: () => 'Chromium 134.0.6998.35' },
  'Production Audit'
);
assert.match(userAgent, /Chrome\/134\.0\.6998\.35/);
assert.match(userAgent, /CURIOID-Production-Audit\/1\.0/);
assert.match(userAgent, /https:\/\/curioid\.pages\.dev\//);

const headers = createCurioidAuditRequestHeaders('Route Stress', 'application/json');
assert.equal(headers.Accept, 'application/json');
assert.equal(headers['User-Agent'], 'CURIOID-Route-Stress/1.0 (+https://curioid.pages.dev/)');

assert.throws(
  () => createCurioidAuditUserAgent({ version: () => 'not-a-version' }),
  /Cannot identify the Chromium version/
);

console.log('CURIOID audit client identity unit tests passed.');
