import React from 'react';

function Sparkline({ data, id, width = 140, height = 48, color = 'var(--brand-primary)' }) {
  if (!data || data.length < 2) {
    return <div className="sparkline sparkline--empty">Keine Daten</div>;
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;

  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((value - min) / range) * height;
    return { x, y };
  });

  const pathD = points.reduce((acc, point, index) => (
    index === 0 ? `M ${point.x},${point.y}` : `${acc} L ${point.x},${point.y}`
  ), '');

  const areaD = `${pathD} L ${width},${height} L 0,${height} Z`;
  const gradientId = `${id}-gradient`;
  const lastPoint = points[points.length - 1];

  return (
    <div className="sparkline" aria-hidden="true">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaD} fill={`url(#${gradientId})`} className="sparkline__area" />
        <path d={pathD} stroke={color} strokeWidth="2" className="sparkline__line" />
        <circle
          cx={lastPoint.x}
          cy={lastPoint.y}
          r={3.5}
          fill={color}
          className="sparkline__dot"
        />
      </svg>
    </div>
  );
}

export default Sparkline;
