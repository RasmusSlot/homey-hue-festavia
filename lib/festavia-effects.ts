export type FestaviaEffect = 'none' | 'candle' | 'fireplace' | 'colorloop' | 'sparkle' | 'opal' | 'glisten';

const EFFECT_PAYLOADS: Readonly<Record<FestaviaEffect, string>> = Object.freeze({
  none: '200000',
  candle: '21000101',
  fireplace: '21000102',
  colorloop: '21000103',
  sparkle: '2100010a',
  opal: '2100010b',
  glisten: '2100010c',
});

export function encodeEffect(effect: string): Buffer {
  if (!Object.prototype.hasOwnProperty.call(EFFECT_PAYLOADS, effect)) {
    throw new Error('Unknown Festavia effect: ' + effect);
  }

  return Buffer.from(EFFECT_PAYLOADS[effect as FestaviaEffect], 'hex');
}
