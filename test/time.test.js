const test = require('node:test');
const assert = require('node:assert/strict');
const loadScripts = require('./load-scripts');

const { Time } = loadScripts(['src/shared/time.js'], ['Time']);

test('Time.parse accepts ss, mm:ss and hh:mm:ss', () => {
    assert.equal(Time.parse('45'), 45);
    assert.equal(Time.parse('01:30'), 90);
    assert.equal(Time.parse(' 1:02:03 '), 3723);
    assert.equal(Time.parse('1:30.5'), 90.5);
});

test('Time.parse rejects invalid input', () => {
    for (const input of ['', '  ', 'abc', '1:xx', '1::2', '1:2:3:4', '-5', undefined, null]) {
        assert.ok(Number.isNaN(Time.parse(input)), `expected NaN for ${JSON.stringify(input)}`);
    }
});

test('Time.format pads and adds hours when needed', () => {
    assert.equal(Time.format(0), '00:00');
    assert.equal(Time.format(90.9), '01:30');
    assert.equal(Time.format(3723), '01:02:03');
    assert.equal(Time.format(-4), '00:00');
    assert.equal(Time.format(NaN), '00:00');
});

test('Time.format and Time.parse round-trip', () => {
    for (const seconds of [0, 59, 60, 1439, 3600, 5025]) {
        assert.equal(Time.parse(Time.format(seconds)), seconds);
    }
});
