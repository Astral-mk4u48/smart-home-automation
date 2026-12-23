import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'HomeDeck Smart Home Automation Dashboard';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#F8F9FA',
          color: '#111827',
          padding: '64px',
          border: '16px solid #FFFFFF',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '4px',
                backgroundColor: '#0F4C81',
              }}
            />
            <span style={{ fontSize: '28px', fontWeight: 700, letterSpacing: '-0.02em' }}>
              HomeDeck
            </span>
          </div>
          <span
            style={{
              fontSize: '20px',
              color: '#4B5563',
              border: '1px solid #E5E7EB',
              backgroundColor: '#FFFFFF',
              padding: '8px 16px',
              borderRadius: '8px',
            }}
          >
            12 Nodes · Live Telemetry
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '880px' }}>
          <div style={{ fontSize: '58px', fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.03em' }}>
            Direct Smart Home Control Without Launcher Bloat.
          </div>
          <div style={{ fontSize: '26px', color: '#4B5563', lineHeight: 1.4 }}>
            Instant device toggles, live watt metering, deterministic automation rules, and
            one-click home save states in a single keyboard-first deck.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '16px' }}>
          {['Control Deck', 'Energy Monitor', 'Automation Rules', 'Save States'].map((label) => (
            <div
              key={label}
              style={{
                padding: '12px 20px',
                backgroundColor: label === 'Control Deck' ? '#0F4C81' : '#FFFFFF',
                color: label === 'Control Deck' ? '#FFFFFF' : '#111827',
                border: '1px solid #E5E7EB',
                borderRadius: '8px',
                fontSize: '20px',
                fontWeight: 600,
              }}
            >
              {label}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
