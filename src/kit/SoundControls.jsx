import React from 'react';
import { Play, Volume2, VolumeX } from 'lucide-react';
import { SOUND_LIST, sound, useSound } from '../sound.js';

/**
 * Small icon button for the top bar: turns sound effects on/off from any screen
 * (handy mid-exam). Uses aria-pressed and a text label, so state is never colour-only.
 */
export function SoundToggle({ className = '' }) {
  const { enabled, setEnabled } = useSound();
  const Icon = enabled ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      className={`sound-toggle ${enabled ? 'is-on' : ''} ${className}`}
      aria-pressed={enabled}
      aria-label={enabled ? 'Sound effects on. Turn off' : 'Sound effects off. Turn on'}
      title={enabled ? 'Sound on' : 'Sound off'}
      onClick={() => setEnabled(!enabled)}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}

/** Settings card: on/off switch, volume, and a preview button for every effect. */
export function SoundSettingsCard() {
  const { enabled, volume, setEnabled, setVolume } = useSound();
  return (
    <section className="card mb-4 sound-card" aria-labelledby="sound-h">
      <div className="card-head"><div><h3 id="sound-h"><Volume2 size={17} aria-hidden="true" style={{ verticalAlign: '-3px' }} /> Sound effects</h3><p>Optional sounds for clicks, answers, results and badges. Off by default.</p></div></div>
      <div className="settings-row">
        <div><label id="sound-sw-l">Play sound effects</label><small>Short, gentle sounds. You can switch them off at any time, also from the top bar.</small></div>
        <button type="button" role="switch" aria-checked={enabled} aria-labelledby="sound-sw-l" className={`switch ${enabled ? 'is-on' : ''}`} onClick={() => setEnabled(!enabled)}>
          <span className="switch-knob" aria-hidden="true" /><span className="switch-text">{enabled ? 'On' : 'Off'}</span>
        </button>
      </div>
      <div className="settings-row" aria-disabled={!enabled}>
        <div><label htmlFor="sound-vol">Volume</label><small>{Math.round(volume * 100)}%</small></div>
        <input
          id="sound-vol" className="sound-range" type="range" min="0" max="100" step="5" value={Math.round(volume * 100)} disabled={!enabled}
          onChange={(e) => setVolume(Number(e.target.value) / 100)}
          onPointerUp={() => sound.play('notify')} onKeyUp={() => sound.play('notify')}
        />
      </div>
      <div className="sound-previews" data-no-sound>
        <small className="muted">Preview a sound</small>
        <div className="sound-preview-grid">
          {SOUND_LIST.map((s) => (
            <button key={s.id} type="button" className="btn btn-outline sound-preview" onClick={() => sound.play(s.id, { force: true })}>
              <Play size={14} aria-hidden="true" /><span>{s.label}</span>
            </button>
          ))}
        </div>
        {!enabled && <small className="muted">Previews play even while sound is off, so you can try them first.</small>}
      </div>
    </section>
  );
}
