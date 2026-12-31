import React from 'react';
import { initials } from '../api';

export default function Avatar({ name, color = '#4f46e5', online, size = '' }) {
  return (
    <span className={`avatar ${size}`} style={{ background: color }}>
      {initials(name)}
      {online !== undefined && <span className={`dot ${online ? 'on' : ''}`} />}
    </span>
  );
}
