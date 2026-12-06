declare module 'homey-zigbeedriver' {
  import Homey = require('homey');
  import { ZCLNode } from 'zigbee-clusters';

  export class ZigBeeDriver extends Homey.Driver {}

  export class ZigBeeLightDevice extends Homey.Device {
    zclNode: ZCLNode;
    getClusterEndpoint(cluster: { ID: number; NAME: string }): number | null;
    onNodeInit(args: {
      zclNode: ZCLNode;
      node?: Homey.ZigBeeNode;
      supportsHueAndSaturation?: boolean;
      supportsColorTemperature?: boolean;
    }): Promise<void>;
  }
}
