import { type ZigBeeNode } from 'homey';
import { ZigBeeLightDevice } from 'homey-zigbeedriver';
import { type ZCLNode } from 'zigbee-clusters';
import { PhilipsEffectsCluster } from '../../lib/PhilipsEffectsCluster.js';
import { encodeEffect } from '../../lib/festavia-effects.js';

const EFFECTS_UNAVAILABLE_WARNING = 'Native effects are unavailable: cluster 0xFC03 is missing.';

type NodeInitArgs = {
  zclNode: ZCLNode;
  node?: ZigBeeNode;
  supportsHueAndSaturation?: boolean;
  supportsColorTemperature?: boolean;
};

export default class FestaviaDevice extends ZigBeeLightDevice {
  private effectsEndpointId: number | null = null;
  private effectQueue: Promise<void> = Promise.resolve();

  async onNodeInit(args: NodeInitArgs): Promise<void> {
    await super.onNodeInit(args);
    this.registerCapabilityListener('festavia_effect', value => this.setEffect(value));

    this.effectsEndpointId = this.getClusterEndpoint(PhilipsEffectsCluster);
    if (this.effectsEndpointId === null) {
      await this.setWarning(EFFECTS_UNAVAILABLE_WARNING);
      return;
    }

    await this.unsetWarning();
  }

  setEffect(effect: string): Promise<void> {
    let data: Buffer;
    try {
      data = encodeEffect(effect);
    } catch (error) {
      return Promise.reject(error);
    }

    const command = this.effectQueue.then(async () => {
      await this.getEffectsCluster().multiColor({ data });
      await this.setCapabilityValue('festavia_effect', effect);
      if (effect !== 'none') {
        await this.setCapabilityValue('onoff', true);
      }
    });

    this.effectQueue = command.catch(() => undefined);
    return command;
  }

  protected getEffectsCluster(): PhilipsEffectsCluster {
    if (this.effectsEndpointId === null) {
      throw new Error(EFFECTS_UNAVAILABLE_WARNING);
    }

    return this.zclNode.endpoints[this.effectsEndpointId].clusters[PhilipsEffectsCluster.NAME] as PhilipsEffectsCluster;
  }
}
