import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { PhilipsEffectsCluster } from '../.homeybuild/lib/PhilipsEffectsCluster.js';

class FakeZigBeeLightDevice {
  constructor() {
    this.capabilityValues = new Map();
    this.capabilityWrites = [];
  }

  async onNodeInit({ zclNode }) {
    this.zclNode = zclNode;
  }

  getClusterEndpoint(cluster) {
    for (const [endpointId, endpoint] of Object.entries(this.zclNode.endpoints)) {
      if (endpoint.clusters?.[cluster.NAME]) return Number(endpointId);
    }
    return null;
  }

  registerCapabilityListener() {}

  async setCapabilityValue(capability, value) {
    this.events.push(`state:${capability}:${value}`);
    this.capabilityWrites.push([capability, value]);
    this.capabilityValues.set(capability, value);
  }

  async setWarning() {}

  async unsetWarning() {}
}

class FakeZigBeeDriver {
}

mock.module('homey-zigbeedriver', {
  exports: {
    ZigBeeLightDevice: FakeZigBeeLightDevice,
    ZigBeeDriver: FakeZigBeeDriver,
  },
});

const { default: FestaviaDevice } = await import('../.homeybuild/drivers/festavia/device.js');
const { default: FestaviaDriver } = await import('../.homeybuild/drivers/festavia/driver.js');

async function createFlowFixture(transport, values = {}) {
  const events = [];
  const device = new FestaviaDevice();
  device.events = events;
  device.capabilityValues = new Map(Object.entries(values));
  await device.onNodeInit({
    zclNode: {
      endpoints: {
        11: {
          clusters: {
            [PhilipsEffectsCluster.NAME]: {
              multiColor: async ({ data }) => {
                events.push(`send:${Buffer.from(data).toString('hex')}`);
                await transport();
              },
            },
          },
        },
      },
    },
  });

  let listener;
  const driver = new FestaviaDriver();
  driver.homey = {
    flow: {
      getActionCard(id) {
        assert.equal(id, 'set_festavia_effect');
        return {
          registerRunListener(callback) {
            listener = callback;
            return this;
          },
        };
      },
    },
  };
  await driver.onInit();
  return { device, events, listener };
}

test('Flow sends Opal through the device and resolves true after publishing state', async () => {
  const { device, events, listener } = await createFlowFixture(async () => {});

  const result = await listener({ device, effect: 'opal' }, {});

  assert.equal(result, true);
  assert.deepEqual(events, [
    'send:2100010b',
    'state:festavia_effect:opal',
    'state:onoff:true',
  ]);
  assert.deepEqual(device.capabilityWrites, [
    ['festavia_effect', 'opal'],
    ['onoff', true],
  ]);
});

test('Flow propagates transport errors without changing the previous effect', async () => {
  const failure = new Error('unsupported by device');
  const { device, events, listener } = await createFlowFixture(
    async () => { throw failure; },
    { festavia_effect: 'candle', onoff: false },
  );

  await assert.rejects(listener({ device, effect: 'glisten' }, {}), error => error === failure);

  assert.deepEqual(events, ['send:2100010c']);
  assert.deepEqual(device.capabilityWrites, []);
  assert.equal(device.capabilityValues.get('festavia_effect'), 'candle');
  assert.equal(device.capabilityValues.get('onoff'), false);
});
