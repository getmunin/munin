import type { Config } from 'tailwindcss';

const muninPreset: Omit<Config, 'content'> = {
  darkMode: 'media',
  future: {
    hoverOnlyWhenSupported: true,
  },
  theme: {
    extend: {
      aria: {
        invalid: 'invalid="true"',
      },
      colors: {
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        background: 'var(--background)',
        foreground: 'rgb(var(--foreground-rgb) / <alpha-value>)',
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
        },
        secondary: {
          DEFAULT: 'rgb(var(--secondary-rgb) / <alpha-value>)',
          foreground: 'var(--secondary-foreground)',
        },
        destructive: {
          DEFAULT: 'rgb(var(--destructive-rgb) / <alpha-value>)',
          foreground: 'var(--destructive-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        popover: {
          DEFAULT: 'var(--popover)',
          foreground: 'var(--popover-foreground)',
        },
        card: {
          DEFAULT: 'rgb(var(--card-rgb) / <alpha-value>)',
          foreground: 'var(--card-foreground)',
        },
        bone: 'rgb(var(--munin-bone) / <alpha-value>)',
        paper: {
          DEFAULT: 'rgb(var(--munin-paper) / <alpha-value>)',
          deep: 'rgb(var(--munin-paper-deep) / <alpha-value>)',
          deeper: 'rgb(var(--munin-paper-deeper) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--munin-ink) / <alpha-value>)',
          soft: 'rgb(var(--munin-fg-2) / <alpha-value>)',
          mute: 'rgb(var(--munin-fg-3) / <alpha-value>)',
          label: 'rgb(var(--munin-fg-label) / <alpha-value>)',
        },
        cobalt: {
          DEFAULT: 'rgb(var(--munin-accent) / <alpha-value>)',
          soft: 'rgb(var(--munin-accent-soft) / <alpha-value>)',
          deep: 'rgb(var(--munin-accent-deep) / <alpha-value>)',
          tint: 'rgb(var(--munin-accent-tint) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--munin-success) / <alpha-value>)',
          tint: 'rgb(var(--munin-success-tint) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--munin-warning) / <alpha-value>)',
          tint: 'rgb(var(--munin-warning-tint) / <alpha-value>)',
        },
        verdigris: {
          DEFAULT: 'rgb(var(--munin-verdigris) / <alpha-value>)',
          soft: 'rgb(var(--munin-verdigris-soft) / <alpha-value>)',
          tint: 'rgb(var(--munin-verdigris-tint) / <alpha-value>)',
        },
        'agent-tint': {
          DEFAULT: 'rgb(var(--munin-agent-tint) / <alpha-value>)',
          'on-dark': 'rgb(var(--munin-agent-tint-on-dark) / <alpha-value>)',
        },
        rule: {
          DEFAULT: 'rgb(var(--munin-ink) / <alpha-value>)',
          soft: 'rgb(var(--munin-ink) / var(--munin-rule-soft-alpha))',
          'on-dark': 'rgb(var(--munin-fg-on-dark-2) / var(--munin-rule-on-dark-alpha))',
          field: 'var(--munin-rule-field)',
        },
        'auth-navy': {
          DEFAULT: 'rgb(var(--munin-auth-navy) / <alpha-value>)',
          hover: 'rgb(var(--munin-auth-navy-hover) / <alpha-value>)',
        },
        'alert-bad': {
          DEFAULT: 'rgb(var(--munin-alert-bad-bg) / <alpha-value>)',
          ink: 'rgb(var(--munin-alert-bad-ink) / <alpha-value>)',
          border: 'rgb(var(--munin-alert-bad-border) / <alpha-value>)',
        },
        'invite-good': {
          DEFAULT: 'rgb(var(--munin-invite-good-bg) / <alpha-value>)',
          ink: 'rgb(var(--munin-invite-good-ink) / <alpha-value>)',
        },
        'invite-bad': {
          DEFAULT: 'rgb(var(--munin-invite-bad-bg) / <alpha-value>)',
          ink: 'rgb(var(--munin-invite-bad-ink) / <alpha-value>)',
        },
      },
      borderRadius: {
        none: '0',
        xs: '4px',
        sm: '8px',
        DEFAULT: '8px',
        md: '12px',
        lg: 'var(--radius)',
        xl: '22px',
        '2xl': '28px',
        '3xl': '36px',
        card: 'var(--munin-radius-card)',
        panel: 'var(--munin-radius-panel)',
        input: 'var(--munin-radius-input)',
        'field-block': 'var(--munin-radius-field-block)',
        bubble: 'var(--munin-radius-bubble)',
        full: '9999px',
      },
      boxShadow: {
        sm: 'var(--munin-shadow-sm)',
        DEFAULT: 'var(--munin-shadow-sm)',
        md: 'var(--munin-shadow-md)',
        lg: 'var(--munin-shadow-lg)',
        xl: 'var(--munin-shadow-xl)',
      },
      fontFamily: {
        sans: ['var(--munin-sans)', 'system-ui', 'sans-serif'],
        serif: ['var(--munin-serif)', 'Times New Roman', 'serif'],
        mono: ['var(--munin-mono)', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        xs: ['13px', { lineHeight: '18px' }],
        sm: ['14.5px', { lineHeight: '21px' }],
        base: ['16px', { lineHeight: '24px' }],
        lg: ['17px', { lineHeight: '26px' }],
      },
      transitionTimingFunction: {
        munin: 'cubic-bezier(0.2, 0.7, 0.25, 1)',
      },
      transitionDuration: {
        fast: '160ms',
        base: '240ms',
        slow: '420ms',
      },
      letterSpacing: {
        eyebrow: '0.13em',
        meta: '0.08em',
        title: '-0.018em',
        display: '-0.028em',
      },
    },
  },
};

export default muninPreset;
