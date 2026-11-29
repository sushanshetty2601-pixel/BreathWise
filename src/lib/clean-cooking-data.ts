export interface CleanCookingOptionItem {
  habit: string;
  personalImpact: string;
  communityImpact: string;
  guidance: string;
}

export const CLEAN_COOKING_OPTIONS: readonly CleanCookingOptionItem[] = [
  {
    habit: "Induction or Electric Pressure Cooking",
    personalImpact: "Zero direct indoor combustion NO₂ & CO",
    communityImpact: "Displaces household gas/wood smoke in dense neighborhoods",
    guidance: "Switching daily simmering or boiling to electricity eliminates indoor exhaust peaks entirely.",
  },
  {
    habit: "High-Efficiency Range Hood & Cross-Draft",
    personalImpact: "Removes 60–85% of cooking particulate matter",
    communityImpact: "Prevents accumulation in multi-family ventilation stacks",
    guidance: "Run ventilation during and 10 minutes after any stove heating, keeping intake vents clean.",
  },
  {
    habit: "Eliminate Unvented Solid Fuel & Incense",
    personalImpact: "Avoids extreme indoor PM2.5 spikes (>300 µg/m³)",
    communityImpact: "Reduces neighborhood street-level background haze",
    guidance: "Replace wood burning, coal, or decorative incense with filtered electric warming alternatives.",
  },
];
