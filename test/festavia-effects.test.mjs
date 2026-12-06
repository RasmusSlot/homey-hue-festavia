import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ZCLNode } from 'zigbee-clusters';
import { encodeEffect } from '../.homeybuild/lib/festavia-effects.js';
import { PhilipsEffectsCluster } from '../.homeybuild/lib/PhilipsEffectsCluster.js';

const payloads = {
  none: '200000',
  candle: '21000101',
  fireplace: '21000102',
  colorloop: '21000103',
  sparkle: '2100010a',
  opal: '2100010b',
  glisten: '2100010c',
};

test('encodes every verified preset and Stop payload exactly', () => {
  for (const [effect, hex] of Object.entries(payloads)) {
    assert.equal(encodeEffect(effect).toString('hex'), hex);
  }
});

test('serializes the manufacturer command without a length prefix', async () => {
  let zclNode;
  const sentFrames = [];
  zclNode = new ZCLNode({
    endpointDescriptors: [{ endpointId: 11, inputClusters: [64515], outputClusters: [] }],
    sendFrame: async (endpointId, clusterId, frame) => {
      sentFrames.push({ endpointId, clusterId, frame: Buffer.from(frame) });
      queueMicrotask(() => {
        void zclNode.handleFrame(
          endpointId,
          clusterId,
          Buffer.from([0x1c, 0x0b, 0x10, frame[3], 0x0b, 0x00, 0x00]),
          { dstEndpoint: 1 },
        );
      });
    },
  });

  await zclNode.endpoints[11].clusters[PhilipsEffectsCluster.NAME].multiColor({
    data: encodeEffect('glisten'),
  });

  assert.equal(sentFrames.length, 1);
  assert.equal(sentFrames[0].endpointId, 11);
  assert.equal(sentFrames[0].clusterId, 64515);
  const { frame } = sentFrames[0];
  assert.equal(frame[0], 0x05);
  assert.deepEqual(frame.subarray(1, 3), Buffer.from('0b10', 'hex'));
  assert.equal(frame[4], 0x00);
  assert.deepEqual(frame.subarray(5), Buffer.from('2100010c', 'hex'));
});

test('propagates a negative manufacturer-specific default response', async () => {
  let zclNode;
  let sentFrame;
  zclNode = new ZCLNode({
    endpointDescriptors: [{ endpointId: 11, inputClusters: [64515], outputClusters: [] }],
    sendFrame: async (endpointId, clusterId, frame) => {
      sentFrame = Buffer.from(frame);
      queueMicrotask(() => {
        void zclNode.handleFrame(
          endpointId,
          clusterId,
          Buffer.from([0x1c, 0x0b, 0x10, frame[3], 0x0b, 0x00, 0x81]),
          { dstEndpoint: 1 },
        );
      });
    },
  });

  await assert.rejects(
    zclNode.endpoints[11].clusters[PhilipsEffectsCluster.NAME].multiColor({
      data: encodeEffect('opal'),
    }),
  );
  assert.deepEqual(sentFrame.subarray(5), Buffer.from('2100010b', 'hex'));
});
