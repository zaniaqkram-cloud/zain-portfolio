import type { LayoutMetrics } from './glassMath';

export type InteractiveTargetId =
  | 'open-studio'
  | 'read-paper'
  | 'nav-studio'
  | 'nav-materials'
  | 'nav-pricing'
  | 'nav-signin'
  | null;

export interface PanelTextMetrics {
  padX: number;
  eyebrowY: number;
  eyebrowSize: number;
  eyebrowTracking: number;
  headlineX: number;
  headlineY: number;
  headlineSize: number;
  headlineLineHeight: number;
  headlineTracking: number;
  subX: number;
  subY: number;
  subSize: number;
  subLineHeight: number;
  ctaY: number;
  pillX: number;
  pillW: number;
  pillH: number;
  pillRadius: number;
  pillFontSize: number;
  paperX: number;
  paperY: number;
  paperFontSize: number;
  footerY: number;
  footerSize: number;
}

export interface NavTextMetrics {
  padX: number;
  markSize: number;
  markRadius: number;
  brandX: number;
  brandSize: number;
  linkSize: number;
  centerGap: number;
  compact: boolean;
}

export interface DefinitionTerm {
  term: string;
  body: string;
}

export const GLASS_DEFINITIONS: DefinitionTerm[] = [
  {
    term: 'Iridescence',
    body: 'Thin-film interference across nanometer oxide layers shifts reflected hue with viewing angle, turning charcoal facets violet and emerald as a shard tilts past the studio key light.',
  },
  {
    term: 'Index of refraction',
    body: 'The ratio governing how steeply light bends at an air-glass boundary; higher values sharpen Fresnel grazing reflections and deepen the bright hairline along each beveled edge.',
  },
  {
    term: 'Dispersion',
    body: 'Wavelength-dependent refraction that separates white highlights into subtle spectral fringes across thick bevels and angled cuts without blurring the underlying typography.',
  },
  {
    term: 'Transmission',
    body: 'Energy passing through the slab rather than scattering at the surface, balanced against dark smoked absorption so stacked layers remain legible against deep black.',
  },
  {
    term: 'Roughness',
    body: 'Microfacet variance controlling specular spread; calibrated mid-low roughness softens studio reflections into broad gradients while keeping clearcoat rims crisp.',
  },
];

export const PANEL_COPY = {
  eyebrow: 'REAL-TIME MATERIAL STUDIO',
  headlineLines: ['Designed', 'in glass.'] as const,
  subLinesDesktop: [
    'Author dispersion, transmission, and refraction in the browser. Live',
    'previews, real materials.',
  ] as const,
  subTextFull:
    'Author dispersion, transmission, and refraction in the browser. Live previews, real materials.',
  ctaPrimary: 'Open studio',
  ctaSecondary: 'Read paper →',
  footerLeft: '© Facet Lab',
  footerRight: 'KHR_materials_dispersion',
} as const;

export function computePanelTextMetrics(layout: LayoutMetrics): PanelTextMetrics {
  const { panelWidth: W, panelHeight: H, scaleS: S, isPhone } = layout;

  const padX = isPhone ? 24 : Math.max(36, 92 * S);
  const eyebrowSize = isPhone ? 10 : Math.max(9.5, 11 * S);
  const eyebrowTracking = eyebrowSize * 0.2;
  const eyebrowY = H * 0.135;

  const rawHeadline = Math.min(W * 0.078, H * 0.2);
  const headlineSize = isPhone ? Math.min(48, Math.max(34, W * 0.125)) : Math.max(40, rawHeadline);
  const headlineLineHeight = headlineSize * 0.97;
  const headlineTracking = -0.045 * headlineSize;

  const headlineY = eyebrowY + (isPhone ? 34 : Math.max(40, H * 0.095));

  const subSize = isPhone ? 13 : Math.max(13, 21 * S);
  const subLineHeight = subSize * 1.5;
  const subY = headlineY + headlineLineHeight * 2 + (isPhone ? 20 : Math.max(22, 34 * S));

  const pillW = isPhone ? 112 : Math.max(96, 116 * S);
  const pillH = isPhone ? 38 : Math.max(34, 40 * S);
  const pillRadius = isPhone ? 6 : Math.max(5, 6 * S);
  const pillFontSize = isPhone ? 13 : Math.max(12, 14.5 * S);

  const subLinesCount = isPhone ? 3 : 2;
  const ctaY = subY + subLineHeight * subLinesCount + (isPhone ? 22 : Math.max(22, 30 * S));
  const paperGap = isPhone ? 20 : Math.max(18, 28 * S);

  const footerSize = isPhone ? 10 : Math.max(9.5, 11 * S);
  const footerY = H - (isPhone ? 22 : Math.max(24, 34 * S));

  return {
    padX,
    eyebrowY,
    eyebrowSize,
    eyebrowTracking,
    headlineX: padX,
    headlineY,
    headlineSize,
    headlineLineHeight,
    headlineTracking,
    subX: padX,
    subY,
    subSize,
    subLineHeight,
    ctaY,
    pillX: padX,
    pillW,
    pillH,
    pillRadius,
    pillFontSize,
    paperX: padX + pillW + paperGap,
    paperY: ctaY + pillH * 0.5,
    paperFontSize: pillFontSize,
    footerY,
    footerSize,
  };
}

export function computeNavTextMetrics(layout: LayoutMetrics): NavTextMetrics {
  const { blockWidth, scaleS: S, isPhone } = layout;
  const padX = isPhone ? 18 : Math.max(24, 44 * S);
  const markSize = isPhone ? 16 : Math.max(15, 20 * S);
  const markRadius = isPhone ? 3.5 : Math.max(3, 4.5 * S);
  const brandX = padX + markSize + (isPhone ? 8 : Math.max(8, 12 * S));
  const brandSize = isPhone ? 14 : Math.max(14, 17.5 * S);
  const linkSize = isPhone ? 12 : Math.max(12, 14 * S);
  const centerGap = isPhone ? 10 : Math.max(12, 18 * S);
  const compact = blockWidth < 460;

  return {
    padX,
    markSize,
    markRadius,
    brandX,
    brandSize,
    linkSize,
    centerGap,
    compact,
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  trackingPx: number
): number {
  if (Math.abs(trackingPx) < 0.05) {
    ctx.fillText(text, x, y);
    return ctx.measureText(text).width;
  }
  let cursor = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + (i < text.length - 1 ? trackingPx : 0);
  }
  return cursor - x;
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Renders the panel's printed typography & UI onto a high-DPI 2D canvas.
 */
export function drawPanelCanvas(
  canvas: HTMLCanvasElement,
  layout: LayoutMetrics,
  dpr: number,
  hoveredTarget: InteractiveTargetId
): void {
  const { panelWidth: W, panelHeight: H, isPhone } = layout;
  const pixelW = Math.max(1, Math.round(W * dpr));
  const pixelH = Math.max(1, Math.round(H * dpr));
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const m = computePanelTextMetrics(layout);
  const fontFamily = '"Inter", "Inter Variable", sans-serif';

  // 1. Eyebrow
  ctx.font = `500 ${m.eyebrowSize}px ${fontFamily}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  drawTrackedText(ctx, PANEL_COPY.eyebrow, m.padX, m.eyebrowY, m.eyebrowTracking);

  // 2. Headline ("Designed / in glass.") with #dcdce0 -> #bdbdc3 vertical gradient
  ctx.font = `500 ${m.headlineSize}px ${fontFamily}`;
  ctx.textBaseline = 'top';
  const totalHeadlineH = m.headlineLineHeight * 2;
  const grad = ctx.createLinearGradient(0, m.headlineY, 0, m.headlineY + totalHeadlineH);
  grad.addColorStop(0, '#dcdce0');
  grad.addColorStop(1, '#bdbdc3');
  ctx.fillStyle = grad;

  PANEL_COPY.headlineLines.forEach((line, idx) => {
    drawTrackedText(
      ctx,
      line,
      m.headlineX,
      m.headlineY + idx * m.headlineLineHeight,
      m.headlineTracking
    );
  });

  // 3. Subheadline
  ctx.font = `400 ${m.subSize}px ${fontFamily}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.textBaseline = 'top';
  const subLines = isPhone
    ? wrapTextLines(ctx, PANEL_COPY.subTextFull, W - m.padX * 2)
    : [...PANEL_COPY.subLinesDesktop];

  subLines.forEach((line, idx) => {
    ctx.fillText(line, m.subX, m.subY + idx * m.subLineHeight);
  });

  // 4. Primary pill button ("Open studio")
  const isPillHovered = hoveredTarget === 'open-studio';
  drawRoundedRectPath(ctx, m.pillX, m.ctaY, m.pillW, m.pillH, m.pillRadius);
  ctx.fillStyle = isPillHovered ? '#36d67e' : '#ececf0';
  ctx.fill();

  ctx.font = `500 ${m.pillFontSize}px ${fontFamily}`;
  ctx.fillStyle = '#070709';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(PANEL_COPY.ctaPrimary, m.pillX + m.pillW * 0.5, m.ctaY + m.pillH * 0.5 + 0.5);

  // 5. Secondary link ("Read paper →")
  const isPaperHovered = hoveredTarget === 'read-paper';
  ctx.font = `500 ${m.paperFontSize}px ${fontFamily}`;
  ctx.fillStyle = isPaperHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.84)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(PANEL_COPY.ctaSecondary, m.paperX, m.paperY + 0.5);

  if (isPaperHovered) {
    const paperW = ctx.measureText(PANEL_COPY.ctaSecondary).width;
    const underlineY = m.paperY + m.paperFontSize * 0.55;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = Math.max(1, 1.2 * layout.scaleS);
    ctx.beginPath();
    ctx.moveTo(m.paperX, underlineY);
    ctx.lineTo(m.paperX + paperW, underlineY);
    ctx.stroke();
  }

  // 6. Footer labels ("© Facet Lab" / "KHR_materials_dispersion")
  ctx.font = `400 ${m.footerSize}px ${fontFamily}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText(PANEL_COPY.footerLeft, m.padX, m.footerY);

  ctx.textAlign = 'right';
  ctx.fillText(PANEL_COPY.footerRight, W - m.padX, m.footerY);

  ctx.restore();
}

/**
 * Renders the Nav Slab's printed brand, links, and Sign in onto a high-DPI 2D canvas.
 */
export function drawNavCanvas(
  canvas: HTMLCanvasElement,
  layout: LayoutMetrics,
  dpr: number,
  hoveredTarget: InteractiveTargetId
): void {
  const { blockWidth: W, navHeight: H } = layout;
  const pixelW = Math.max(1, Math.round(W * dpr));
  const pixelH = Math.max(1, Math.round(H * dpr));
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const m = computeNavTextMetrics(layout);
  const cy = H * 0.5;
  const fontFamily = '"Inter", "Inter Variable", sans-serif';

  // Square geometric mark
  const markX = m.padX;
  const markY = cy - m.markSize * 0.5;
  drawRoundedRectPath(ctx, markX, markY, m.markSize, m.markSize, m.markRadius);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Subtle internal facet cut on the mark
  ctx.beginPath();
  ctx.moveTo(markX + m.markSize * 0.25, markY + m.markSize * 0.78);
  ctx.lineTo(markX + m.markSize * 0.78, markY + m.markSize * 0.22);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Brand wordmark "Facet"
  ctx.font = `550 ${m.brandSize}px ${fontFamily}`;
  ctx.fillStyle = '#f3f3f6';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Facet', m.brandX, cy + 0.5);

  // Center links: "Studio · Materials · Pricing"
  if (!m.compact) {
    const items: Array<{ label: string; target?: InteractiveTargetId }> = [
      { label: 'Studio', target: 'nav-studio' },
      { label: '·' },
      { label: 'Materials', target: 'nav-materials' },
      { label: '·' },
      { label: 'Pricing', target: 'nav-pricing' },
    ];
    ctx.font = `450 ${m.linkSize}px ${fontFamily}`;
    const widths = items.map((it) => ctx.measureText(it.label).width);
    const totalW =
      widths.reduce((acc, w) => acc + w, 0) + m.centerGap * (items.length - 1);
    let cursor = W * 0.5 - totalW * 0.5;
    items.forEach((it, i) => {
      const isHover = it.target && hoveredTarget === it.target;
      ctx.fillStyle =
        it.label === '·'
          ? 'rgba(255, 255, 255, 0.32)'
          : isHover
          ? '#ffffff'
          : 'rgba(255, 255, 255, 0.60)';
      ctx.fillText(it.label, cursor, cy + 0.5);
      cursor += widths[i] + m.centerGap;
    });
  }

  // Right link: "Sign in"
  ctx.font = `450 ${m.linkSize}px ${fontFamily}`;
  ctx.textAlign = 'right';
  ctx.fillStyle =
    hoveredTarget === 'nav-signin' ? '#ffffff' : 'rgba(255, 255, 255, 0.68)';
  ctx.fillText('Sign in', W - m.padX, cy + 0.5);

  ctx.restore();
}

/**
 * Renders the "← Back" label centered at (.219 W, .238 H) onto the sliver canvas.
 */
export function drawBackSliverCanvas(
  canvas: HTMLCanvasElement,
  viewportW: number,
  viewportH: number,
  dpr: number,
  hovered: boolean
): { boxMinX: number; boxMaxX: number; boxMinY: number; boxMaxY: number } {
  const isPhone = viewportW < 640;
  // Sliver bounds in viewport pixels
  const pts = isPhone
    ? [
        { x: 0.06 * viewportW, y: 0.11 * viewportH },
        { x: 0.34 * viewportW, y: 0.06 * viewportH },
        { x: 0.4 * viewportW, y: 0.15 * viewportH },
        { x: 0.07 * viewportW, y: 0.14 * viewportH },
      ]
    : [
        { x: 0.147 * viewportW, y: 0.243 * viewportH },
        { x: 0.252 * viewportW, y: 0.169 * viewportH },
        { x: 0.287 * viewportW, y: 0.277 * viewportH },
        { x: 0.151 * viewportW, y: 0.258 * viewportH },
      ];
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));

  const texW = Math.max(120, Math.ceil(maxX - minX));
  const texH = Math.max(60, Math.ceil(maxY - minY));

  const pixelW = Math.round(texW * dpr);
  const pixelH = Math.round(texH * dpr);
  if (canvas.width !== pixelW || canvas.height !== pixelH) {
    canvas.width = pixelW;
    canvas.height = pixelH;
  }

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, texW, texH);

    const fontSize = viewportW < 768 ? 12.5 : 0.0066 * viewportW;
    ctx.font = `500 ${fontSize}px "Inter", "Inter Variable", sans-serif`;
    ctx.fillStyle = hovered ? '#b9abff' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const cx = (isPhone ? 0.22 : 0.219) * viewportW - minX;
    const cy = (isPhone ? 0.115 : 0.238) * viewportH - minY;
    ctx.fillText('← Back', cx, cy);
    ctx.restore();
  }

  return { boxMinX: minX, boxMaxX: maxX, boxMinY: minY, boxMaxY: maxY };
}
