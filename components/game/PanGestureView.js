import { forwardRef, useCallback, useMemo, useRef } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";

function eventPayload(event) {
  "worklet";
  const x = event.x ?? 0;
  const y = event.y ?? 0;
  const pageX = event.absoluteX ?? x;
  const pageY = event.absoluteY ?? y;
  const dx = event.translationX ?? 0;
  const dy = event.translationY ?? 0;

  return {
    x,
    y,
    pageX,
    pageY,
    dx,
    dy,
    moveX: pageX,
    moveY: pageY,
    x0: pageX - dx,
    y0: pageY - dy,
    vx: event.velocityX ?? 0,
    vy: event.velocityY ?? 0,
  };
}

function toResponderEvent(payload) {
  const touch = {
    locationX: payload.x,
    locationY: payload.y,
    pageX: payload.pageX,
    pageY: payload.pageY,
  };

  return {
    nativeEvent: {
      locationX: payload.x,
      locationY: payload.y,
      pageX: payload.pageX,
      pageY: payload.pageY,
      changedTouches: [touch],
      touches: [touch],
    },
  };
}

function toGestureState(payload) {
  return {
    dx: payload.dx,
    dy: payload.dy,
    moveX: payload.moveX,
    moveY: payload.moveY,
    x0: payload.x0,
    y0: payload.y0,
    vx: payload.vx,
    vy: payload.vy,
  };
}

const PanGestureView = forwardRef(function PanGestureView(
  {
    children,
    enabled = true,
    handlers,
    minDistance = 0,
    shouldCancelWhenOutside = false,
    style,
    ...viewProps
  },
  ref,
) {
  const activeRef = useRef(false);
  const grantedRef = useRef(false);

  const invoke = useCallback(
    (phase, payload) => {
      const event = toResponderEvent(payload);
      const gestureState = toGestureState(payload);

      if (phase === "begin") {
        const shouldStart =
          handlers?.onStartShouldSetPanResponder?.(event, gestureState) ?? true;

        activeRef.current = shouldStart;
        grantedRef.current = shouldStart;

        if (shouldStart) {
          handlers?.onPanResponderGrant?.(event, gestureState);
        }
        return;
      }

      if (phase === "move") {
        if (!activeRef.current) {
          const shouldMove =
            handlers?.onMoveShouldSetPanResponder?.(event, gestureState) ??
            false;

          if (!shouldMove) return;
          activeRef.current = true;

          if (!grantedRef.current) {
            grantedRef.current = true;
            handlers?.onPanResponderGrant?.(event, gestureState);
          }
        }

        handlers?.onPanResponderMove?.(event, gestureState);
        return;
      }

      if (phase === "end") {
        if (activeRef.current) {
          handlers?.onPanResponderRelease?.(event, gestureState);
        }
        activeRef.current = false;
        grantedRef.current = false;
        return;
      }

      if (phase === "cancel") {
        if (activeRef.current) {
          handlers?.onPanResponderTerminate?.(event, gestureState);
        }
        activeRef.current = false;
        grantedRef.current = false;
      }
    },
    [handlers],
  );

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        .minDistance(minDistance)
        .shouldCancelWhenOutside(shouldCancelWhenOutside)
        .onBegin((event) => {
          runOnJS(invoke)("begin", eventPayload(event));
        })
        .onUpdate((event) => {
          runOnJS(invoke)("move", eventPayload(event));
        })
        .onEnd((event) => {
          runOnJS(invoke)("end", eventPayload(event));
        })
        .onFinalize((event, success) => {
          if (!success) {
            runOnJS(invoke)("cancel", eventPayload(event));
          }
        }),
    [enabled, invoke, minDistance, shouldCancelWhenOutside],
  );

  return (
    <GestureDetector gesture={gesture}>
      <View ref={ref} style={style} {...viewProps}>
        {children}
      </View>
    </GestureDetector>
  );
});

export default PanGestureView;
