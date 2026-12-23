---
name: liquid-glass-native
description: Liquid Glass in native mobile UI - the EstateOS Expo / React Native app (apps/mobile), and SwiftUI or UIKit. Covers Apple's real glass on iPhone (expo-glass-effect, NativeTabs), the drawn glass look on Android, readability, Reduce Transparency, Reduce Motion, scrolling speed and vibration. Use when writing, restyling or reviewing buttons, headers, tab bars, menus, sheets, dialogs, cards or press feedback in apps/mobile, or when the user mentions Liquid Glass, glassmorphism or iOS 26 for the phone app. For web pages use the liquid-glass skill instead.
---

# Liquid Glass in native apps

Based on [Claude-Liquid-Glass-Skill](https://github.com/zakisheriff/Claude-Liquid-Glass-Skill) by zakisheriff (its
README names the MIT licence), rewritten for Expo SDK 58, Android and EstateOS. Where this skill and
`docs/mobile/DESIGN_SYSTEM.md` differ, the design system wins: read its "Liquid Glass" section first.

## Rules

1. **On iPhone, use Apple's glass where Apple has it.** The system tab bar, menus, alerts, sheets and switches stay
   the system's own. A floating control of ours uses `AppleGlass` (`components/ui/apple-glass.tsx`), never a
   `BlurView` or a see-through fill made to look like glass. Without iOS 26, the drawn look is the fallback.
2. **Glass is for controls that float over content**, not for body text, list rows or a whole page. Group
   neighbouring buttons in one body (`HeroActions`, `FrostedGroup`). Never put glass on glass.
3. **One vibration per save, none per tap.** The original skill asks for a vibration on every touch. The owner decided
   otherwise: a mutation opts in with `meta: SAVES` (`lib/haptics.ts`), and nothing else vibrates. System controls
   keep their own.
4. **Readable first.** Text on glass keeps 4.5:1 over the brightest and darkest thing that can be behind it, in light
   and dark. Add the case to `theme/tokens.test.ts`. Tint only for meaning: main action, chosen, destructive.
5. **The person's settings win.** `useGlass()` is already false when the member has not chosen the look, and with
   Reduce Transparency (iPhone) or High contrast text (Android). Movement stops with Reduce Motion.

## What to use

| Need | iPhone | Android |
| --- | --- | --- |
| Tab bar | `NativeTabs` from `expo-router/native-tabs` | `FloatingTabBar` |
| Round header buttons | `HeroActions`, `HeroButton`, `FrostedGroup`, `FrostedButton` (Apple's glass inside) | the same, drawn |
| Menu, question, switch | the system's, through `useActionSheet`, `ask`, `Toggle` | our glass pane, through the same calls |
| Another floating control | `AppleGlass` as its first child | `controlRim` and a see-through fill |
| Card or sheet of content | tokens: `useColors()`, `cardEdge`, `groundStyle` | the same |

```tsx
const apple = useAppleGlass();
<View style={[styles.pill, apple ? null : [styles.drawn, controlRim]]}>
  <AppleGlass radius={22} />   {/* draws nothing without iOS 26 or with the look off */}
  {children}
</View>
```

## expo-glass-effect (SDK 58)

- Check both `isLiquidGlassAvailable()` and `isGlassEffectAPIAvailable()`: some iOS 26 betas crash without the second.
  `useAppleGlass()` does, together with the member's choice.
- `glassEffectStyle`: `"regular"` over photos and mixed content, `"clear"` over a calm dark ground (the green header),
  `"none"` to fade out: `{ style, animate: true, animationDuration }`.
- **Never fade glass with `opacity`,** on it or on a parent: UIKit then skips the effect. Animate the style instead.
- Give it only a shape. No `backgroundColor`, border or shadow: they cover the material.
- Set `colorScheme` when the app's mode can differ from the phone's, or the glass is light on a dark screen.
- `isInteractive` needs the touch to reach the glass. Ours lies behind a `PressScale`, which gives the feedback.
- `GlassContainer spacing` merges separate glass views. Several buttons in one `AppleGlass` body need no container.
- Text on Apple's glass can adapt to what lies behind it: `PlatformColor("labelColor")`, on glass lower than 65 pt
  (from the README of `@callstack/liquid-glass`). Do not add that package: it draws the same glass as this one.

## NativeTabs (expo-router 58)

The path is `expo-router/native-tabs`; `unstable-native-tabs` is the old one. Icon, label and badge are children, not
`options`: `NativeTabs.Trigger.Icon sf={{ default, selected }} md="home"`, `NativeTabs.Trigger.Label`,
`NativeTabs.Trigger.Badge`. `minimizeBehavior="onScrollDown"` gives the shrinking iOS 26 bar.

## Android

There is no system glass, so the look is drawn, and drawing has a cost (Galaxy A73, Leads list, per frame):
blurred shadows 77 ms, a drawn rim 29 ms, the solid look 22 ms.

- No `elevation` and no blurred `boxShadow` on a see-through surface. Use `cardEdge` or `controlRim`.
- No live blur per card or row. One blur for the whole tab bar is the limit.
- What floats over text (menu, dialog, message) is almost solid: `useGlassPane()`.

## Review checklist

- [ ] No `BlurView` or see-through fill standing in for glass on iPhone when `useAppleGlass()` is true
- [ ] No opacity animation on glass or its parents
- [ ] Neighbouring buttons share one body; no glass on glass; no text or rows made of glass
- [ ] Tint has a meaning
- [ ] Right with the look off, in light and dark, with Reduce Transparency or High contrast text, and Reduce Motion
- [ ] No new vibration outside `meta: SAVES`
- [ ] Lists still scroll smoothly on a mid-range Android phone
- [ ] Seen on a real phone. The simulator does not draw the highlights properly

## More

- [references/shapes-and-testing.md](references/shapes-and-testing.md): concentric shapes, morphing, testing, quirks.
- [references/swiftui.md](references/swiftui.md): the SwiftUI component map and snippets.
