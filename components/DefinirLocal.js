'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

// Define o texto de "onde está" desta página (ex.: "lendo Caminho") para a lista de on-line.
export default function DefinirLocal({ texto }) {
  const path = usePathname();
  useEffect(() => { window.__dkLocal = { path, texto }; }, [path, texto]);
  return null;
}
