# Philips Hue Festavia

Control Philips Hue Festavia lights directly from Homey over Zigbee. A Hue Bridge is not required.

## Requirements

- A Homey with Zigbee support.
- A Festavia light supported by this driver.
- For local development, Node.js 24+ and pnpm.

## Install and pair

For local development, install and run the app against your selected Homey:

```sh
pnpm install
pnpm exec homey app run
```

Keep `homey app run` running while pairing. In the Homey app, choose **Devices → + → New device → Hue Festavia**. Factory-reset the light using its product instructions, power it on, and keep it near Homey during pairing. Select the **Hue Festavia** driver rather than Basic Zigbee.

Supported product IDs: `LCX012`, `LCX015`, `LCX016`, `LCX017`, `LCX024`, `LCX025`, `LCX026`, `LCX027`, `LCX028`, `LCX029`, `LCX030`, `LCX048`, and `LCX049`.

## Controls and effects

The driver provides on/off, dimming, hue, saturation, and color-temperature controls. Color capabilities and temperature limits are discovered from each light.

The **Effect** picker offers:

- None (stop)
- Candle
- Fireplace
- Prism (Colorloop)
- Sparkle
- Opal
- Glisten

You can also use the **Set native effect** Flow action. Presets turn the light on; **None** stops the effect without changing power or brightness. The picker shows the last effect set through this app, not live effect telemetry.

## Firmware notes

Effect support varies by model and firmware. Philips release notes associate Prism, Opal, and Glisten support with Festavia platform `100b-123` firmware `1.107.1`; this is not a family-wide firmware requirement. If a light rejects an effect, update it through supported Hue tools. The driver surfaces the device error and does not try alternate command IDs.

Speed and palette customization are not supported.
