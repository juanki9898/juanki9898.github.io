// S'executa abans de pintar perquè la pàgina no faci pampallugues en canviar de tema.
try {
  const theme = localStorage.getItem('interessos.theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch { /* emmagatzematge desactivat: es fa servir el tema del sistema */ }
