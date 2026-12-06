import { ZigBeeDriver } from 'homey-zigbeedriver';
import '../../lib/PhilipsEffectsCluster.js';

export default class FestaviaDriver extends ZigBeeDriver {
  async onInit(): Promise<void> {
    this.homey.flow.getActionCard('set_festavia_effect').registerRunListener(async args => {
      await args.device.setEffect(args.effect);
      return true;
    });
  }
}
