import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleProp,
  StyleSheet,
  TextInput,
  ViewInstance,
  ViewStyle,
} from 'react-native';

/** Space kept between the focused field and the keyboard (room for a field's error line). */
const DEFAULT_FOCUS_MARGIN = 32;

interface KeyboardFormContextValue {
  /** Scrolls the focused input into view; inputs call it on focus. */
  revealFocusedInput: () => void;
}

const KeyboardFormContext = createContext<KeyboardFormContextValue | null>(null);

/** For inputs inside a FormScrollView: call on focus so the field scrolls above the keyboard. */
export function useRevealFocusedInput(): () => void {
  return useContext(KeyboardFormContext)?.revealFocusedInput ?? noop;
}

function noop() {}

interface FormScrollViewProps {
  children: React.ReactNode;
  /** Applied to the scroll content, as ScrollView's contentContainerStyle. */
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Fixed below the scroll area (e.g. a submit bar); stays above the keyboard. */
  footer?: React.ReactNode;
  /** Extra space kept below the focused field, e.g. to keep the button under it visible. */
  focusMargin?: number;
}

/**
 * A screen form that stays usable with the keyboard open, on both platforms and any screen size:
 * - KeyboardAvoidingView ("padding" on iOS, "height" on Android) shrinks the area above the
 *   keyboard. Its offset is measured from where this view sits on screen, so it's right under a
 *   navigation header or with a tab bar below, with no per-screen tuning.
 * - The ScrollView scrolls the focused field into view whenever the keyboard opens or another
 *   field takes focus (e.g. "next").
 * - Tapping anywhere that isn't a control closes the keyboard (keyboardShouldPersistTaps
 *   "handled" lets buttons still work on the first tap).
 */
export function FormScrollView({
  children,
  contentContainerStyle,
  footer,
  focusMargin = DEFAULT_FOCUS_MARGIN,
}: FormScrollViewProps) {
  const rootRef = useRef<ViewInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scrollY = useRef(0);
  const viewportHeight = useRef(0);
  const [offsetTop, setOffsetTop] = useState(0);

  const revealFocusedInput = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    const content = scrollRef.current?.getInnerViewRef();
    if (!input || !content || viewportHeight.current === 0) {
      return;
    }
    // Fails (harmlessly) when the focused input isn't inside this scroll view, e.g. in a dialog.
    input.measureLayout(
      content,
      (_x, y, _width, height) => {
        const top = y - DEFAULT_FOCUS_MARGIN;
        const bottom = y + height + focusMargin;
        const visibleBottom = scrollY.current + viewportHeight.current;
        if (bottom > visibleBottom) {
          scrollRef.current?.scrollTo({ y: bottom - viewportHeight.current, animated: true });
        } else if (top < scrollY.current) {
          scrollRef.current?.scrollTo({ y: Math.max(top, 0), animated: true });
        }
      },
      noop
    );
  }, [focusMargin]);

  useEffect(() => {
    // The scroll view's onLayout covers the resize; this covers a keyboard that opens without one.
    const sub = Keyboard.addListener('keyboardDidShow', () => requestAnimationFrame(revealFocusedInput));
    return () => sub.remove();
  }, [revealFocusedInput]);

  const handleRootLayout = () => {
    rootRef.current?.measureInWindow((_x, y) => {
      if (Number.isFinite(y)) {
        setOffsetTop(y);
      }
    });
  };

  const handleScrollLayout = (event: LayoutChangeEvent) => {
    viewportHeight.current = event.nativeEvent.layout.height;
    // The keyboard just shrank (or grew) the visible area: keep the focused field in view.
    revealFocusedInput();
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = event.nativeEvent.contentOffset.y;
  };

  const context = useMemo(() => ({ revealFocusedInput }), [revealFocusedInput]);

  return (
    <KeyboardFormContext.Provider value={context}>
      {/* Catches taps that no control handled (including on the footer) and closes the keyboard. */}
      <Pressable ref={rootRef} style={styles.flex} onPress={Keyboard.dismiss} onLayout={handleRootLayout} accessible={false}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={offsetTop}
        >
          <ScrollView
            ref={scrollRef}
            style={styles.flex}
            contentContainerStyle={contentContainerStyle}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            onLayout={handleScrollLayout}
            onScroll={handleScroll}
            scrollEventThrottle={16}
          >
            {children}
          </ScrollView>
          {footer}
        </KeyboardAvoidingView>
      </Pressable>
    </KeyboardFormContext.Provider>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
});
