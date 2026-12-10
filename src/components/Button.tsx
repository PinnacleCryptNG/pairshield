import { motion, useReducedMotion } from 'motion/react';
import type { ComponentPropsWithoutRef } from 'react';

type Tone = 'accent' | 'ghost' | 'quiet';

const spring = { type: 'spring' as const, stiffness: 520, damping: 30, mass: 0.6 };

type ButtonProps = Omit<
  ComponentPropsWithoutRef<'button'>,
  'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
> & {
  tone?: Tone;
};

/** Hover color lives in CSS. Motion only handles the press, so neighbors never shift. */
export function Button({
  tone = 'ghost',
  className = '',
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const reduce = useReducedMotion();
  const idle = disabled || reduce;
  return (
    <motion.button
      type={type}
      disabled={disabled}
      data-tone={tone}
      className={`btn ${className}`.trim()}
      whileTap={idle ? undefined : { scale: 0.97 }}
      transition={spring}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

type LinkProps = ComponentPropsWithoutRef<'a'>;

export function TextLink({ className = '', children, ...rest }: LinkProps) {
  return (
    <a className={`text-link ${className}`.trim()} {...rest}>
      {children}
    </a>
  );
}
