'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { STATIONS, MODELS, LEVELS } = require('../server/sources/section');

test('section presets include Zhuhai and both pressure-level models', () => {
  assert.ok(STATIONS.some((station) => station.id === 'zhuhai' && station.station === '59488'));
  assert.ok(!STATIONS.some((station) => station.id === 'hongkong'));
  assert.ok(MODELS.ecmwf_ifs025);
  assert.ok(MODELS.ecmwf_aifs025_single);
  assert.ok(LEVELS.includes(850));
  assert.ok(LEVELS.includes(200));
});
