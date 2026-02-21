"use client";

interface QuickRepliesProps {
  onSelect: (text: string) => void;
  visible: boolean;
}

const QUICK_REPLIES = [
  { text: "Kulitku berminyak", variant: "outline" as const },
  { text: "Jerawat meradang", variant: "outline" as const },
  { text: "Takut iritasi", variant: "outline" as const },
  { text: "Mau beli", variant: "filled" as const },
];

export default function QuickReplies({ onSelect, visible }: QuickRepliesProps) {
  if (!visible) return null;

  return (
    <div className="quick-replies">
      {QUICK_REPLIES.map((qr) => (
        <button
          key={qr.text}
          className={`quick-reply-btn ${qr.variant}`}
          onClick={() => onSelect(qr.text)}
        >
          {qr.text}
        </button>
      ))}
    </div>
  );
}
