'use client';
import { useEffect } from 'react';
export default function ContarVisita({ slug }) {
  useEffect(() => {
    const t = setTimeout(() => fetch('/api/visita', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug }) }).catch(() => {}), 1500);
    return () => clearTimeout(t);
  }, [slug]);
  return null;
}
