import type { CSSProperties } from "react";
import { LIGHT_COLORS, RADII, SPACING, TYPOGRAPHY } from "@opensecond/design-tokens";
import { DEMO_SEAT_ROWS } from "../model.js";

const PAGE_STYLE: CSSProperties = {
  flex: "1 1 0%",
  minHeight: 0,
  display: "flex",
  gap: 26,
  padding: "22px 26px",
  overflow: "hidden",
  backgroundColor: LIGHT_COLORS.surfaceL2,
  color: LIGHT_COLORS.textPrimary,
  fontSize: TYPOGRAPHY.body.fontSize,
};

const AISLE_STYLE: CSSProperties = {
  width: 18,
  flexShrink: 0,
};

/** Demo airline seat-selection page displayed inside the Live Browser card when `?demo=1` is enabled. */
export function BrowserDemoPage() {
  return (
    <div style={PAGE_STYLE} data-testid="browser-demo-page" aria-label="Choose your seat, airline.example.com">
      <div style={{ flex: "1 1 0%", minWidth: 0 }}>
        <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.02em" }}>Choose your seat</div>
        <div style={{ fontSize: TYPOGRAPHY.caption.fontSize + 1, color: LIGHT_COLORS.textSecondary, marginTop: 2 }}>
          Seattle (SEA) → Toronto (YYZ) · Fri, Jan 8 · 7:05 AM – 2:41 PM · Nonstop
        </div>
        <div
          aria-hidden="true"
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            margin: "16px 0 8px 28px",
            fontSize: TYPOGRAPHY.micro.fontSize,
            fontWeight: 600,
            color: LIGHT_COLORS.textSecondary,
          }}
        >
          {"ABC DEF".split("").map((col, i) =>
            col === " " ? (
              <span key={i} style={AISLE_STYLE} />
            ) : (
              <span key={i} style={{ width: 26, textAlign: "center" }}>
                {col}
              </span>
            ),
          )}
        </div>
        <div style={{ display: "grid", gap: 7 }}>
          {DEMO_SEAT_ROWS.map(([rowNumber, seats]) => (
            <div key={rowNumber} style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <span
                style={{
                  width: 22,
                  fontSize: TYPOGRAPHY.micro.fontSize,
                  fontWeight: 500,
                  color: LIGHT_COLORS.textSecondary,
                  textAlign: "center",
                }}
              >
                {rowNumber}
              </span>
              {seats.split("").map((seat, i) => {
                if (seat === " ") return <span key={i} style={AISLE_STYLE} />;
                const taken = seat === "x";
                const mine = seat === "S";
                return (
                  <span
                    key={i}
                    style={{
                      position: "relative",
                      width: 26,
                      height: 24,
                      borderRadius: RADII.sm,
                      border: taken
                        ? "1.5px solid transparent"
                        : mine
                          ? `1.5px solid ${LIGHT_COLORS.textPrimary}`
                          : `1.5px solid ${LIGHT_COLORS.borderDefault}`,
                      backgroundColor: mine ? LIGHT_COLORS.textPrimary : taken ? LIGHT_COLORS.selectedBg : LIGHT_COLORS.surfaceL2,
                    }}
                  >
                    {mine && (
                      <i
                        aria-hidden="true"
                        style={{
                          position: "absolute",
                          left: 14,
                          top: 12,
                          width: 26,
                          height: 26,
                          borderRadius: RADII.full,
                          border: `2px solid ${LIGHT_COLORS.textPrimary}`,
                          backgroundColor: "rgba(255, 184, 77, 0.35)",
                        }}
                      />
                    )}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div style={{ width: 206, flexShrink: 0, display: "grid", gap: 10, alignContent: "start" }}>
        <div
          style={{
            border: `1px solid ${LIGHT_COLORS.borderLight}`,
            borderRadius: 12,
            padding: `${SPACING.md}px 14px`,
          }}
        >
          <small style={{ display: "block", fontSize: TYPOGRAPHY.caption.fontSize, color: LIGHT_COLORS.textSecondary }}>Your seat</small>
          <div style={{ fontSize: 15, fontWeight: 600 }}>14C · Aisle</div>
          <small style={{ display: "block", fontSize: TYPOGRAPHY.caption.fontSize, color: LIGHT_COLORS.textSecondary }}>
            Main cabin · no extra fee
          </small>
        </div>
        <div
          style={{
            border: `1px solid ${LIGHT_COLORS.borderLight}`,
            borderRadius: 12,
            padding: `${SPACING.md}px 14px`,
            display: "grid",
            gap: 6,
            fontSize: TYPOGRAPHY.body.fontSize,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Fare</span>
            <b>$221.00</b>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Taxes &amp; fees</span>
            <b>$27.00</b>
          </div>
          <hr style={{ border: 0, height: 1, backgroundColor: LIGHT_COLORS.borderDefault, margin: "2px 0" }} />
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Total</span>
            <b>$248.00 USD</b>
          </div>
        </div>
        <div
          style={{
            height: 38,
            borderRadius: RADII.full,
            backgroundColor: LIGHT_COLORS.textPrimary,
            color: LIGHT_COLORS.surfaceL2,
            display: "grid",
            placeItems: "center",
            fontSize: TYPOGRAPHY.body.fontSize,
            fontWeight: 600,
          }}
        >
          Continue to payment
        </div>
      </div>
    </div>
  );
}

export default BrowserDemoPage;
