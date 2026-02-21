"use client";

import { Sparkles, User } from "lucide-react";

interface HeaderProps {
  sessionId: string;
  onNewSession: () => void;
}

export default function Header({ sessionId, onNewSession }: HeaderProps) {
  return (
    <header className="header">
      <div className="header-left">
        <div className="header-icon">
          <Sparkles size={24} />
        </div>
        <div>
          <h2 className="header-title">ERHA Acneact ACSBP</h2>
          <div className="header-status">
            <span className="status-dot" />
            <span className="status-text">System Online</span>
          </div>
        </div>
      </div>

      <div className="header-right">
        <button className="icon-btn" title="New Session" onClick={onNewSession}>
          <Sparkles size={18} />
        </button>
        <div className="header-divider" />
        <div className="header-profile">
          <div className="profile-info">
            <p className="profile-name">Session</p>
            <p className="profile-role">
              {sessionId.slice(0, 8).toUpperCase()}
            </p>
          </div>
          <div className="profile-avatar">
            <User size={18} />
          </div>
        </div>
      </div>
    </header>
  );
}
