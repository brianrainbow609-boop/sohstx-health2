import * as math from './math.mjs';

export const MODELS = {
  convert: {
    name: 'Unit conversion', formula: 'Output = input × source factor ÷ target factor',
    limits: 'Units must share a dimension. Pounds (lb) measure mass. Pound-force (lbf) measures force.',
    fields: [['value', 'Quantity']], outputs: {},
    run: (input) => ({converted: math.convert(input.value, input.group, input.from, input.to)}),
  },
  solidMass: {
    name: 'Mass from shape and density', formula: 'Mass = volume × density. Box V = L × W × H. Cylinder V = π × (D/2)² × L.',
    limits: 'Solid, uniform shapes with user-entered density. Voids, attachments, contents and material variability are excluded.',
    fields: [['a', 'Box length or cylinder diameter (m)'], ['b', 'Box width or cylinder length (m)'], ['c', 'Box height (m)'], ['density', 'Density (kg/m³)']],
    outputs: {volume: 'Volume (m³)', mass: 'Mass (kg)'},
  },
  centerOfMass: {
    name: 'Center of mass', formula: 'x = (mA × xA + mB × xB) ÷ (mA + mB)',
    limits: 'Two point masses on one signed axis with a shared datum. Three-dimensional offsets and suspension behavior are excluded.',
    fields: [['massA', 'Mass A (kg)'], ['positionA', 'Position A (m)'], ['massB', 'Mass B (kg)'], ['positionB', 'Position B (m)']],
    outputs: {totalMass: 'Total mass (kg)', position: 'Center of mass position (m)'},
  },
  supportReactions: {
    name: 'Two-support load distribution', formula: 'RB = F × x ÷ L. RA = F − RB.',
    limits: 'One static vertical point load between simple supports. Offset x is measured from A along span L. Beam weight, stiffness, extra loads and dynamics are excluded.',
    fields: [['force', 'Vertical load (kN)'], ['span', 'Support span (m)'], ['offset', 'Load offset from A (m)']],
    outputs: {reactionA: 'Support A reaction (kN)', reactionB: 'Support B reaction (kN)'},
  },
  slingTension: {
    name: 'Symmetric two-leg sling tension', formula: 'T = F ÷ (2 × sin θ)',
    limits: 'θ is each leg’s angle above horizontal (0.1–90° in this model). Static vertical load, two identical, equally loaded legs. Excludes rigging weight, unequal loading, hardware effects and dynamics. The angle domain is a numerical limit.',
    fields: [['force', 'Vertical load (kN)'], ['angle', 'Each leg above horizontal (degrees)']],
    outputs: {perLeg: 'Idealized tension per leg (kN)'},
  },
  boomGeometry: {
    name: 'Boom segment geometry', formula: 'Horizontal projection = L × cos θ. Vertical projection = L × sin θ.',
    limits: 'Straight rigid segment measured from its pivot, 0–90° above horizontal. Pivot offsets, deflection, jib, reeving and hook geometry are excluded.',
    fields: [['length', 'Pivot-to-tip length (m)'], ['angle', 'Angle above horizontal (degrees)']],
    outputs: {horizontal: 'Horizontal projection (m)', vertical: 'Vertical projection (m)'},
  },
  bearingPressure: {
    name: 'Average bearing pressure', formula: 'p = entered reaction ÷ entered contact area (kN/m² = kPa)',
    limits: 'Uniform contact pressure with user-entered force and area. Peak pressure, soil response, load spread, pad stiffness and settlement are excluded.',
    fields: [['force', 'Entered reaction (kN)'], ['area', 'Entered contact area (m²)']],
    outputs: {pressure: 'Average pressure (kPa)'},
  },
};
