import { Cluster, ZCLDataTypes } from 'zigbee-clusters';

export class PhilipsEffectsCluster extends Cluster {
  static get ID(): number {
    return 0xfc03;
  }

  static get NAME(): string {
    return 'philipsEffects';
  }

  static get ATTRIBUTES() {
    return super.ATTRIBUTES;
  }

  static get COMMANDS() {
    return {
      ...super.COMMANDS,
      multiColor: {
        id: 0x00,
        manufacturerId: 0x100b,
        args: { data: ZCLDataTypes.buffer },
      },
    };
  }

  declare multiColor: (args: { data: Buffer }) => Promise<void>;
}

Cluster.addCluster(PhilipsEffectsCluster);
