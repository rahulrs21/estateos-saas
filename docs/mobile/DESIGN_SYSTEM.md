# EstateOS mobile design system (the "rich look")

One look for every screen of the app in `apps/mobile`. It replaces the older `src/design` components
(removed in Phase 1, 2026-12) and the UI kits tried before (gluestack-ui, Tamagui, NativeWind). New
screens use only what is described here; anything missing is added here first, then used.

## Rules

- Style with `StyleSheet` and the tokens in `src/theme/tokens.ts` (`useColors()`, `useScheme()` from
  `@/theme`). No class names, no UI kits, no hard-coded colours outside the tokens (the one exception
  is white on the green hero).
- Every screen works in light and dark mode. Text meets WCAG 4.5:1 on what it sits on;
  `src/theme/tokens.test.ts` checks each text and background pair, the green hero included.
- Titles and button labels are in title case ("Save Changes"); body text is in sentence case.
- Every screen has loading, empty and error states (`components/ui/states.tsx`).
- Motion follows `docs/mobile/DESIGN_GUIDE.md`: press feedback at 0.97 scale (`PressScale`), no
  entrance animations on screens people open all day, and nothing moves with Reduce Motion on.
- A screen with a text field wraps itself in `KeyboardAvoidingView behavior="padding"`, on Android too:
  the app draws edge to edge, so Android no longer shrinks the window for the keyboard.
- The phone vibrates only when the server accepts a change the member made: put `meta: SAVES`
  (`lib/haptics.ts`) on the mutation. Never call `expo-haptics` from a screen or component.

## Layouts

| Screen kind | Build it with | Examples |
|---|---|---|
| Tab screen | `HeroHeader` (green, large title, actions, search) over a rounded sheet; content cards on `groupedBackground` | Leads, Inbox, Inventory |
| Pushed detail or list | `HeroHeader` with `onBack` over the rounded sheet | Contacts, Projects, Notifications |
| Task sheet (form, picker) | `RichSheet`: green top with close, cards, the server's message, the main action pinned on the gradient; options `richSheetOptions` | Edit Lead, Assign, Follow-up, Add Note |
| Small choice sheet | native `formSheet` that fits its content, its own title in `title3` | Change Stage, Switch Company |
| Full-screen moment | the green gradient with a soft `AuroraBackground` | App Lock, Copilot voice, Welcome (night) |

On Android, a task sheet is a modal: it fills the screen and `RichSheet` makes room for the status bar.
A form with unsaved work asks before closing through `useDiscardGuard` (`lib/use-discard-guard.ts`).
Such a sheet must not be a form sheet on Android, which can always be dragged away
(see New Lead in `app/(app)/_layout.tsx`).

## Building blocks (`src/components/ui`)

- **Text and icons:** `Text` (the type scale in tokens), `Glyph` (SF Symbols on iPhone, Material
  Symbols on Android; add a name to `SYMBOLS` before using it).
- **Forms (`rich-form.tsx`):** `FormCard` (white card, mint icon, title, footer), `FieldBox` (labelled
  grey field: multi-line, password with show/hide, error line, `ref` for "Next"), `ChoiceBox` (opens an
  `useActionSheet` list), `ChoicePills` and `FilterPill choice` (pick one), `SelectRow` (pick one from a
  list, with a round check), `SwitchRow`, `CardRow` (row with icon; `tint` and `destructive` tones),
  `ChipButton` (small tinted button).
- **Buttons:** `GradientButton` (the one main action, pinned at the bottom), `PrimaryButton` and
  `TintedButton` (inside cards and blocking screens), `HeroButton` (round, on the green header).
- **Opening a lead from its card:** `openLeadFromCard` (`features/leads/lead-transition.tsx`), so the
  avatar travels into the header.
- **AI on a screen:** `askAbout(kind, name)` (`features/copilot/ask-subject.ts`) from a `sparkles` button
  opens Ask AI over the record; `AiList` (`ai-text.tsx`) shows a titled list the AI wrote. Claude is asked
  only on a tap, the button says it uses the AI allowance, and written text says when it was written and
  to check it. Claude's words never vibrate the phone: nothing of the member's was saved.
- **Lists:** `FilterPill` (filter tabs, with counts), `ListRow`, `GroupedSection`, `StageLabel`,
  `Monogram` (initials avatar).
- **Feedback:** `useToast` (`toast.tsx`; one short message at the top, swipe or tap to dismiss),
  `EmptyState`, `ErrorState`, `FullScreenLoader`, `BlockingScreen` (`states.tsx`).
- **Brand:** `BrandMark`, `backgrounds/` (day circles and night aurora), `FloatingTabBar` (Liquid
  Glass on Android).

## Checking a change

Type check, lint and Jest in `apps/mobile`; then look at the screen on a phone in light and dark mode
before committing (`docs/mobile/PLAN.md` has the USB setup).
