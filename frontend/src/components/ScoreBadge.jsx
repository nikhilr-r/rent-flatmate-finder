import { Sparkles } from "lucide-react";

export default function ScoreBadge({ score, explanation, source }) {
  if (score == null) return null;
  
  let tone = "badge-muted";
  let ringColorClass = "";
  
  if (score >= 80) {
    tone = "badge-sage";
    ringColorClass = "score-ring-high";
  } else if (score >= 50) {
    tone = "badge-brass";
    ringColorClass = "score-ring-medium";
  } else {
    tone = "badge-rust";
    ringColorClass = "score-ring-low";
  }

  const ringStyle =
    score >= 80
      ? { borderColor: "rgba(13, 148, 136, 0.15)", borderTopColor: "var(--sage)", color: "var(--sage)" }
      : score >= 50
      ? { borderColor: "rgba(194, 65, 12, 0.15)", borderTopColor: "var(--brass)", color: "#c2410c" }
      : { borderColor: "rgba(225, 29, 72, 0.15)", borderTopColor: "var(--rust)", color: "var(--rust)" };

  return (
    <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
      <div className="score-ring" style={ringStyle} title={`Source: ${source || "unknown"}`}>
        {score}%
      </div>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span className={`badge ${tone}`}>{score}/100 Match</span>
          {source === "anthropic" && (
            <span className="badge badge-sage" style={{ display: "inline-flex", gap: 4, background: "rgba(13, 148, 136, 0.05)", border: "none" }}>
              <Sparkles size={12} />
              AI Match
            </span>
          )}
        </div>
        {explanation && (
          <p className="muted" style={{ marginTop: 6, maxWidth: 380, fontSize: "13px", lineHeight: "1.4" }}>
            {explanation}
          </p>
        )}
      </div>
    </div>
  );
}
