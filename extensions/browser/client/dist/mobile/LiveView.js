import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { injected, liveViewFailure, noteStream, parseStreamReport, streamStalled, watchStream } from "../model.js";
const AUTO_RETRIES = 3;
/**
 * Embedded live browser stream wrapper delegating rendering to `uiKit.WebView`, with automatic stall recovery and
 * clear error states instead of a blank viewport.
 */
export function LiveView({ uiKit, session, failed, onRetry, ref, nowFn = () => Date.now(), }) {
    const { colors } = uiKit.theme;
    const { View, ActivityIndicator, Text, Button, WebView } = uiKit;
    const os = uiKit.platformOs ?? "ios";
    const quiet = { backgroundColor: colors.surfaceL3 };
    const note = { color: colors.textSecondary };
    const [problem, setProblem] = useState(null);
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
        return (_jsxs(View, { style: {
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: 24,
                ...quiet,
            }, children: [!failed && _jsx(ActivityIndicator, { color: colors.textSecondary }), _jsx(Text, { variant: "callout", style: note, children: failed ? "OpenSecond's browser isn't running yet." : "Connecting to OpenSecond's browser…" })] }));
    }
    const gaveUp = stalled && retried >= AUTO_RETRIES;
    if (problem?.url === url || gaveUp) {
        return (_jsxs(View, { style: {
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: 24,
                ...quiet,
            }, children: [_jsx(Text, { variant: "callout", align: "center", style: note, accessibilityLiveRegion: "polite", children: problem?.url === url ? problem.text : "Can't reach the browser." }), _jsx(Button, { label: "Retry", variant: "secondary", onPress: retry })] }));
    }
    if (!WebView) {
        return (_jsx(View, { style: {
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                padding: 24,
                ...quiet,
            }, children: _jsx(Text, { variant: "callout", align: "center", style: note, children: "Live stream view is unavailable on this host." }) }));
    }
    const overlayFill = uiKit.absoluteFillStyle ?? { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 };
    return (_jsxs(View, { style: { flex: 1, backgroundColor: "#000000" }, children: [_jsx(WebView, { ref: ref, source: { uri: url }, basicAuthCredential: { username: session?.user ?? "", password: session?.password ?? "" }, injectedJavaScriptBeforeContentLoaded: injected(session?.mode === "control" ? "control" : "view", session?.screen), incognito: true, cacheEnabled: false, scrollEnabled: false, setBuiltInZoomControls: false, overScrollMode: "never", allowsBackForwardNavigationGestures: false, mediaPlaybackRequiresUserAction: false, allowsInlineMediaPlayback: true, setSupportMultipleWindows: false, onMessage: (event) => {
                    const report = parseStreamReport(event.nativeEvent.data);
                    if (report)
                        setWatch((prev) => noteStream(prev, report, nowFn()));
                }, onError: (event) => setProblem({ url, text: liveViewFailure(url, event.nativeEvent.description, os) }), onHttpError: (event) => setProblem({ url, text: liveViewFailure(url, event.nativeEvent.statusCode, os) }), style: { flex: 1, backgroundColor: "#000000" }, accessibilityLabel: session?.mode === "control" ? "OpenSecond's browser, you're driving" : "OpenSecond's browser, live" }, `${session?.mode ?? "view"}-${attempt}`), retried > 0 && !watch.pictures && (_jsxs(View, { style: {
                    ...overlayFill,
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    padding: 24,
                    backgroundColor: "#000000",
                }, children: [_jsx(ActivityIndicator, { color: "#FFFFFF" }), _jsx(Text, { variant: "callout", align: "center", style: { color: "#A6B0C2" }, accessibilityLiveRegion: "polite", children: "Can't reach the browser, retrying…" })] }))] }));
}
