import { useEffect, useState, type RefObject } from "react";
import type { BrowserSession } from "@opensecond/api-types";
import { injected, liveViewFailure, noteStream, parseStreamReport, streamStalled, watchStream } from "../model.js";
import type { BrowserMobileUiKit, WebViewHandle } from "./BrowserBar.js";

const AUTO_RETRIES = 3;

/**
 * Embedded live browser stream wrapper delegating rendering to `uiKit.WebView`, with automatic stall recovery and
 * clear error states instead of a blank viewport.
 */
export function LiveView({
  uiKit,
  session,
  failed,
  onRetry,
  ref,
  nowFn = () => Date.now(),
}: {
  readonly uiKit: BrowserMobileUiKit;
  readonly session: BrowserSession | undefined;
  readonly failed: boolean;
  readonly onRetry: () => void;
  readonly ref: RefObject<WebViewHandle | null>;
  readonly nowFn?: () => number;
}) {
  const { colors } = uiKit.theme;
  const { View, ActivityIndicator, Text, Button, WebView } = uiKit;
  const os = uiKit.platformOs ?? "ios";
  const quiet = { backgroundColor: colors.surfaceL3 };
  const note = { color: colors.textSecondary };

  const [problem, setProblem] = useState<{ readonly url: string; readonly text: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [watch, setWatch] = useState(() => watchStream(nowFn()));
  const [retried, setRetried] = useState(0);
  const [now, setNow] = useState(() => nowFn());

  const url = session?.url ?? undefined;
  const page = `${url ?? ""}|${session?.mode ?? ""}`;
  const [watched, setWatched] = useState(page);
  if (watched !== page) {
    setWatched(page);
    setWatch(watchStream(now));
    setRetried(0);
  }

  useEffect(() => {
    const clock = setInterval(() => setNow(nowFn()), 2000);
    return () => clearInterval(clock);
  }, [nowFn]);

  const stalled = url !== undefined && problem?.url !== url && streamStalled(watch, now);
  if (stalled && retried < AUTO_RETRIES) {
    setRetried(retried + 1);
    setAttempt(attempt + 1);
    setWatch(watchStream(now));
  }

  const retry = () => {
    onRetry();
    setProblem(null);
    setRetried(0);
    setAttempt((n) => n + 1);
    setWatch(watchStream(now));
  };

  if (!url) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          padding: 24,
          ...quiet,
        }}
      >
        {!failed && <ActivityIndicator color={colors.textSecondary} />}
        <Text variant="callout" style={note}>
          {failed ? "OpenSecond's browser isn't running yet." : "Connecting to OpenSecond's browser…"}
        </Text>
      </View>
    );
  }

  const gaveUp = stalled && retried >= AUTO_RETRIES;
  if (problem?.url === url || gaveUp) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          padding: 24,
          ...quiet,
        }}
      >
        <Text variant="callout" align="center" style={note} accessibilityLiveRegion="polite">
          {problem?.url === url ? problem.text : "Can't reach the browser."}
        </Text>
        <Button label="Retry" variant="secondary" onPress={retry} />
      </View>
    );
  }

  if (!WebView) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          padding: 24,
          ...quiet,
        }}
      >
        <Text variant="callout" align="center" style={note}>
          Live stream view is unavailable on this host.
        </Text>
      </View>
    );
  }

  const overlayFill = uiKit.absoluteFillStyle ?? { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 };

  return (
    <View style={{ flex: 1, backgroundColor: "#000000" }}>
      <WebView
        ref={ref}
        key={`${session?.mode ?? "view"}-${attempt}`}
        source={{ uri: url }}
        basicAuthCredential={{ username: session?.user ?? "", password: session?.password ?? "" }}
        injectedJavaScriptBeforeContentLoaded={injected(session?.mode === "control" ? "control" : "view", session?.screen)}
        incognito
        cacheEnabled={false}
        scrollEnabled={false}
        setBuiltInZoomControls={false}
        overScrollMode="never"
        allowsBackForwardNavigationGestures={false}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        setSupportMultipleWindows={false}
        onMessage={(event) => {
          const report = parseStreamReport(event.nativeEvent.data);
          if (report) setWatch((prev) => noteStream(prev, report, nowFn()));
        }}
        onError={(event) => setProblem({ url, text: liveViewFailure(url, event.nativeEvent.description, os) })}
        onHttpError={(event) => setProblem({ url, text: liveViewFailure(url, event.nativeEvent.statusCode, os) })}
        style={{ flex: 1, backgroundColor: "#000000" }}
        accessibilityLabel={session?.mode === "control" ? "OpenSecond's browser, you're driving" : "OpenSecond's browser, live"}
      />
      {retried > 0 && !watch.pictures && (
        <View
          style={{
            ...overlayFill,
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: 24,
            backgroundColor: "#000000",
          }}
        >
          <ActivityIndicator color="#FFFFFF" />
          <Text variant="callout" align="center" style={{ color: "#A6B0C2" }} accessibilityLiveRegion="polite">
            {"Can't reach the browser, retrying…"}
          </Text>
        </View>
      )}
    </View>
  );
}
