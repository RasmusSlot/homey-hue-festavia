import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { PhilipsEffectsCluster } from '../.homeybuild/lib/PhilipsEffectsCluster.js';

class FakeZigBeeLightDevice {
  constructor() {
    this.capabilityValues = new Map();
    this.capabilityWrites = [];
    this.listeners = new Map();
    this.warning = null;
  }

  async onNodeInit({ zclNode }) {
    this.zclNode = zclNode;
    this.standardInitialized = true;
  }

  getClusterEndpoint(cluster) {
    for (const [endpointId, endpoint] of Object.entries(this.zclNode.endpoints)) {
      if (endpoint.clusters?.[cluster.NAME]) return Number(endpointId);
    }
    return null;
  }

  registerCapabilityListener(capability, listener) {
    this.listeners.set(capability, listener);
  }

  async setCapabilityValue(capability, value) {
    this.capabilityWrites.push([capability, value]);
    this.capabilityValues.set(capability, value);
  }

  async setWarning(message) {
    this.warning = message;
  }

  async unsetWarning() {
    this.warning = null;
  }
}

mock.module('homey-zigbeedriver', {
  exports: { ZigBeeLightDevice: FakeZigBeeLightDevice },
});

const { default: FestaviaDevice } = await import('../.homeybuild/drivers/festavia/device.js');
const effectsUnavailable = 'Native effects are unavailable: cluster 0xFC03 is missing.';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeEndpoint(multiColor) {
  return {
    clusters: multiColor
      ? { [PhilipsEffectsCluster.NAME]: { multiColor } }
      : {},
  };
}

async function createDevice({ endpoints, values = {} }) {
  const device = new FestaviaDevice();
  device.capabilityValues = new Map(Object.entries(values));
  await device.onNodeInit({ zclNode: { endpoints } });
  return device;
}

test('publishes a preset and turns on only after the command succeeds', async () => {
  const gate = deferred();
  const sentStarted = deferred();
  const sent = [];
  const device = await createDevice({
    endpoints: { 11: makeEndpoint(({ data }) => {
      sent.push(Buffer.from(data).toString('hex'));
      sentStarted.resolve();
      return gate.promise;
    }) },
    values: { onoff: false, dim: 0.35, festavia_effect: 'none' },
  });

  const request = device.listeners.get('festavia_effect')('glisten');
  await sentStarted.promise;
  assert.deepEqual(sent, ['2100010c']);
  assert.deepEqual(device.capabilityWrites, []);
  assert.deepEqual(Object.fromEntries(device.capabilityValues), {
    onoff: false,
    dim: 0.35,
    festavia_effect: 'none',
  });

  gate.resolve();
  await request;
  assert.deepEqual(device.capabilityWrites, [
    ['festavia_effect', 'glisten'],
    ['onoff', true],
  ]);
  assert.equal(device.capabilityValues.get('dim'), 0.35);
});

test('Stop leaves power and brightness state unchanged', async () => {
  const sent = [];
  const device = await createDevice({
    endpoints: { 11: makeEndpoint(async ({ data }) => sent.push(Buffer.from(data).toString('hex'))) },
    values: { onoff: false, dim: 0.2 },
  });

  await device.listeners.get('festavia_effect')('none');

  assert.deepEqual(sent, ['200000']);
  assert.deepEqual(device.capabilityWrites, [['festavia_effect', 'none']]);
  assert.equal(device.capabilityValues.get('onoff'), false);
  assert.equal(device.capabilityValues.get('dim'), 0.2);
});

test('a rejected command preserves the prior capability values', async () => {
  const failure = new Error('ZCL failure');
  const device = await createDevice({
    endpoints: { 11: makeEndpoint(() => Promise.reject(failure)) },
    values: { onoff: false, dim: 0.4, festavia_effect: 'candle' },
  });

  await assert.rejects(device.listeners.get('festavia_effect')('opal'), error => error === failure);
  assert.deepEqual(device.capabilityWrites, []);
  assert.deepEqual(Object.fromEntries(device.capabilityValues), {
    onoff: false,
    dim: 0.4,
    festavia_effect: 'candle',
  });
});

test('uses the endpoint that actually contains the effects cluster', async () => {
  const endpointsUsed = [];
  const device = await createDevice({
    endpoints: {
      11: makeEndpoint(),
      12: makeEndpoint(async () => endpointsUsed.push(12)),
    },
  });

  await device.setEffect('sparkle');

  assert.deepEqual(endpointsUsed, [12]);
  assert.deepEqual(device.capabilityWrites, [
    ['festavia_effect', 'sparkle'],
    ['onoff', true],
  ]);
});

test('keeps standard controls initialized and rejects effects when the cluster is missing', async () => {
  const device = await createDevice({ endpoints: { 11: makeEndpoint() } });

  assert.equal(device.standardInitialized, true);
  assert.equal(device.warning, effectsUnavailable);
  await assert.rejects(device.listeners.get('festavia_effect')('opal'), { message: effectsUnavailable });
  assert.deepEqual(device.capabilityWrites, []);
});

test('rejects invalid effect IDs without sending a command', async () => {
  let sends = 0;
  const device = await createDevice({
    endpoints: { 11: makeEndpoint(async () => { sends += 1; }) },
  });

  for (const effect of ['', 'invalid', 'constructor', '__proto__']) {
    await assert.rejects(device.setEffect(effect), {
      message: `Unknown Festavia effect: ${effect}`,
    });
  }
  assert.equal(sends, 0);
});

test('serializes overlapping selections and publishes them in invocation order', async () => {
  const first = deferred();
  const second = deferred();
  const firstStarted = deferred();
  const secondStarted = deferred();
  const sent = [];
  let calls = 0;
  const device = await createDevice({
    endpoints: { 11: makeEndpoint(({ data }) => {
      sent.push(Buffer.from(data).toString('hex'));
      calls += 1;
      if (calls === 1) {
        firstStarted.resolve();
        return first.promise;
      }
      secondStarted.resolve();
      return second.promise;
    }) },
  });

  const firstRequest = device.setEffect('candle');
  const secondRequest = device.setEffect('opal');
  await firstStarted.promise;
  assert.deepEqual(sent, ['21000101']);

  first.resolve();
  await firstRequest;
  await secondStarted.promise;
  assert.deepEqual(sent, ['21000101', '2100010b']);
  second.resolve();
  await secondRequest;

  assert.deepEqual(device.capabilityWrites, [
    ['festavia_effect', 'candle'],
    ['onoff', true],
    ['festavia_effect', 'opal'],
    ['onoff', true],
  ]);
});

test('continues the queue after a failed command and propagates its rejection', async () => {
  const first = deferred();
  const second = deferred();
  const firstStarted = deferred();
  const secondStarted = deferred();
  const sent = [];
  let calls = 0;
  const device = await createDevice({
    endpoints: { 11: makeEndpoint(({ data }) => {
      sent.push(Buffer.from(data).toString('hex'));
      calls += 1;
      if (calls === 1) {
        firstStarted.resolve();
        return first.promise;
      }
      secondStarted.resolve();
      return second.promise;
    }) },
    values: { festavia_effect: 'none', onoff: false },
  });

  const firstRequest = device.setEffect('candle');
  const secondRequest = device.setEffect('opal');
  await firstStarted.promise;
  const failure = new Error('first command rejected');
  first.reject(failure);
  await assert.rejects(firstRequest, error => error === failure);
  await secondStarted.promise;
  assert.deepEqual(sent, ['21000101', '2100010b']);

  second.resolve();
  await secondRequest;
  assert.deepEqual(device.capabilityWrites, [
    ['festavia_effect', 'opal'],
    ['onoff', true],
  ]);
});

test('does not replace a persisted effect or initialize a fresh value', async () => {
  const persisted = await createDevice({
    endpoints: { 11: makeEndpoint(async () => {}) },
    values: { festavia_effect: 'fireplace' },
  });
  const fresh = await createDevice({
    endpoints: { 11: makeEndpoint(async () => {}) },
    values: { festavia_effect: null },
  });

  assert.equal(persisted.capabilityValues.get('festavia_effect'), 'fireplace');
  assert.equal(fresh.capabilityValues.get('festavia_effect'), null);
  assert.deepEqual(persisted.capabilityWrites, []);
  assert.deepEqual(fresh.capabilityWrites, []);
});
