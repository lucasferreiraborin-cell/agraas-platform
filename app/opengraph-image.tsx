import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Agraas — O agro do Brasil, auditável em tempo real";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "80px 90px",
          background:
            "linear-gradient(135deg, #0f3517 0%, #1E5E26 55%, #2E8B3E 100%)",
          fontFamily: "system-ui, -apple-system, sans-serif",
          position: "relative",
        }}
      >
        {/* Grid overlay */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />

        {/* Green glow */}
        <div
          style={{
            position: "absolute",
            right: -200,
            top: -200,
            width: 700,
            height: 700,
            borderRadius: 9999,
            background:
              "radial-gradient(circle, rgba(46,139,62,0.4) 0%, transparent 70%)",
            filter: "blur(40px)",
          }}
        />

        {/* Top: logo + label */}
        <div style={{ display: "flex", alignItems: "center", gap: 16, position: "relative" }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="26" height="32" viewBox="0 0 64 80" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path
                d="M52 14C48 8 40 4 32 6c-12 3-22 14-22 28 0 14 8 26 22 38 1-14 5-26 14-36 6-7 10-14 6-22z"
                fill="#2E8B3E"
              />
            </svg>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                color: "white",
                fontSize: 32,
                fontWeight: 600,
                letterSpacing: "-0.04em",
                lineHeight: 1,
              }}
            >
              Agraas
            </span>
            <span
              style={{
                color: "rgba(255,255,255,0.5)",
                fontSize: 14,
                fontWeight: 500,
                marginTop: 4,
              }}
            >
              Gestão rural e rastreio
            </span>
          </div>
        </div>

        {/* Center: main claim */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            position: "relative",
            maxWidth: 900,
          }}
        >
          <span
            style={{
              color: "#8dbc5f",
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              marginBottom: 20,
            }}
          >
            Agraas Gestão · Agraas Rastreio
          </span>
          <span
            style={{
              color: "white",
              fontSize: 82,
              fontWeight: 500,
              letterSpacing: "-0.035em",
              lineHeight: 0.98,
            }}
          >
            A gestão da fazenda
          </span>
          <span
            style={{
              color: "rgba(255,255,255,0.88)",
              fontSize: 82,
              fontWeight: 500,
              letterSpacing: "-0.035em",
              lineHeight: 0.98,
              fontStyle: "italic",
            }}
          >
            e o rastreio do rebanho.
          </span>
        </div>

        {/* Bottom: KPIs */}
        <div
          style={{
            display: "flex",
            gap: 48,
            position: "relative",
            borderTop: "1px solid rgba(255,255,255,0.15)",
            paddingTop: 28,
          }}
        >
          {[
            { v: "Gestão", l: "nota, estoque, diesel e contas" },
            { v: "Rastreio", l: "passaporte de cada animal" },
          ].map((k) => (
            <div key={k.l} style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  color: "white",
                  fontSize: 38,
                  fontWeight: 600,
                  letterSpacing: "-0.02em",
                  lineHeight: 1,
                }}
              >
                {k.v}
              </span>
              <span
                style={{
                  color: "rgba(255,255,255,0.45)",
                  fontSize: 13,
                  fontWeight: 500,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  marginTop: 8,
                }}
              >
                {k.l}
              </span>
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
