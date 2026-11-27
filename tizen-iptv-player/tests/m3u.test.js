'use strict';
// Run with: node tests/m3u.test.js
var assert = require('assert');
var M3U = require('../js/m3u.js');

var sample = [
  '#EXTM3U',
  '#EXTINF:-1 tvg-id="a1" tvg-logo="http://x/logo.png" group-title="News, Arabic",Al Jazeera, HD',
  'http://example.com/aj.m3u8',
  '#EXTINF:-1 group-title="Sports",Sport 1',
  '#EXTVLCOPT:http-user-agent=x',
  'https://example.com/s1.ts',
  'ftp://bad.example/x',
  '#EXTINF:-1,No group',
  'http://example.com/ng.ts',
  ''
].join('\r\n');

var channels = M3U.parse(sample);
assert.strictEqual(channels.length, 3, 'three valid stream entries');
assert.strictEqual(channels[0].name, 'Al Jazeera, HD', 'comma inside name is kept');
assert.strictEqual(channels[0].group, 'News, Arabic', 'comma inside quoted attribute is kept');
assert.strictEqual(channels[0].logo, 'http://x/logo.png');
assert.strictEqual(channels[0].url, 'http://example.com/aj.m3u8');
assert.strictEqual(channels[1].group, 'Sports');
assert.strictEqual(channels[1].url, 'https://example.com/s1.ts');
assert.strictEqual(channels[2].group, 'Other', 'missing group-title falls back to Other');
assert.strictEqual(channels[2].name, 'No group');

// URL without a preceding #EXTINF uses the URL as its name.
var bare = M3U.parse('http://a/b.ts\n');
assert.strictEqual(bare.length, 1);
assert.strictEqual(bare[0].name, 'http://a/b.ts');
assert.strictEqual(bare[0].group, 'Other');

// Empty / garbage input.
assert.strictEqual(M3U.parse('').length, 0);
assert.strictEqual(M3U.parse(undefined).length, 0);
assert.strictEqual(M3U.parse('#EXTM3U\n#EXTINF:-1,x\nnot-a-url\n').length, 0);

console.log('m3u tests passed');
