# EstateOS Mobile: Design handoff

1. Put this whole `estateos-mobile-design` folder at the root of your mobile app project.
2. Open the project in VS Code and start Claude.
3. Paste **Prompt 1** below. Then paste Prompts 2–4 one at a time, each after the previous step
   works in the simulator.

What's inside:
- `DESIGN_SPEC.md`: colours, fonts, spacing, components, navigation and every screen.
- `screenshots/`: how each screen must look (`00-overview.png` shows them all).
- `screens/`: the exact markup of each screen, for precise sizes and text.

---

## Prompt 1: plan and foundation

```
Read estateos-mobile-design/DESIGN_SPEC.md completely, then look at every image in
estateos-mobile-design/screenshots/ and skim the files in estateos-mobile-design/screens/.
This is the new UI for the EstateOS mobile app, in Apple iOS style. It replaces the old
UI completely. Implement it exactly as designed.

First, inspect this project (package.json, app/ or src/, navigation, styling) and tell me:
- the stack you find (Expo or bare React Native, expo-router or React Navigation)
- which old UI files you will delete or replace
- which packages you need to add (expo-symbols, expo-blur, expo-image,
  @react-native-segmented-control/segmented-control, react-native-maps)
Wait for my OK before changing anything.

After my OK:
1. Create src/theme/tokens.ts with EXACTLY the tokens in section 1 of the spec.
2. Set up the navigation in section 2: native tab bar with the 5 tabs and an Inbox badge,
   native stacks with large titles, New Lead as a form sheet, Account as a modal.
   Every screen can be a placeholder for now.
3. Create src/mocks/ with the demo data shown in the screens.
Rules: use only token values, the system font and SF Symbols on iOS. No new design ideas.
```

## Prompt 2: shared components

```
Build the shared components in section 3 of estateos-mobile-design/DESIGN_SPEC.md,
in src/components/ui/. Get the sizes, radii, colours and separators from the spec and
from the matching elements in estateos-mobile-design/screens/. Add a temporary
"Component gallery" screen so I can check them in the simulator.
```

## Prompt 3: screens, one at a time

Send this once per screen, changing the screen name each time
(01 Today, 02 Leads, 03 Lead detail … 11 Account):

```
Build screen 01 Today exactly like estateos-mobile-design/screenshots/01-today.png
and estateos-mobile-design/screens/01-today.html, following section 4 of the spec.
Use the shared components and mock data. Copy the text word for word.
When done, list any difference between your screen and the screenshot and fix it.
```

## Prompt 4: final check

```
Compare every screen against its screenshot in estateos-mobile-design/screenshots/.
Check: spacing, font sizes and weights, colours (only token values), separators,
44pt minimum touch targets, safe areas, navigation between screens, and the
interactive parts (segmented controls, Agenda day picker and checkbox, the
"Move to …" button on Lead detail, suggested reply in Chat, the switch on New Lead).
Fix everything you find, then give me a short list of what you changed.
```

### Tips
- If something looks off, send Claude a simulator screenshot together with the design
  screenshot and say "make mine match this one".
- Once the screens match, ask Claude to replace `src/mocks/` with your Firestore data.
