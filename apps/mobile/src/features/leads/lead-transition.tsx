import { router, useNavigation } from "expo-router";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { Glyph } from "@/components/ui/glyph";
import { Text } from "@/components/ui/text";
import { DURATION, EASE_IN_OUT } from "@/lib/motion";
import { useColors } from "@/theme";

import { leadRowInitials } from "./leads-model";

/*
 * Opening a lead from its card: Lead detail fades in over the list while the lead's avatar travels
 * from the card to its place in the green header, so the eye follows the person. The card says
 * where its avatar is as the finger lands; the screen picks that up when it opens. Plain
 * Reanimated, no native shared elements, so it works in the builds already installed. With Reduce
 * Motion on, the screen only fades. Opened any other way (a link, a notification), nothing changes.
 */

type ViewRef = ComponentRef<typeof View>;

export interface AvatarFrame { x: number; y: number; size: number }

/** The header's avatar on Lead detail. */
export const HERO_AVATAR = 88;

let pressed: { leadId: string; frame: AvatarFrame } | null = null;

/** The card under the finger, and where its avatar is in the window. */
export function rememberCardAvatar(leadId: string, frame: AvatarFrame) {
  pressed = { leadId, frame };
}

/** Where the lead's avatar was on the card just pressed, or null when it was not opened from one. */
export const cardAvatar = (leadId: string): AvatarFrame | null => (pressed?.leadId === leadId ? pressed.frame : null);

export function forgetCardAvatar() {
  pressed = null;
}

/** Opens a lead from its card; `from` tells the navigator to fade instead of slide (leadAnimation). */
export function openLeadFromCard(leadId: string) {
  router.push({ pathname: "/lead/[leadId]", params: { leadId, from: "card" } });
}

/** The native transition for a lead: a fade when it opens from its card, else the platform's own. */
export function leadAnimation(params: object | undefined) {
  return params && "from" in params && params.from === "card" ? { animation: "fade" as const, animationDuration: DURATION.enter } : null;
}

/** How far the travelling avatar starts from its place, and how much smaller. `origin` is the screen's own corner. */
export function flightPath(from: AvatarFrame, to: AvatarFrame, origin: { x: number; y: number }) {
  return {
    left: to.x - origin.x,
    top: to.y - origin.y,
    dx: from.x + from.size / 2 - (to.x + to.size / 2),
    dy: from.y + from.size / 2 - (to.y + to.size / 2),
    scale: from.size / to.size,
  };
}

/**
 * For Lead detail: attach `avatarRef` to the header's avatar and hide it while `flying`; render
 * `overlay` last in the screen, above everything.
 */
export function useAvatarFlight(leadId: string, name: string): { avatarRef: RefObject<ViewRef | null>; flying: boolean; overlay: ReactNode } {
  const reduceMotion = useReducedMotion();
  const [from] = useState(() => (reduceMotion ? null : cardAvatar(leadId)));
  const [flying, setFlying] = useState(from !== null);
  const avatarRef = useRef<ViewRef>(null);
  // Used once: opening the same lead again from elsewhere must not repeat it.
  useEffect(() => forgetCardAvatar(), []);
  return {
    avatarRef,
    flying,
    overlay: from && flying ? <AvatarFlight name={name} from={from} target={avatarRef} onDone={() => setFlying(false)} /> : null,
  };
}

interface TransitionEvents {
  addListener: (type: "transitionStart", listener: (event: { data: { closing: boolean } }) => void) => () => void;
}

/**
 * False until this screen's own transition is on the display. The screen exists a moment before
 * the phone first draws it, and anything that starts moving in that moment is over before it is
 * seen. If the phone never reports the start, it counts as shown after the usual entering time.
 */
export function useScreenShown() {
  const navigation = useNavigation<TransitionEvents>();
  const [shown, setShown] = useState(false);
  useLayoutEffect(() => navigation.addListener("transitionStart", event => { if (!event.data.closing) setShown(true); }), [navigation]);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), DURATION.enter);
    return () => clearTimeout(timer);
  }, []);
  return shown;
}

function AvatarFlight({ name, from, target, onDone }: { name: string; from: AvatarFrame; target: RefObject<ViewRef | null>; onDone: () => void }) {
  const colors = useColors();
  const layer = useRef<ViewRef>(null);
  const done = useRef(onDone);
  const [path, setPath] = useState<ReturnType<typeof flightPath> | null>(null);
  const shown = useScreenShown();
  const progress = useSharedValue(0);
  const initials = leadRowInitials(name);

  useLayoutEffect(() => {
    layer.current?.measureInWindow((originX, originY) => {
      target.current?.measureInWindow((x, y, width) => {
        // Not laid out (the screen closed already): show the header's own avatar.
        if (width) setPath(flightPath(from, { x, y, size: width }, { x: originX, y: originY }));
        else done.current();
      });
    });
  }, [from, target]);

  // Whatever happens to the measuring or the animation, the header's avatar must not stay hidden.
  useEffect(() => {
    const timer = setTimeout(() => done.current(), DURATION.enter * 3);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!path || !shown) return;
    const land = () => done.current();
    progress.set(withTiming(1, { duration: DURATION.enter, easing: EASE_IN_OUT }, finished => {
      "worklet";
      if (finished) scheduleOnRN(land);
    }));
  }, [path, shown, progress]);

  const moving = useAnimatedStyle(() => {
    const left = 1 - progress.get();
    return {
      backgroundColor: interpolateColor(progress.get(), [0, 1], [colors.circleFill, "#FFFFFF"]),
      transform: [
        { translateX: (path?.dx ?? 0) * left },
        { translateY: (path?.dy ?? 0) * left },
        { scale: 1 + ((path?.scale ?? 1) - 1) * left },
      ],
    };
  });

  return (
    <View ref={layer} collapsable={false} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      {path ? (
        <Animated.View style={[styles.avatar, { left: path.left, top: path.top }, moving]}>
          {initials ? <Text allowFontScaling={false} style={[heroInitials, { color: colors.heroEnd }]}>{initials}</Text> : <Glyph name="person" size={40} color={colors.heroEnd} />}
        </Animated.View>
      ) : null}
    </View>
  );
}

/** The header avatar's letters, the same on the travelling copy. */
export const heroInitials = { fontSize: 32, lineHeight: 38, fontWeight: "700" } as const;

const styles = StyleSheet.create({
  avatar: { position: "absolute", width: HERO_AVATAR, height: HERO_AVATAR, borderRadius: HERO_AVATAR / 2, alignItems: "center", justifyContent: "center" },
});
