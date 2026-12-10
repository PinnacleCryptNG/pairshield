import { motion, useReducedMotion } from 'motion/react';
import type { ComponentPropsWithoutRef } from 'react';

type Tone = 'accent' | 'ghost' | 'quiet';

const hoverFill: Record<Tone, string> = {
  accent: '#0a3258',
  ghost: '#d5e2ee',
  quiet: '#d5e2ee',
};

const spring = { type: 'spring' as const, stiffness: 520, damping: 34, mass: 0.65 };

type ButtonProps = Omit<
  ComponentPropsWithoutRef<'button'>,
  'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
> & {
  tone?: Tone;
};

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
      whileHover={idle ? undefined : { backgroundColor: hoverFill[tone] }}
      whileTap={idle ? undefined : { scale: 0.98 }}
      transition={spring}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

type LinkProps = Omit<ComponentPropsWithoutRef<'a'>, 'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'>;

export function TextLink({ className = '', children, ...rest }: LinkProps) {
  const reduce = useReducedMotion();
  return (
    <motion.a
      className={`text-link ${className}`.trim()}
      whileHover={reduce ? undefined : { color: '#0a3258' }}
      transition={spring}
      {...rest}
    >
      {children}
    </motion.a>
  );
}
