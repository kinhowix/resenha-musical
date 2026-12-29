import React from 'react';

export default function RodaTabs({ items, active, onChange, label }) {
  return (
    <nav className="roda-tabs" aria-label={label}>
      {items.map(({ id, label: name, icon: Icon, count }) => (
        <button
          key={id}
          type="button"
          aria-current={active === id ? 'page' : undefined}
          onClick={() => onChange(id)}
        >
          <span className="relative">
            <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
            {count > 0 && <span className="roda-count">{count}</span>}
          </span>
          {name}
        </button>
      ))}
    </nav>
  );
}
