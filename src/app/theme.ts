import { createTheme, type CSSVariablesResolver, type MantineColorsTuple } from '@mantine/core';

/**
 * KnowGauge brand.
 *
 * The colours come from the logo (public/favicon.svg): an indigo tile (#4c6ef5 → #3b5bdb) and a lime
 * "gauge" needle (#40c057 → #a9e34b). Violet is used next to indigo for AI accents (gradients).
 * See https://mantine.dev/theming/theme-object/ for everything that can be set here.
 */
const brand: MantineColorsTuple = [
  '#edf2ff',
  '#dbe4ff',
  '#bac8ff',
  '#91a7ff',
  '#748ffc',
  '#5c7cfa',
  '#4c6ef5', // 6: main brand colour
  '#4263eb',
  '#3b5bdb',
  '#364fc7',
];

const needle: MantineColorsTuple = [
  '#f4fce3',
  '#e9fac8',
  '#d8f5a2',
  '#c0eb75',
  '#a9e34b',
  '#94d82d',
  '#82c91e',
  '#74b816',
  '#66a80f',
  '#5c940d',
];

/**
 * Dark mode palette: calm charcoal with only a hint of blue, so it is easy on the eyes. The navy sidebar
 * and the gradients carry the brand colour; the content area stays neutral.
 * Mantine uses [0] for text, [2] for dimmed text, [4] for borders, [6] for inputs and [7] for the page.
 */
const dark: MantineColorsTuple = [
  '#e6e8ee',
  '#c4c8d2',
  '#9ba0ad',
  '#737885',
  '#4b4f5a',
  '#3a3e48',
  '#2d3039',
  '#23262e',
  '#1c1f25',
  '#16181d',
];

export const theme = createTheme({
  colors: { brand, needle, dark },
  primaryColor: 'brand',
  primaryShade: { light: 6, dark: 5 },
  // Used by every `variant="gradient"` component without its own gradient: the "AI" look.
  defaultGradient: { from: 'brand.6', to: 'violet.6', deg: 135 },
  defaultRadius: 'md',
  fontFamily: '"Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  headings: {
    fontFamily: '"Plus Jakarta Sans Variable", "Inter Variable", sans-serif',
    fontWeight: '700',
  },
  shadows: {
    xs: '0 1px 2px rgba(16, 24, 64, 0.06)',
    sm: '0 1px 3px rgba(16, 24, 64, 0.06), 0 4px 12px rgba(16, 24, 64, 0.04)',
    md: '0 4px 12px rgba(16, 24, 64, 0.08), 0 12px 32px rgba(16, 24, 64, 0.06)',
  },
  components: {
    Card: { defaultProps: { withBorder: true, shadow: 'sm', radius: 'lg' } },
    Paper: { defaultProps: { withBorder: true, shadow: 'sm', radius: 'lg' } },
    /*
     * Buttons come in four kinds; pick by what the button does, never by looks:
     * - Primary, `variant="gradient"`: the one main action of a page, panel or dialog (Save, Create, Generate test,
     *   Invite, Start). At most one per panel or dialog.
     * - Secondary, `variant="default"` (outlined): every other action next to it (Cancel, Discard changes, Use system
     *   values, Look up, Open). Enabled and disabled look the same as the primary's.
     * - Danger, `color="red"`: deletes something; `variant="light"` on a page, filled in the dialog that confirms it.
     * - Row action, `size="xs" variant="light"`: small actions inside a list row or a question card, coloured by what
     *   they do (review actions, Share in the tests list).
     * Quiet controls inside popovers and the PDF viewer (Show all, Reset widths, Fit to width) stay `variant="subtle"`;
     * they adjust the view rather than act.
     */
    Button: { defaultProps: { radius: 'md' } },
    Badge: { defaultProps: { radius: 'sm' } },
    Modal: { defaultProps: { radius: 'lg', overlayProps: { blur: 3, backgroundOpacity: 0.45 } } },
    Tooltip: { defaultProps: { withArrow: true } },
  },
});

/**
 * A colour's look in dark mode, muted to sit on the charcoal like the soft tones of brand.css (kg-tone): a filled
 * background, a tint (as "r, g, b") for light variants, and the text of light variants, outlines and `c`.
 */
function mutedDark(name: string, filled: string, filledHover: string, tint: string, text: string) {
  return {
    [`--mantine-color-${name}-filled`]: filled,
    [`--mantine-color-${name}-filled-hover`]: filledHover,
    [`--mantine-color-${name}-light`]: `rgba(${tint}, 0.14)`,
    [`--mantine-color-${name}-light-hover`]: `rgba(${tint}, 0.2)`,
    [`--mantine-color-${name}-light-color`]: text,
    [`--mantine-color-${name}-outline`]: text,
    [`--mantine-color-${name}-outline-hover`]: `rgba(${tint}, 0.06)`,
    [`--mantine-color-${name}-text`]: text,
  };
}

/**
 * Dark mode only. Mantine's stock red, teal and lime are loud on the charcoal, and it colours the text of light
 * variants with shade `primaryShade.dark - 5`, which is 0 (near white) with our dark shade 5. These keep their hue,
 * muted: red for destructive actions and wrong answers, teal for success and right answers, lime (needle) for avatars.
 */
export const cssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {},
  light: {},
  dark: {
    ...mutedDark('red', '#c25e5e', '#b05353', '214, 112, 112', '#e39d9d'),
    ...mutedDark('teal', '#2bab8c', '#25977b', '56, 196, 160', '#7ed9c2'),
    ...mutedDark('needle', '#97cc45', '#88b93c', '156, 214, 72', '#bfe48c'),
  },
});
