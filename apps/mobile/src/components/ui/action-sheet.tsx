import { useCallback, useState, type ReactNode } from "react";
import { ActionSheetIOS, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { currentOpener, whereIs, type Opener, type Rect } from "@/lib/opener";
import { useColors, useGlass, useGlassPane, useSolidColors } from "@/theme";
import { hairline, radius, size } from "@/theme/tokens";

import { GlassPopup } from "./glass-popup";
import { Glyph } from "./glyph";
import { Text } from "./text";

export interface SheetAction {
  label: string;
  onPress: () => void;
  destructive?: boolean;
  /** The current choice in a pick-one list: a check beside it in the Liquid Glass menu. */
  selected?: boolean;
}

interface Request {
  title?: string;
  actions: SheetAction[];
}

interface MenuState { request: Request; from: Rect; closing: boolean }

/**
 * The choices behind a button. On iPhone, UIActionSheet. On Android, a grouped panel from the
 * bottom; with Liquid Glass on, a menu that grows out of the button that opened it. Render `sheet`
 * once in the screen and call `show` with the choices from a button's onPress; Cancel is added.
 */
export function useActionSheet(): { show: (request: Request) => void; sheet: ReactNode } {
  const { height } = useWindowDimensions();
  const colors = useSolidColors();
  const glass = useGlass();
  const pane = useGlassPane();
  const insets = useSafeAreaInsets();
  const [request, setRequest] = useState<Request | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);

  const show = useCallback((next: Request) => {
    if (Platform.OS === "ios") {
      const labels = [...next.actions.map(action => action.label), "Cancel"];
      const destructive = next.actions.map((action, index) => (action.destructive ? index : -1)).filter(index => index >= 0);
      ActionSheetIOS.showActionSheetWithOptions(
        { title: next.title, options: labels, cancelButtonIndex: labels.length - 1, destructiveButtonIndex: destructive },
        index => next.actions[index]?.onPress(),
      );
      return;
    }
    const button = glass ? currentOpener() : null;
    if (!button) { setRequest(next); return; }
    whenSettled(button, from => (from ? setMenu({ request: next, from, closing: false }) : setRequest(next)));
  }, [glass]);

  const choose = (action: SheetAction | null) => {
    setRequest(null);
    action?.onPress();
  };

  // The menu flows back while the choice already takes effect. An action may open the next menu
  // meanwhile, so only the menu that is closing is taken away.
  const closeMenu = (action: SheetAction | null) => {
    setMenu(current => (current ? { ...current, closing: true } : null));
    action?.onPress();
  };
  const gone = useCallback(() => setMenu(current => (current?.closing ? null : current)), []);

  if (Platform.OS === "ios") return { show, sheet: null };

  const face = pane?.face ?? colors.surface;
  const sheet = (
    <>
      {menu ? <GlassMenu key={`${menu.from.x},${menu.from.y},${menu.request.title ?? ""}`} menu={menu} onChoose={closeMenu} onGone={gone} /> : null}
      <Modal visible={request !== null} transparent animationType="slide" onRequestClose={() => choose(null)} statusBarTranslucent>
        <Pressable style={styles.backdrop} accessibilityLabel="Close" onPress={() => choose(null)} />
        <View style={[styles.panel, { paddingBottom: insets.bottom + 8 }]}>
          <View style={[styles.group, { backgroundColor: face }]}>
            {request?.title ? <Text variant="footnote" color="secondaryLabel" style={styles.title}>{request.title}</Text> : null}
            {/* A long list (a company's agents or lead sources) scrolls instead of running off the screen. */}
            <ScrollView style={{ maxHeight: height * 0.6 }} bounces={false}>
            {request?.actions.map((action, index) => (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                onPress={() => choose(action)}
                style={({ pressed }) => [styles.option, { borderTopColor: colors.separator, borderTopWidth: index > 0 || request.title ? hairline : 0 }, pressed ? { backgroundColor: colors.rowPressed } : null]}
              >
                <Text variant="body" color={action.destructive ? "destructive" : "tint"}>{action.label}</Text>
              </Pressable>
            ))}
            </ScrollView>
          </View>
          <Pressable accessibilityRole="button" onPress={() => choose(null)} style={({ pressed }) => [styles.group, styles.option, { backgroundColor: pressed ? colors.rowPressed : face }]}>
            <Text variant="headline" color="tint">Cancel</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  );

  return { show, sheet };
}

/** Where the button is once the keyboard (which moves the page) is away. */
function whenSettled(button: Opener, then: (from: Rect | null) => void) {
  if (!Keyboard.isVisible()) { whereIs(button, then); return; }
  const away = Keyboard.addListener("keyboardDidHide", () => {
    away.remove();
    // One frame for the page to take its place again.
    requestAnimationFrame(() => whereIs(button, then));
  });
  Keyboard.dismiss();
}

/** Liquid Glass's Menu: a quiet heading, one row a choice, a check on the current one. Exported for tests. */
export function GlassMenu({ menu, onChoose, onGone }: { menu: MenuState; onChoose: (action: SheetAction | null) => void; onGone: () => void }) {
  const colors = useColors();
  const { request, from, closing } = menu;
  const picks = request.actions.some(action => action.selected);
  return (
    <GlassPopup from={from} width={Math.max(248, Math.min(from.width, 360))} label={request.title ?? "Choices"} closing={closing} onClose={() => onChoose(null)} onGone={onGone}>
      <View style={styles.menu} accessibilityRole="menu">
        {request.title ? <Text variant="footnote" weight="600" color="secondaryLabel" numberOfLines={1} style={styles.heading}>{request.title}</Text> : null}
        {request.actions.map(action => (
          <Pressable
            key={action.label}
            accessibilityRole="menuitem"
            accessibilityState={picks ? { selected: Boolean(action.selected) } : undefined}
            onPress={() => onChoose(action)}
            style={({ pressed }) => [styles.item, pressed ? { backgroundColor: colors.fill } : null]}
          >
            <Text variant="body" weight={action.selected ? "600" : "400"} color={action.destructive ? "destructive" : "label"} style={styles.itemText}>{action.label}</Text>
            {action.selected ? <Glyph name="checkmark" size={15} color={colors.tint} weight="bold" /> : null}
          </Pressable>
        ))}
      </View>
    </GlassPopup>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.3)" },
  panel: { position: "absolute", left: 8, right: 8, bottom: 0, gap: 8 },
  group: { borderRadius: radius.button + 2, overflow: "hidden" },
  title: { textAlign: "center", paddingVertical: 12, paddingHorizontal: 16 },
  option: { minHeight: size.touch + 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  menu: { padding: 8 },
  heading: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6 },
  item: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderCurve: "continuous" },
  itemText: { flex: 1 },
});
