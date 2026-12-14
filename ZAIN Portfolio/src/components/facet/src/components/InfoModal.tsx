import { useEffect } from 'react';
import { X } from 'lucide-react';

export type ModalSection = 'studio' | 'materials' | 'pricing' | 'signin' | null;

interface InfoModalProps {
  section: ModalSection;
  onClose: () => void;
}

const SECTION_CONTENT: Record<
  Exclude<ModalSection, null>,
  { title: string; lead: string; rows: Array<{ label: string; detail: string }> }
> = {
  studio: {
    title: 'Facet Studio',
    lead: 'Interactive WebGL shader authoring with live thin-film iridescence, Abbe dispersion, and glTF 2.0 material export.',
    rows: [
      { label: 'Shader Graph', detail: 'Physically based Clearcoat, Iridescence, and Dispersion nodes' },
      { label: 'Live Viewport', detail: 'ACES filmic tone mapping with PMREM studio lighting' },
      { label: 'Export Target', detail: 'KHR_materials_dispersion · KHR_materials_iridescence' },
    ],
  },
  materials: {
    title: 'Material Library',
    lead: 'Curated smoked, dichroic, and borosilicate presets calibrated for real-time rasterization.',
    rows: [
      { label: 'Smoked Charcoal', detail: 'IOR 1.52 · Roughness 0.36 · Clearcoat 0.70' },
      { label: 'Dichroic Oxide', detail: 'Iridescence IOR 1.30 · Thickness 250–650 nm' },
      { label: 'Crown Optical', detail: 'Abbe Number 58.6 · Transmission 0.94' },
    ],
  },
  pricing: {
    title: 'Studio Plans',
    lead: 'Author in the browser free; upgrade for team shader libraries and headless render exports.',
    rows: [
      { label: 'Solo', detail: '$0 / month — Full browser studio & glTF export' },
      { label: 'Lab', detail: '$28 / month — Shared material vaults & custom HDRIs' },
      { label: 'Enterprise', detail: 'Custom — Self-hosted PBR runtime & SDK licensing' },
    ],
  },
  signin: {
    title: 'Sign in to Facet',
    lead: 'Access your saved material graphs, custom environment maps, and studio workspaces.',
    rows: [
      { label: 'Workspace', detail: 'Facet Lab Cloud Sync (coming soon in preview)' },
      { label: 'Local Session', detail: 'All browser presets active without an account' },
    ],
  },
};

export function InfoModal({ section, onClose }: InfoModalProps) {
  useEffect(() => {
    if (!section) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [section, onClose]);

  if (!section) return null;
  const content = SECTION_CONTENT[section];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="facet-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-[#111115] border border-white/15 p-6 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="facet-modal-title" className="text-lg font-semibold tracking-tight">
            {content.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-white/60 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-2.5 text-sm leading-relaxed text-white/65">{content.lead}</p>

        <div className="mt-5 divide-y divide-white/10 border-t border-b border-white/10">
          {content.rows.map((r) => (
            <div key={r.label} className="py-3 flex items-baseline justify-between gap-4 text-xs">
              <span className="font-medium text-white">{r.label}</span>
              <span className="text-right text-white/60">{r.detail}</span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md bg-[#ececf0] hover:bg-[#36d67e] text-[#070709] text-xs font-medium cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
