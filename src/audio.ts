/**
 * Звук: синтез через WebAudio — SFX + чиптюн-мелодия, без аудиофайлов (init.md §11).
 * По умолчанию выключен (автоплей заблокирован браузерами), включается кнопкой «🔊». Этап 10.
 */

export interface AudioEngine {
  readonly enabled: boolean;
  toggle(): boolean;
}

export function createAudio(): AudioEngine {
  let enabled = false;

  return {
    get enabled(): boolean {
      return enabled;
    },
    toggle(): boolean {
      // TODO(этап 10): AudioContext, синтез SFX и мелодии; пока только переключатель.
      enabled = !enabled;
      return enabled;
    },
  };
}
