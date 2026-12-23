# SwiftUI and UIKit (iOS 26 and later)

From [Claude-Liquid-Glass-Skill](https://github.com/zakisheriff/Claude-Liquid-Glass-Skill) by zakisheriff
(its README names the MIT licence). EstateOS has no Swift screens; read this only for a native module or a widget.
The haptics calls in the snippets follow the author's rule, not EstateOS's (see SKILL.md, rule 3).

## Golden Rules (from Apple's HIG)

1. **Glass belongs to the navigation/control layer, floating above content** — not the content itself. Don't apply glass to body text, list rows, or backgrounds behind bars.
2. **Recompiling with Xcode 26 already gives you most of this for free** — standard `NavigationStack`, `.toolbar`, `TabView`, `.searchable`, and sheets adopt Liquid Glass automatically. Only reach for manual `.glassEffect()` on *custom* controls.
3. **Group related glass elements** in a `GlassEffectContainer` so they blend/morph as one shape instead of separate floating blobs.
4. **Tint with meaning only** — reserve tint for real semantic state (destructive, primary, selection), not decoration.
5. **Test with Reduce Transparency, Increase Contrast, and Reduce Motion on.** If it breaks, it's decoration, not Liquid Glass.

## Component → API Map (SwiftUI)

| Component | Native API | Notes |
|---|---|---|
| Standard button | `.buttonStyle(.glass)` | default for secondary/tertiary actions |
| Primary/CTA button | `.buttonStyle(.glassProminent)` | one per screen, ideally |
| Circular icon button | `.buttonStyle(.glass or .glassProminent)` + `.buttonBorderShape(.circle)` | **preferred icon-button idiom** — not a fixed frame + raw glassEffect |
| Custom shaped control | `.glassEffect(.regular, in: shape)` | e.g. `.rect(cornerRadius:)`, `.circle`, `Capsule()` |
| Interactive glass (custom tappable) | `.glassEffect(.regular.interactive())` | for custom surfaces that respond to touch |
| **Tinted selectable glass** (pills, segmented, status chips) | `.glassEffect(.regular.tint(color).interactive(), in: shape)` | tint the **glass value itself**, chained — different from a Button's `.tint()` modifier |
| Grouped floating controls (icon clusters, FABs) | `GlassEffectContainer(spacing:) { ... }` | blends + enables morphing |
| Morph between states | `.glassEffectID(_:in:)` inside a container + matched transition | smooth shape transform |
| Nav bar / toolbar | `NavigationStack` + `.toolbar` (automatic) | don't hand-roll a bar |
| Tab bar | `TabView` (automatic) | don't hand-roll a bar |
| Search bar | `.searchable(text:)` (preferred) | see note below |
| Text input | System `TextField`/`SecureField`, wrapped in `.glassEffect(.regular, in:)` capsule/rect when custom-framed | avoid flat bordered fields |
| Sheet / popover | System `.sheet`/`.popover` (automatic) | glass chrome applied by system |

### Search bar nuance
Prefer `.searchable(text:)` — it adopts Liquid Glass automatically. A **custom `TextField` wrapped in a real `.glassEffect(.regular, in: RoundedRectangle(...))`** is acceptable when you need inline placement, a controlled placeholder color, or custom trailing controls (this is the pattern in the Halal-It reference app's search + sign-in fields). What is never acceptable is a search field faked with `.ultraThinMaterial`/opacity instead of `.glassEffect`.

## Quick Snippets (SwiftUI)

Tinted, selectable, interactive glass pill (the workhorse pattern for chips/segments):
```swift
Text(label)
    .padding(.horizontal, 14).padding(.vertical, 8)
    .glassEffect(.regular.tint(isOn ? Brand.greenSoft : .clear).interactive(), in: Capsule())
```

Circular icon button:
```swift
Button { HapticManager.shared.trigger(.lightImpact); action() } label: {
    Image(systemName: "location.fill")
}
.buttonStyle(.glassProminent)
.buttonBorderShape(.circle)
.tint(Brand.green)
```

Grouped icon cluster (morphing):
```swift
GlassEffectContainer(spacing: 24) {
    HStack(spacing: 24) {
        Image(systemName: "scribble.variable").frame(width: 72, height: 72).glassEffect()
        Image(systemName: "eraser.fill").frame(width: 72, height: 72).glassEffect()
    }
}
```

Primary / secondary buttons:
```swift
Button("Confirm") { }.buttonStyle(.glassProminent)
Button("Cancel", role: .cancel) { }.buttonStyle(.glass)
```

## Fallback / Availability (SwiftUI)
Only pre-iOS-26 targets get an `.ultraThinMaterial` fallback, and only inside an `#available(iOS 26, *)` branch. If the deployment target is iOS 26+, delete the fallback — keep no legacy styling.
