'use client';
import { useEffect, useState } from 'react';
import { inscreverPush, removerPush, testarPush } from '../app/acoes/avisos';

const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };

function nomeAparelho() {
  const u = navigator.userAgent;
  const so = /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : 'Outro';
  const nav = /OPR|Opera/.test(u) ? 'Opera' : /Edg/.test(u) ? 'Edge' : /Firefox/.test(u) ? 'Firefox' : /Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'navegador';
  return `${nav} · ${so}`;
}

export default function PushAparelho() {
  const [estado, setEstado] = useState('carregando');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        const ios = /iPhone|iPad/.test(navigator.userAgent);
        setEstado(ios ? 'ios' : 'sem-suporte'); return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      const sub = await reg.pushManager.getSubscription();
      setEstado(Notification.permission === 'denied' ? 'bloqueado' : sub ? 'ligado' : 'desligado');
    })().catch(() => setEstado('sem-suporte'));
  }, []);
  const ligar = async () => {
    setMsg('');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setEstado(perm === 'denied' ? 'bloqueado' : 'desligado'); return; }
      const { chave } = await (await fetch('/api/push/chave')).json();
      if (!chave) throw new Error('O envio para celular ainda não foi configurado no servidor.');
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(chave) });
      const r = await inscreverPush(sub.toJSON(), nomeAparelho());
      if (r?.erro) throw new Error(r.erro);
      setEstado('ligado');
      setMsg('Pronto! Os avisos vão chegar neste aparelho mesmo com o site fechado.');
    } catch (e) { setMsg('Não deu certo: ' + e.message); }
  };
  const desligar = async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await removerPush(sub.endpoint); await sub.unsubscribe(); }
    setEstado('desligado');
  };
  return (
    <div className="form">
      {estado === 'carregando' && <p className="small muted" style={{ margin: 0 }}>Verificando este aparelho…</p>}
      {estado === 'ligado' && <div className="row"><span className="small">Avisos <b>ligados</b> neste aparelho.</span><button className="btn" onClick={async () => { setMsg('Enviando…'); const r = await testarPush(); setMsg(r.ok || r.erro); }}>Enviar aviso de teste</button><button className="btn" onClick={desligar}>Desligar neste aparelho</button></div>}
      {estado === 'desligado' && <div className="row"><button className="btn primary" onClick={ligar}>Receber avisos neste aparelho</button><span className="small muted">Funciona com o site fechado.</span></div>}
      {estado === 'bloqueado' && <p className="small" style={{ margin: 0 }}>As notificações deste site estão bloqueadas no navegador. Libere em "Permissões do site" (o cadeado ao lado do endereço) e recarregue a página.</p>}
      {estado === 'ios' && <p className="small" style={{ margin: 0 }}>No iPhone, primeiro adicione o site à Tela de Início (botão Compartilhar › "Adicionar à Tela de Início"), abra pelo ícone e volte aqui.</p>}
      {estado === 'sem-suporte' && <p className="small muted" style={{ margin: 0 }}>Este navegador não recebe notificações do site.</p>}
      {msg && <div className={`msg ${msg.startsWith('Pronto') ? 'ok' : 'erro'}`}>{msg}</div>}
    </div>
  );
}
