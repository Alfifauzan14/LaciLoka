import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../../constants/theme';

export interface HorizontalChipScrollProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollStep?: number;
  testID?: string;
}

interface WebScrollableElement {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
  addEventListener: (
    type: string,
    listener: EventListener,
    options?: AddEventListenerOptions | boolean
  ) => void;
  removeEventListener: (
    type: string,
    listener: EventListener,
    options?: EventListenerOptions | boolean
  ) => void;
  style?: {
    cursor?: string;
    userSelect?: string;
  };
}

function isWebScrollableElement(candidate: unknown): candidate is WebScrollableElement {
  if (!candidate || typeof candidate !== 'object') return false;
  return (
    'scrollLeft' in candidate &&
    'scrollWidth' in candidate &&
    'clientWidth' in candidate &&
    'addEventListener' in candidate
  );
}

function getWebScrollableNode(instance: unknown): WebScrollableElement | null {
  if (!instance || typeof instance !== 'object') return null;
  if (
    'getScrollableNode' in instance &&
    typeof (instance as { getScrollableNode?: unknown }).getScrollableNode === 'function'
  ) {
    const inner = (instance as { getScrollableNode: () => unknown }).getScrollableNode();
    if (isWebScrollableElement(inner)) return inner;
  }
  return isWebScrollableElement(instance) ? instance : null;
}

const EDGE_TOLERANCE = 2;
const DRAG_THRESHOLD_PX = 6;

export function HorizontalChipScroll({
  children,
  style,
  contentContainerStyle,
  scrollStep = 160,
  testID,
}: HorizontalChipScrollProps): React.JSX.Element {
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const scrollXRef = useRef(0);
  const contentWidthRef = useRef(0);
  const containerWidthRef = useRef(0);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateOverflowFlags = useCallback(() => {
    const contentW = contentWidthRef.current;
    const containerW = containerWidthRef.current;
    const currentX = scrollXRef.current;
    const hasOverflow = contentW > containerW + EDGE_TOLERANCE;

    setCanScrollLeft(hasOverflow && currentX > EDGE_TOLERANCE);
    setCanScrollRight(
      hasOverflow && currentX + containerW < contentW - EDGE_TOLERANCE
    );
  }, []);

  const handleLayout = useCallback(
    (event: LayoutChangeEvent) => {
      containerWidthRef.current = event.nativeEvent.layout.width;
      updateOverflowFlags();
    },
    [updateOverflowFlags]
  );

  const handleContentSizeChange = useCallback(
    (width: number) => {
      contentWidthRef.current = width;
      updateOverflowFlags();
    },
    [updateOverflowFlags]
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      scrollXRef.current = contentOffset.x;
      if (contentSize.width > 0) {
        contentWidthRef.current = contentSize.width;
      }
      if (layoutMeasurement.width > 0) {
        containerWidthRef.current = layoutMeasurement.width;
      }
      updateOverflowFlags();
    },
    [updateOverflowFlags]
  );

  const scrollBy = useCallback(
    (delta: number) => {
      const maxScrollX = Math.max(0, contentWidthRef.current - containerWidthRef.current);
      const nextX = Math.max(0, Math.min(maxScrollX, scrollXRef.current + delta));
      scrollXRef.current = nextX;
      scrollViewRef.current?.scrollTo({ x: nextX, animated: true });
      updateOverflowFlags();
    },
    [updateOverflowFlags]
  );

  // Translate desktop mouse wheel and click-drag into horizontal scrolling on web.
  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const node = getWebScrollableNode(scrollViewRef.current);
    if (!node) return;

    const syncWebMetrics = () => {
      scrollXRef.current = node.scrollLeft;
      contentWidthRef.current = node.scrollWidth;
      containerWidthRef.current = node.clientWidth;
      updateOverflowFlags();
    };

    syncWebMetrics();

    let isPointerDown = false;
    let hasDragged = false;
    let suppressNextClick = false;
    let startX = 0;
    let startScrollLeft = 0;

    const handleWheel: EventListener = (rawEvent) => {
      const event = rawEvent as WheelEvent;
      if (node.scrollWidth <= node.clientWidth + EDGE_TOLERANCE) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (delta === 0) return;

      const maxScroll = Math.max(0, node.scrollWidth - node.clientWidth);
      const nextLeft = Math.max(0, Math.min(maxScroll, node.scrollLeft + delta));
      if (nextLeft !== node.scrollLeft) {
        event.preventDefault();
        node.scrollLeft = nextLeft;
        syncWebMetrics();
      }
    };

    const handleMouseDown: EventListener = (rawEvent) => {
      const event = rawEvent as MouseEvent;
      if (event.button !== 0) return;
      if (node.scrollWidth <= node.clientWidth + EDGE_TOLERANCE) return;
      isPointerDown = true;
      hasDragged = false;
      startX = event.clientX;
      startScrollLeft = node.scrollLeft;
    };

    const handleMouseMove: EventListener = (rawEvent) => {
      if (!isPointerDown) return;
      const event = rawEvent as MouseEvent;
      const dx = event.clientX - startX;
      if (!hasDragged && Math.abs(dx) > DRAG_THRESHOLD_PX) {
        hasDragged = true;
        if (node.style) {
          node.style.userSelect = 'none';
          node.style.cursor = 'grabbing';
        }
      }
      if (hasDragged) {
        event.preventDefault();
        node.scrollLeft = startScrollLeft - dx;
        syncWebMetrics();
      }
    };

    const handleMouseUp: EventListener = () => {
      if (!isPointerDown) return;
      if (hasDragged) {
        suppressNextClick = true;
        setTimeout(() => {
          suppressNextClick = false;
        }, 0);
      }
      isPointerDown = false;
      hasDragged = false;
      if (node.style) {
        node.style.userSelect = '';
        node.style.cursor = '';
      }
    };

    const handleClickCapture: EventListener = (rawEvent) => {
      if (suppressNextClick) {
        rawEvent.preventDefault();
        rawEvent.stopPropagation();
        suppressNextClick = false;
      }
    };

    const handleDomScroll: EventListener = () => {
      syncWebMetrics();
    };

    node.addEventListener('wheel', handleWheel, { passive: false });
    node.addEventListener('mousedown', handleMouseDown);
    node.addEventListener('click', handleClickCapture, true);
    node.addEventListener('scroll', handleDomScroll, { passive: true });
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('resize', syncWebMetrics);

    const frameId = window.requestAnimationFrame(syncWebMetrics);

    return () => {
      window.cancelAnimationFrame(frameId);
      node.removeEventListener('wheel', handleWheel);
      node.removeEventListener('mousedown', handleMouseDown);
      node.removeEventListener('click', handleClickCapture, true);
      node.removeEventListener('scroll', handleDomScroll);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('resize', syncWebMetrics);
      if (node.style) {
        node.style.userSelect = '';
        node.style.cursor = '';
      }
    };
  }, [children, updateOverflowFlags]);

  return (
    <View style={[styles.wrapper, style]} testID={testID}>
      <ScrollView
        ref={scrollViewRef}
        horizontal
        nestedScrollEnabled
        directionalLockEnabled
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onLayout={handleLayout}
        onContentSizeChange={handleContentSizeChange}
        onScroll={handleScroll}
        style={styles.scrollView}
        contentContainerStyle={[styles.defaultContent, contentContainerStyle]}
      >
        {children}
      </ScrollView>

      {canScrollLeft ? (
        <Pressable
          onPress={() => scrollBy(-scrollStep)}
          accessibilityRole="button"
          accessibilityLabel="Geser ke kiri"
          hitSlop={6}
          style={({ pressed }) => [
            styles.arrowBtn,
            styles.arrowLeft,
            pressed && styles.arrowBtnPressed,
          ]}
        >
          <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
        </Pressable>
      ) : null}

      {canScrollRight ? (
        <Pressable
          onPress={() => scrollBy(scrollStep)}
          accessibilityRole="button"
          accessibilityLabel="Geser ke kanan"
          hitSlop={6}
          style={({ pressed }) => [
            styles.arrowBtn,
            styles.arrowRight,
            pressed && styles.arrowBtnPressed,
          ]}
        >
          <Ionicons name="chevron-forward" size={18} color={colors.textPrimary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    minWidth: 0,
    position: 'relative',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  scrollView: {
    width: '100%',
    minWidth: 0,
    flexGrow: 0,
  },
  defaultContent: {
    alignItems: 'center',
  },
  arrowBtn: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    elevation: 2,
  },
  arrowLeft: {
    left: spacing.xs,
  },
  arrowRight: {
    right: spacing.xs,
  },
  arrowBtnPressed: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
});
