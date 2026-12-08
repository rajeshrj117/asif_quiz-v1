import React, { forwardRef, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

/**
 * Interactive button built on the existing `.btn` classes.
 *
 *   <AnimatedButton icon={Upload} onClick={…}>Upload</AnimatedButton>
 *   <AnimatedButton variant="outline" iconRight={ArrowRight}>Next</AnimatedButton>
 *   <AnimatedButton loading loadingText="Saving…">Save</AnimatedButton>
 *   <AnimatedButton variant="text" icon={Trash2} aria-label="Delete" />   // icon-only needs aria-label
 *
 * variant: primary | secondary | outline | text | danger | gradient | light
 *
 * Interaction: hover lift, press-down squish, click ripple, icon nudge.
 * Keyboard: it is a native <button>, so Enter/Space just work; the focus ring
 * comes from the global :focus-visible style. While `loading` it stays
 * focusable (aria-disabled + aria-busy) so keyboard focus is not dropped.
 */
export const AnimatedButton = forwardRef(function AnimatedButton(
  { variant = 'primary', size, icon: Icon, iconRight: IconRight, loading = false, loadingText, block = false,
    type = 'button', disabled, onClick, className = '', children, ...rest },
  ref,
) {
  const [ripples, setRipples] = useState([]);
  const seq = useRef(0);
  const iconOnly = !children && !loadingText;

  const handleClick = (e) => {
    if (loading) { e.preventDefault(); return; }
    const box = e.currentTarget.getBoundingClientRect();
    const keyboard = e.detail === 0; // Enter/Space "click" has no pointer position → ripple from centre
    const d = Math.max(box.width, box.height) * 2;
    const x = keyboard ? box.width / 2 : e.clientX - box.left;
    const y = keyboard ? box.height / 2 : e.clientY - box.top;
    setRipples((list) => [...list.slice(-2), { id: ++seq.current, x, y, d }]);
    onClick?.(e);
  };

  const cls = [
    'btn', `btn-${variant}`, 'btn-anim',
    size === 'lg' && 'btn-lg', block && 'btn-block', loading && 'is-loading', iconOnly && 'btn-anim-iconly', className,
  ].filter(Boolean).join(' ');
  const px = size === 'lg' ? 18 : 17;

  return (
    <button
      ref={ref}
      type={type}
      className={cls}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={handleClick}
      {...rest}
    >
      {loading
        ? <Loader2 size={px} className="spin" aria-hidden="true" />
        : Icon && <Icon size={px} className="btn-anim-icon btn-anim-icon--left" aria-hidden="true" />}
      {(loading ? (loadingText ?? children) : children) != null && <span>{loading ? (loadingText ?? children) : children}</span>}
      {!loading && IconRight && <IconRight size={px} className="btn-anim-icon btn-anim-icon--right" aria-hidden="true" />}
      {ripples.map((r) => (
        <span
          key={r.id}
          className="btn-ripple"
          aria-hidden="true"
          style={{ width: r.d, height: r.d, left: r.x - r.d / 2, top: r.y - r.d / 2 }}
          onAnimationEnd={() => setRipples((list) => list.filter((x) => x.id !== r.id))}
        />
      ))}
    </button>
  );
});
