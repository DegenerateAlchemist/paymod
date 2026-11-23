import React from "react";
import { SporeGear } from "../game/types";

export const GearSprite: React.FC<{ icon: SporeGear["icon"]; size?: number }> = ({
  icon,
  size = 32,
}) => {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    style: { imageRendering: "pixelated" as const, display: "block" },
  };

  if (icon === "chain") {
    return (
      <svg {...common}>
        <rect x="4" y="2" width="8" height="2" fill="#E5A93C" />
        <rect x="3" y="4" width="2" height="5" fill="#E5A93C" />
        <rect x="11" y="4" width="2" height="5" fill="#E5A93C" />
        <rect x="5" y="9" width="6" height="2" fill="#E5A93C" />
        <rect x="6" y="11" width="4" height="3" fill="#F2E8D5" />
        <rect x="7" y="12" width="2" height="1" fill="#C83E37" />
      </svg>
    );
  }
  if (icon === "phone") {
    return (
      <svg {...common}>
        <rect x="10" y="1" width="2" height="3" fill="#E5A93C" />
        <rect x="4" y="4" width="8" height="11" fill="#F2E8D5" />
        <rect x="5" y="5" width="6" height="4" fill="#121113" />
        <rect x="6" y="6" width="2" height="2" fill="#C83E37" />
        <rect x="5" y="10" width="2" height="1" fill="#121113" />
        <rect x="9" y="10" width="2" height="1" fill="#121113" />
        <rect x="5" y="12" width="2" height="1" fill="#121113" />
        <rect x="9" y="12" width="2" height="1" fill="#121113" />
      </svg>
    );
  }
  if (icon === "vest") {
    return (
      <svg {...common}>
        <rect x="3" y="2" width="3" height="3" fill="#F2E8D5" />
        <rect x="10" y="2" width="3" height="3" fill="#F2E8D5" />
        <rect x="2" y="5" width="12" height="9" fill="#C83E37" />
        <rect x="4" y="6" width="8" height="6" fill="#121113" />
        <rect x="6" y="8" width="4" height="2" fill="#E5A93C" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="5" y="2" width="6" height="2" fill="#E5A93C" />
      <rect x="2" y="4" width="12" height="10" fill="#E5A93C" />
      <rect x="3" y="5" width="10" height="8" fill="#121113" />
      <rect x="2" y="8" width="12" height="2" fill="#E5A93C" />
      <rect x="7" y="7" width="2" height="4" fill="#F2E8D5" />
    </svg>
  );
};

export const PayModLogo: React.FC<{ size?: number }> = ({ size = 36 }) => (
  <img
    src="/sprites/logo.png"
    alt="PAYMOD"
    width={size}
    height={size}
    style={{
      display: "block",
      flexShrink: 0,
      border: "2px solid #E5A93C",
      boxShadow: "2px 2px 0 #000000",
      objectFit: "cover",
    }}
  />
);

export const ModBossPortrait: React.FC<{ size?: number }> = ({ size = 56 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    style={{ imageRendering: "pixelated", display: "block" }}
  >
    <rect width="16" height="16" fill="#121113" />
    {/* Cap */}
    <rect x="3" y="1" width="10" height="3" fill="#C83E37" />
    <rect x="2" y="4" width="12" height="1" fill="#E5A93C" />
    {/* Face */}
    <rect x="4" y="5" width="8" height="6" fill="#F2E8D5" />
    {/* Shades */}
    <rect x="4" y="6" width="8" height="2" fill="#121113" />
    <rect x="5" y="6" width="2" height="1" fill="#E5A93C" />
    <rect x="9" y="6" width="2" height="1" fill="#E5A93C" />
    {/* Grimace */}
    <rect x="6" y="9" width="4" height="1" fill="#C83E37" />
    {/* Jacket & Gold Chain */}
    <rect x="2" y="11" width="12" height="5" fill="#C83E37" />
    <rect x="5" y="11" width="6" height="3" fill="#121113" />
    <rect x="6" y="12" width="4" height="2" fill="#E5A93C" />
  </svg>
);
