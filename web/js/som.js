// Bipes da urna, com as mesmas notas da versão Java (ui/Som.java).
let contexto = null;

function tocar(notas) {
  try {
    contexto ??= new (window.AudioContext || window.webkitAudioContext)();
    let t = contexto.currentTime;
    for (const [frequencia, duracaoMs] of notas) {
      const segundos = duracaoMs / 1000;
      if (frequencia > 0) {
        const osc = contexto.createOscillator();
        const volume = contexto.createGain();
        osc.type = "square";
        osc.frequency.value = frequencia;
        volume.gain.value = 0.08;
        osc.connect(volume).connect(contexto.destination);
        osc.start(t);
        osc.stop(t + segundos);
      }
      t += segundos;
    }
  } catch { /* navegador sem áudio: segue sem som */ }
}

export const som = {
  tecla: () => tocar([[1000, 60]]),
  confirma: () => tocar([[1000, 90], [0, 40], [1000, 90]]),
  fim: () => tocar([[1000, 110], [0, 50], [1000, 110], [0, 50], [1000, 110], [0, 50], [1000, 110], [0, 50], [1000, 700]]),
  erro: () => tocar([[400, 150]]),
};
