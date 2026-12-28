'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export const APK = 'https://github.com/HirishiMankyer/site-demolind-ketyo/releases/download/app-android/demolind-ketyo.apk';

function aparelho() {
  if (typeof navigator === 'undefined') return 'pc';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone';
  if (/Android/i.test(ua)) return 'android';
  return 'pc';
}
const instalado = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true || document.referrer.startsWith('android-app://'));

// Guarda o pedido de instalação do Chrome/Edge para usar no botão.
let pedido = null;
if (typeof window !== 'undefined') window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedido = e; window.dispatchEvent(new Event('dk-pode-instalar')); });

export function useInstalar() {
  const [estado, setEstado] = useState({ tipo: 'pc', pronto: false, instalado: false, podePWA: false });
  useEffect(() => {
    const at = () => setEstado({ tipo: aparelho(), pronto: true, instalado: instalado(), podePWA: !!pedido });
    at(); window.addEventListener('dk-pode-instalar', at); window.addEventListener('appinstalled', at);
    return () => { window.removeEventListener('dk-pode-instalar', at); window.removeEventListener('appinstalled', at); };
  }, []);
  const instalarPWA = async () => { if (!pedido) return; pedido.prompt(); await pedido.userChoice.catch(() => {}); pedido = null; setEstado((s) => ({ ...s, podePWA: false })); };
  return { ...estado, instalarPWA };
}

// Faixa discreta na página inicial (some depois de fechada ou com o app instalado).
export function FaixaApp() {
  const { pronto, instalado: jaTem, tipo } = useInstalar();
  const [fechada, setFechada] = useState(true);
  useEffect(() => { try { setFechada(localStorage.getItem('dk-faixa-app') === '1'); } catch { setFechada(false); } }, []);
  if (!pronto || jaTem || fechada || tipo === 'pc') return null;
  return (
    <div className="faixa-app">
      <span>📱 <b>Demolind Ketyo no celular:</b> instale o app para receber avisos das sessões.</span>
      <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
        <Link className="btn primary" href="/app">Instalar</Link>
        <button className="btn" aria-label="Fechar" onClick={() => { setFechada(true); try { localStorage.setItem('dk-faixa-app', '1'); } catch {} }}>✕</button>
      </span>
    </div>
  );
}

export default function PaginaInstalar() {
  const { pronto, tipo, instalado: jaTem, podePWA, instalarPWA } = useInstalar();
  const [ver, setVer] = useState(null);
  useEffect(() => { if (pronto) setVer(tipo); }, [pronto, tipo]);
  const aba = ver || 'android';
  return (
    <>
      {jaTem && <div className="msg ok">Você já está usando o app. 🎉</div>}
      <div className="row" style={{ gap: 6 }}>
        {[['android', 'Android'], ['iphone', 'iPhone / iPad'], ['pc', 'Computador']].map(([k, t]) => <button key={k} className="btn" aria-pressed={aba === k} onClick={() => setVer(k)}>{t}{pronto && tipo === k ? ' · este aparelho' : ''}</button>)}
      </div>
      {aba === 'android' && (
        <section className="card passos">
          <h2>Android</h2>
          <p><a className="btn primary grande" href={APK}>⬇ Baixar o app (.apk)</a></p>
          <ol>
            <li>Toque em <b>Baixar o app</b> e espere o download terminar.</li>
            <li>Abra o arquivo <b>demolind-ketyo.apk</b> (na notificação do download ou em <b>Arquivos › Downloads</b>).</li>
            <li>Se o celular avisar que a instalação está bloqueada, toque em <b>Configurações</b> e ligue <b>Permitir desta fonte</b>. Depois volte e toque em <b>Instalar</b>.</li>
            <li>Abra o app <b>Demolind Ketyo</b> e entre na sua conta. Para receber avisos, toque no sino 🔔 e ligue as notificações deste aparelho.</li>
          </ol>
          <p className="small muted">O app usa o Chrome por dentro: mantenha o Google Chrome instalado e atualizado. As atualizações do site chegam sozinhas, sem baixar de novo.</p>
          <details>
            <summary className="small">Prefere não baixar arquivo? Instale pelo Chrome</summary>
            {podePWA ? <p><button className="btn" onClick={instalarPWA}>Instalar pelo Chrome</button></p> : (
              <ol className="small"><li>Abra este site no <b>Chrome</b>.</li><li>Toque nos <b>⋮</b> (canto de cima) › <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li></ol>
            )}
          </details>
        </section>
      )}
      {aba === 'iphone' && (
        <section className="card passos">
          <h2>iPhone e iPad</h2>
          <ol>
            <li>Abra este site no <b>Safari</b> (no Chrome do iPhone não funciona).</li>
            <li>Toque no botão <b>Compartilhar</b> <span aria-hidden="true">(o quadrado com a seta para cima ⬆)</span>, embaixo da tela.</li>
            <li>Role a lista e toque em <b>Adicionar à Tela de Início</b>. Confira se <b>Abrir como App Web</b> está ligado.</li>
            <li>Toque em <b>Adicionar</b>. O ícone do Demolind Ketyo aparece na tela inicial.</li>
            <li>Abra o app pelo ícone, entre na sua conta e toque no sino 🔔 e ligue as notificações deste aparelho (precisa do iOS 16.4 ou mais novo).</li>
          </ol>
          <p className="small muted">A Apple não permite instalar apps de fora da App Store, por isso no iPhone o app é instalado pelo Safari. Ele funciona do mesmo jeito: tela cheia, ícone próprio e avisos.</p>
        </section>
      )}
      {aba === 'pc' && (
        <section className="card passos">
          <h2>Computador</h2>
          {podePWA ? <p><button className="btn primary grande" onClick={instalarPWA}>Instalar o app</button></p> : (
            <ol><li>Abra o site no <b>Chrome</b> ou no <b>Edge</b>.</li><li>Clique no ícone de instalar na barra de endereço (um monitor com uma seta) ou no menu <b>⋮ › Instalar Demolind Ketyo</b>.</li></ol>
          )}
          <p className="small muted">O app abre numa janela própria, sem a barra do navegador, e pode ficar fixado na barra de tarefas.</p>
        </section>
      )}
    </>
  );
}
