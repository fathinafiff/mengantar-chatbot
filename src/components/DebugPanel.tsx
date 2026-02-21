"use client";

import {
  BarChart3,
  CheckCircle,
  XCircle,
  Shield,
  Lightbulb,
} from "lucide-react";
import type { StreamMetadata } from "@/types/chat";
import { STAGE_LABELS, STAGES } from "@/types/chat";

interface DebugPanelProps {
  metadata: StreamMetadata | null;
}

export default function DebugPanel({ metadata }: DebugPanelProps) {
  const stage = metadata?.stage ?? "sapa";
  const stageIndex = metadata?.stageIndex ?? 0;
  const intentScore = metadata?.intentScore ?? 0;
  const skinProfile = metadata?.skinProfile ?? "unknown";
  const painPoints = metadata?.painPoints ?? [];
  const turnUsage = metadata?.lastTurnUsage ?? {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  };
  const sessionUsage = metadata?.sessionUsageTotal ?? {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
  };
  const modelName = metadata?.modelName ?? "gpt-4o-mini";
  const flowActive = metadata?.flowControllerActive ?? true;
  const guardrailsActive = metadata?.guardrailsActive ?? true;
  const progressPercent = Math.round(((stageIndex + 1) / STAGES.length) * 100);

  // Intent score color
  const getIntentColor = (score: number) => {
    if (score >= 60) return "intent-high";
    if (score >= 40) return "intent-medium";
    return "intent-low";
  };

  return (
    <aside className="debug-panel">
      {/* Header */}
      <div className="debug-header">
        <div className="debug-header-title">
          <BarChart3 size={18} className="text-primary" />
          <h4>Session Diagnostics</h4>
        </div>
        <p className="debug-header-sub">
          Real-time LLM observability &amp; metrics
        </p>
      </div>

      <div className="debug-body">
        {/* Model Info */}
        <div className="debug-section">
          <h5 className="debug-section-title">Model Information</h5>
          <div className="debug-card">
            <div className="debug-row">
              <span className="debug-label">Model</span>
              <span className="debug-value">{modelName}</span>
            </div>
            <div className="debug-row">
              <span className="debug-label">Current Stage</span>
              <span className="debug-value primary">
                {STAGE_LABELS[stage]} ({stageIndex + 1}/7)
              </span>
            </div>
            <div className="progress-bar-track">
              <div
                className="progress-bar-fill"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Performance Metrics */}
        <div className="debug-section">
          <h5 className="debug-section-title">Performance Metrics</h5>
          <div className="debug-card">
            <div className="debug-row mb-3">
              <span className="debug-label">Intent Score</span>
              <span className={`intent-badge ${getIntentColor(intentScore)}`}>
                {intentScore}/100
              </span>
            </div>
            <div className="debug-separator">
              <p className="debug-micro-label">User Skin Profile</p>
              <div className="tag-group">
                <span className="tag">
                  {skinProfile === "unknown" ? "Not detected" : skinProfile}
                </span>
                {painPoints.map((pp) => (
                  <span key={pp} className="tag">
                    {pp}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Token Consumption */}
        <div className="debug-section">
          <h5 className="debug-section-title">Token Consumption</h5>
          <div className="debug-card">
            <div className="token-grid">
              <div className="token-cell">
                <p className="token-label">Input (Turn)</p>
                <p className="token-value">{turnUsage.inputTokens}</p>
              </div>
              <div className="token-cell">
                <p className="token-label">Output (Turn)</p>
                <p className="token-value">{turnUsage.outputTokens}</p>
              </div>
            </div>
            <div className="debug-row px-1 pt-1">
              <span className="debug-label">Turn Total</span>
              <span className="debug-value">{turnUsage.totalTokens}</span>
            </div>
            <div className="debug-row session-total">
              <span className="debug-value">Session Total</span>
              <span className="debug-value primary">
                {sessionUsage.totalTokens.toLocaleString()}
              </span>
            </div>
          </div>
        </div>

        {/* System Integrity */}
        <div className="debug-section">
          <h5 className="debug-section-title">System Integrity</h5>
          <div className="integrity-grid">
            <div className="integrity-row">
              <div className="integrity-left">
                {flowActive ? (
                  <CheckCircle size={16} className="text-green" />
                ) : (
                  <XCircle size={16} className="text-red" />
                )}
                <span className="integrity-label">Flow Controller</span>
              </div>
              <span
                className={`integrity-badge ${flowActive ? "active" : "inactive"}`}
              >
                {flowActive ? "Active" : "Inactive"}
              </span>
            </div>
            <div className="integrity-row">
              <div className="integrity-left">
                <Shield
                  size={16}
                  className={guardrailsActive ? "text-green" : "text-red"}
                />
                <span className="integrity-label">Guardrails</span>
              </div>
              <span
                className={`integrity-badge ${guardrailsActive ? "active" : "inactive"}`}
              >
                {guardrailsActive ? "Active" : "Inactive"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom tip */}
      <div className="debug-footer">
        <div className="observation-tip">
          <p className="tip-title">
            <Lightbulb
              size={14}
              style={{
                display: "inline",
                verticalAlign: "middle",
                marginRight: 4,
              }}
            />
            Observation Tip
          </p>
          <p className="tip-text">
            Monitor Intent Score closely during consultation stages to ensure
            model accuracy.
          </p>
        </div>
      </div>
    </aside>
  );
}
