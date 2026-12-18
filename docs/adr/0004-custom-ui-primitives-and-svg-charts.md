# 0004: Custom Obsidian/Crimson UI Primitives and SVG Charts

Muscle Lab v1 is dark-only (`#08080A` obsidian ground, `#FF1E27` crimson accent) and built with custom `StyleSheet` primitives driven strictly by `DESIGN.md` tokens—without React Native Paper or Material themes. Interactions use `react-native-reanimated`, `react-native-gesture-handler`, `expo-haptics`, and lean `expo-audio` chimes, while **Progress** charts use custom `react-native-svg` views (tap-to-inspect points, no heavy pan/zoom gesture engine).

## Considered Options

- **React Native Paper (MD3, like `e-pon`)**: fast scaffolding, but Material elevation, ripple defaults, and theme wrappers fight a razor-sharp dark athletic aesthetic.
- **Recharts / WebView charts**: web-only and unsuitable for native 60/120fps Android screens.
- **Light + Dark theme toggle in v1**: doubles visual QA surface area before core gym UX is polished.

## Consequences

- Zero hard-coded hex values in feature screens; all colors, radii, spacing, and typography import from one token module.
- Initial font pairing (`Barlow Condensed` + `Plus Jakarta Sans` + `tabular-nums`) is centralized in tokens so experimenting with or reverting to `Orbitron` requires editing one file.
