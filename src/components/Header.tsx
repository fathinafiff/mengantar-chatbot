"use client";

interface HeaderProps {
  sessionId: string;
  onNewSession: () => void;
}

export default function Header({ sessionId, onNewSession }: HeaderProps) {
  return (
    <header className="header">
      <div className="header-left">
        <div className="header-icon">
          <span className="material-symbols-outlined text-2xl leading-none">
            medical_services
          </span>
        </div>
        <div>
          <h2 className="header-title">ERHA Acneact ACSBP</h2>
          <div className="header-status">
            <span className="status-dot" />
            <span className="status-text">System Online</span>
          </div>
        </div>
      </div>

      <nav className="header-nav">
        <a className="nav-link active" href="#">
          Live Chat
        </a>
        <a className="nav-link" href="#">
          Analytics
        </a>
        <a className="nav-link" href="#">
          Knowledge Base
        </a>
        <a className="nav-link" href="#">
          Settings
        </a>
      </nav>

      <div className="header-right">
        <button className="icon-btn" title="New Session" onClick={onNewSession}>
          <span className="material-symbols-outlined">refresh</span>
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
            <span className="material-symbols-outlined text-lg">person</span>
          </div>
        </div>
      </div>
    </header>
  );
}
