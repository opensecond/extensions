import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const PILL_HIT_SLOP = { top: 11, bottom: 11, left: 6, right: 6 };
/** Platform-neutral Mobile receipt pill showing device-local outbox state or server `#ops` status. */
export function OpsReportReceiptPill({ receipt, localEntry, serverUnreachable = false, align = "left", ui, onPress, onOpenReview, onRetryLocal, }) {
    const { ActivityIndicator, Icon, Pressable, Text, View, theme } = ui;
    const { colors, radius } = theme;
    const hairline = ui.hairlineWidth ?? 1;
    const pillBase = {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        borderWidth: hairline,
        paddingHorizontal: 8,
        paddingVertical: 3,
        maxWidth: "100%",
    };
    if (localEntry) {
        const targetName = localEntry.payload.targetRoomName || "ops";
        let label;
        let handlePress;
        let testID = `ops-local-pill-${localEntry.payload.messageId}`;
        let accessibilityLabel;
        let showChevron = false;
        let leadingIcon;
        if (localEntry.status === "sending") {
            label = `Sending to #${targetName}`;
            accessibilityLabel = label;
            leadingIcon = (_jsx(ActivityIndicator, { size: "small", color: colors.textSecondary, style: { transform: [{ scale: 0.65 }], marginHorizontal: -3 } }));
        }
        else if (localEntry.status === "pending") {
            label = serverUnreachable ? "Can't reach your server. It sends when it's back." : "Will send when you're back online";
            accessibilityLabel = label;
            leadingIcon = _jsx(Icon, { name: "time-outline", size: 13, color: colors.textTertiary });
        }
        else if (localEntry.status === "review") {
            label = "Review before sending";
            handlePress = onOpenReview;
            testID = `ops-review-pill-${localEntry.payload.messageId}`;
            accessibilityLabel = localEntry.payload.reviewMessage ? `${label}. ${localEntry.payload.reviewMessage}` : label;
            showChevron = true;
            leadingIcon = _jsx(Icon, { name: "eye-outline", size: 13, color: colors.text });
        }
        else {
            label = "Didn't send. Try again";
            handlePress = onRetryLocal;
            testID = `ops-failed-pill-${localEntry.payload.messageId}`;
            accessibilityLabel = label;
            leadingIcon = _jsx(Icon, { name: "refresh-outline", size: 13, color: colors.danger });
        }
        return (_jsxs(Pressable, { testID: testID, hitSlop: PILL_HIT_SLOP, disabled: !handlePress, accessibilityRole: handlePress ? "button" : "text", accessibilityLabel: accessibilityLabel, onPress: handlePress, style: [
                pillBase,
                {
                    alignSelf: align === "right" ? "flex-end" : "flex-start",
                    borderColor: localEntry.status === "review" ? colors.needsYou : localEntry.status === "failed" ? colors.danger : colors.border,
                    backgroundColor: colors.surfaceRaised,
                    borderRadius: radius.pill ?? 999,
                },
            ], children: [leadingIcon, localEntry.status === "failed" ? (_jsxs(Text, { variant: "caption", tone: "danger", numberOfLines: 1, children: ["Didn't send. ", _jsx(Text, { variant: "caption", weight: "600", tone: "danger", style: { textDecorationLine: "underline" }, children: "Try again" })] })) : (_jsx(Text, { variant: "caption", tone: localEntry.status === "review" ? "primary" : "secondary", weight: localEntry.status === "review" ? "600" : "400", numberOfLines: 1, children: label })), showChevron ? _jsx(Icon, { name: "chevron-forward", size: 12, color: colors.textTertiary }) : null] }));
    }
    if (!receipt)
        return null;
    const label = receipt.status === "resolved"
        ? `Resolved in #${receipt.targetRoomName}`
        : receipt.status === "investigating"
            ? `Investigating in #${receipt.targetRoomName}`
            : `Reported to #${receipt.targetRoomName}`;
    const leadingIcon = receipt.status === "resolved" ? (_jsx(Icon, { name: "checkmark", size: 13, color: colors.done })) : receipt.status === "investigating" ? (_jsx(View, { style: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.accent } })) : (_jsx(Icon, { name: "bug", size: 13, color: colors.textSecondary }));
    return (_jsxs(Pressable, { testID: `ops-receipt-pill-${receipt.reportId}`, hitSlop: PILL_HIT_SLOP, accessibilityRole: "button", accessibilityLabel: receipt.resolution ? `${label}: ${receipt.resolution}` : label, onPress: onPress ? () => onPress(receipt.targetRoomId, receipt.reportMessageId) : undefined, style: [
            pillBase,
            {
                alignSelf: align === "right" ? "flex-end" : "flex-start",
                borderColor: colors.border,
                backgroundColor: colors.surfaceRaised,
                borderRadius: radius.pill ?? 999,
            },
        ], children: [leadingIcon, _jsx(Text, { variant: "caption", tone: "secondary", numberOfLines: 1, children: label }), _jsx(Icon, { name: "chevron-forward", size: 12, color: colors.textTertiary })] }));
}
