import type { MobileInventoryItem } from "@estateos/shared/mobile";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, FlatList, Linking, StyleSheet, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import type { WebView as WebViewType } from "react-native-webview";

import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { useInventoryMap, type InventoryFilters } from "@/api/inventory";
import { TintedButton } from "@/components/ui/buttons";
import { useShowTabBar, useTabBarSpace } from "@/components/ui/floating-tab-bar";
import { PressScale } from "@/components/ui/press-scale";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Text } from "@/components/ui/text";
import { webViewPackage } from "@/features/inbox/email-web-view";
import { appConfig } from "@/lib/app-config";
import { useScheme, useSolidColors } from "@/theme";
import { radius, space } from "@/theme/tokens";

import { INVENTORY_CLOSED, isForbidden } from "./inventory-model";
import { InventoryRow } from "./inventory-parts";
import { MAP_LANGUAGES, useMapLanguage } from "./map-language";
import { mapNavigation, mapSpots, mapStatus, pageMessage, pagePins, type MapBounds } from "./map-model";
import { mapDocument, pageCall } from "./map-page";

/** What the pills and the status line cover at the top, and a card at the bottom, until they are measured. */
const TOP = 118, CARD = 118, OVERLAY_TOP = 18, GAP = 10;

/**
 * Properties or Listings on a map: move and pinch it, tap a group to zoom in, tap a pin for its
 * cards, tap a card to open the property. The same filters and search as the list, which stays the
 * way through for screen readers. Locations are drawn as each property allows: a point, or an area.
 */
export function InventoryMap({ companyId, filters, onOpen, onPeek, onShowList, nothing, children }: {
  companyId: string; filters: InventoryFilters;
  onOpen: (propertyId: string) => void; onPeek: (item: MobileInventoryItem) => void; onShowList: () => void;
  /** What to say when there is nothing at all, as the list says it. */
  nothing: { title: string; message: string };
  /** The Properties / Listings pills, over the map. */
  children: ReactNode;
}) {
  // The map is busy, so what floats over it is solid with Liquid Glass on or off.
  const colors = useSolidColors();
  const scheme = useScheme();
  const still = useReducedMotion();
  const tabSpace = useTabBarSpace();
  useShowTabBar();
  const { width, fontScale } = useWindowDimensions();
  // Both grow with the text size, so the page is told their real height.
  const [top, setTop] = useState(TOP);
  const [card, setCard] = useState(CARD);
  const web = useRef<WebViewType<object>>(null);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [broken, setBroken] = useState(false);
  const [language, setLanguage] = useMapLanguage();
  const [chosen, setChosen] = useState<string | null>(null);

  // The area matters only when one answer cannot carry every pin; new filters start from everywhere.
  const query = JSON.stringify([companyId, filters]);
  const [area, setArea] = useState<{ query: string; bounds: MapBounds } | null>(null);
  const everywhere = useInventoryMap(companyId, filters, null);
  const crowded = everywhere.data?.hasMore === true;
  const bounds = crowded && area?.query === query ? area.bounds : null;
  const nearby = useInventoryMap(companyId, filters, bounds, bounds !== null);
  const map = (bounds ? nearby.data : null) ?? everywhere.data;

  const spots = useMemo(() => mapSpots(map?.pins ?? []), [map]);
  const spot = spots.find(({ key }) => key === chosen) ?? null;
  const shown = map ? map.pins.length : 0;

  const document = useMemo(() => {
    const { tint, onTint, surface, label, groupedBackground } = colors;
    return mapDocument({ dark: scheme === "dark", tint, onTint, surface, label, ground: groupedBackground, top: TOP, bottom: tabSpace, bottomWithCard: CARD + tabSpace, textScale: fontScale }, still);
  }, [colors, scheme, still, tabSpace, fontScale]);
  const page = appConfig().apiUrl;
  const source = useMemo(() => ({ html: document, baseUrl: page }), [document, page]);

  // Before the pins, so the first look at them leaves the right room.
  useEffect(() => { if (ready) web.current?.injectJavaScript(pageCall("setSpace", top, card + tabSpace)); }, [ready, top, card, tabSpace]);

  const fitted = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !map) return;
    // Show everything once for each set of filters; after that the member decides where to look.
    const fit = fitted.current !== query && !everywhere.isPlaceholderData;
    if (fit) fitted.current = query;
    web.current?.injectJavaScript(pageCall("showPins", pagePins(spots, map.view), fit));
  }, [ready, map, spots, query, everywhere.isPlaceholderData]);

  useEffect(() => { if (ready) web.current?.injectJavaScript(pageCall("setLanguage", language)); }, [ready, language]);

  const onMessage = useCallback((data: string) => {
    const message = pageMessage(data);
    if (message?.type === "ready") { fitted.current = null; setChosen(null); setReady(true); }
    else if (message?.type === "select") setChosen(message.key);
    else if (message?.type === "clear") setChosen(null);
    else if (message?.type === "broken") setBroken(true);
    else if (message?.type === "tiles") setOffline(message.failed);
    else if (message?.type === "move") setArea({ query, bounds: message.bounds });
  }, [query]);

  const WebView = webViewPackage()?.WebView ?? null;
  const showList = <TintedButton title="Show List" size="inline" onPress={onShowList} />;
  // Offline, a request waits instead of failing: say so rather than pass the last results off as these.
  const waiting = everywhere.fetchStatus === "paused" && (!map || everywhere.isPlaceholderData);
  let instead: ReactNode = null;
  if (!WebView) instead = <EmptyState icon="map" title="Update the App" message="This version of the app cannot draw maps yet." action={showList} />;
  else if (broken) instead = <EmptyState icon="map" title="No Map on This Phone" message="This phone could not draw the map. Everything is in the list." action={showList} />;
  else if (!map && isForbidden(everywhere.error)) instead = <EmptyState icon="building" title="Not Available" message={INVENTORY_CLOSED} />;
  else if (waiting) instead = <EmptyState icon="offline" title="No Internet" message={OFFLINE_MESSAGE} action={<TintedButton title="Try Again" size="inline" onPress={() => { void everywhere.refetch(); }} />} />;
  else if (!map && everywhere.isError) instead = <ErrorState message={everywhere.error instanceof ApiError ? everywhere.error.message : "The map did not load."} retrying={everywhere.isFetching} onRetry={() => { void everywhere.refetch(); }} />;
  else if (map && !everywhere.isPlaceholderData && map.mapped === 0) {
    instead = map.total === 0
      ? <EmptyState icon="search" title={nothing.title} message={nothing.message} action={showList} />
      : <EmptyState icon="map" title="No Locations to Show" message="These results have no location, or it is hidden. They are all in the list." action={showList} />;
  }

  const cardWidth = width - space.screen * 2 - (spot && spot.items.length > 1 ? 28 : 0);
  return (
    <View style={styles.fill}>
      {instead ? <View style={[styles.fill, styles.instead]}>{instead}</View> : WebView ? (
        <WebView
          ref={web}
          testID="inventory-map"
          accessibilityLabel="Map. Show List has the same results as cards."
          source={source}
          originWhitelist={["*"]}
          applicationNameForUserAgent="EstateOS-Mobile"
          javaScriptEnabled
          domStorageEnabled={false}
          allowFileAccess={false}
          geolocationEnabled={false}
          mixedContentMode="never"
          setSupportMultipleWindows={false}
          overScrollMode="never"
          bounces={false}
          scrollEnabled={false}
          textZoom={100}
          onLoadStart={() => setReady(false)}
          onMessage={event => onMessage(event.nativeEvent.data)}
          onContentProcessDidTerminate={() => web.current?.reload()}
          onShouldStartLoadWithRequest={request => {
            const action = mapNavigation(request.url, page);
            if (action === "open-outside") void Linking.openURL(request.url).catch(() => undefined);
            return action === "load";
          }}
          style={{ backgroundColor: colors.groupedBackground }}
        />
      ) : null}

      <View style={styles.top} pointerEvents="box-none" testID="map-top" onLayout={event => { if (!instead) setTop(Math.round(OVERLAY_TOP + event.nativeEvent.layout.height + GAP)); }}>
        {children}
        {map && !instead ? (
          <View style={styles.row} pointerEvents="box-none">
            <PressScale
              accessibilityRole="button"
              accessibilityHint="Shows them all on the map"
              accessibilityLiveRegion="polite"
              onPress={() => web.current?.injectJavaScript(pageCall("showAll", true))}
              containerStyle={styles.shrink}
              style={[styles.status, { backgroundColor: colors.surface }]}
            >
              <Text variant="caption" weight="600" color="secondaryLabel">{offline ? "Some of the map did not load. Pins still work." : mapStatus({ ...map, shown })}</Text>
            </PressScale>
            <View style={[styles.languages, { backgroundColor: colors.surface }]} accessibilityRole="radiogroup">
              {MAP_LANGUAGES.map(option => {
                const on = option.value === language;
                return (
                  <PressScale
                    key={option.value}
                    accessibilityRole="radio"
                    accessibilityLabel={option.name}
                    accessibilityState={{ checked: on }}
                    hitSlop={{ top: 6, bottom: 6 }}
                    onPress={() => setLanguage(option.value)}
                    style={[styles.language, { backgroundColor: on ? colors.tint : "transparent" }]}
                  >
                    <Text variant="caption" weight="700" style={{ color: on ? colors.onTint : colors.label }}>{option.label}</Text>
                  </PressScale>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>

      {!instead && (!map || everywhere.isPlaceholderData || (bounds && nearby.isFetching)) ? (
        <View style={styles.loading} pointerEvents="none"><ActivityIndicator color={colors.tint} accessibilityLabel="Loading the map" /></View>
      ) : null}

      {spot && !instead ? (
        <View style={[styles.cards, { bottom: tabSpace + 4 }]} pointerEvents="box-none" testID="map-cards" onLayout={event => setCard(Math.round(event.nativeEvent.layout.height + 4 + GAP))}>
          <FlatList
            key={spot.key}
            horizontal
            data={spot.items}
            keyExtractor={item => item.id}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardWidth + 10}
            decelerationRate="fast"
            contentContainerStyle={styles.cardRow}
            renderItem={({ item }) => <View style={{ width: cardWidth }}><View style={[styles.cardGround, { backgroundColor: colors.surface }]}><InventoryRow item={item} onPress={onOpen} onLongPress={onPeek} /></View></View>}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  instead: { justifyContent: "center", paddingTop: TOP },
  top: { position: "absolute", top: OVERLAY_TOP, left: 0, right: 0, gap: 8, alignItems: "flex-start" },
  row: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: space.screen },
  shrink: { flexShrink: 1 },
  status: { borderRadius: 18, minHeight: 36, justifyContent: "center", paddingHorizontal: 12, paddingVertical: 6 },
  languages: { flexDirection: "row", borderRadius: radius.pill, padding: 3 },
  language: { minHeight: 30, minWidth: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: 11 },
  loading: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  cards: { position: "absolute", left: 0, right: 0 },
  cardRow: { paddingHorizontal: space.screen, gap: 10 },
  // Glass cards are see-through; over a busy map they need solid ground.
  cardGround: { borderRadius: radius.photoCard, borderCurve: "continuous" },
});
