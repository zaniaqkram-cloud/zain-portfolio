import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Printer,
} from "lucide-react";
import {
  resumeData,
  type ResumeContactKind,
} from "../data/resumeData";

interface ResumePageProps {
  onBack: () => void;
}

const CV_HREF = "/Zain-Akram-CV.pdf";
const CV_FILENAME = "Zain-Akram-CV.pdf";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2 focus-visible:ring-offset-bg";

function ContactIcon({ kind }: { kind: ResumeContactKind }) {
  const className = "h-3.5 w-3.5 shrink-0 text-orange-400";

  if (kind === "email") return <Mail aria-hidden="true" className={className} />;
  if (kind === "phone") return <Phone aria-hidden="true" className={className} />;
  if (kind === "location") return <MapPin aria-hidden="true" className={className} />;
  return <ExternalLink aria-hidden="true" className={className} />;
}

interface ResumeSectionProps {
  id: string;
  index: string;
  title: string;
  children: ReactNode;
}

function ResumeSection({ id, index, title, children }: ResumeSectionProps) {
  const headingId = `${id}-heading`;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="border-t border-stroke/70 py-10 md:py-12"
    >
      <div className="mb-7 flex items-center gap-3">
        <span
          aria-hidden="true"
          className="pointer-events-none font-display text-xl italic accent-gradient-text"
        >
          {index}
        </span>
        <h2
          id={headingId}
          className="text-xs font-medium uppercase tracking-[0.3em] text-text-primary"
        >
          {title}
        </h2>
        <span
          aria-hidden="true"
          className="pointer-events-none h-px flex-1 bg-stroke/70"
        />
      </div>
      {children}
    </section>
  );
}

function BackButton({
  onBack,
  className = "",
}: {
  onBack: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onBack}
      className={`group inline-flex min-h-[44px] items-center gap-2 rounded-full border border-stroke bg-surface/40 px-4 py-2 text-xs text-muted transition-colors duration-200 hover:border-orange-500/40 hover:text-text-primary ${FOCUS_RING} ${className}`}
    >
      <ArrowLeft
        aria-hidden="true"
        className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
      />
      <span>Back to portfolio</span>
    </button>
  );
}

export default function ResumePage({ onBack }: ResumePageProps) {
  const reduceMotion = useReducedMotion() === true;

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reduceMotion
          ? { duration: 0 }
          : { duration: 0.35, ease: [0.25, 0.1, 0.25, 1] as const }
      }
      className="resume-page relative min-h-screen overflow-hidden bg-black pb-16 pt-28 text-text-primary md:pb-24 md:pt-32"
    >
      {/* Decorative warm glows — never intercept pointer events. */}
      <div
        aria-hidden="true"
        className="resume-decor pointer-events-none absolute -top-48 left-1/2 h-[480px] w-[820px] max-w-none -translate-x-1/2 rounded-full bg-red-900/20 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="resume-decor pointer-events-none absolute right-[-12%] top-64 h-64 w-64 rounded-full bg-orange-500/10 blur-[90px]"
      />

      <div className="relative z-10 mx-auto w-full max-w-[1000px] px-4 sm:px-6 md:px-10">
        <div className="no-print mb-8 flex items-center justify-between gap-4">
          <BackButton onBack={onBack} />
          <span className="hidden text-[11px] uppercase tracking-[0.3em] text-muted sm:inline">
            Zain Akram · CV
          </span>
        </div>

        <header className="pb-10 md:pb-12">
          <div className="mb-5 flex items-center gap-3">
            <span
              aria-hidden="true"
              className="pointer-events-none h-px w-8 bg-gradient-to-r from-red-900 via-red-500 to-orange-500"
            />
            <span className="resume-eyebrow text-xs uppercase tracking-[0.3em] text-muted">
              Curriculum Vitae
            </span>
          </div>

          <h1 className="mb-3 text-[2.75rem] font-body font-light leading-[0.95] tracking-tight text-text-primary sm:text-6xl md:text-7xl">
            ZAIN <span className="font-display font-normal italic">AKRAM</span>
          </h1>
          <p className="text-base font-light text-grey-100 md:text-lg">
            {resumeData.title}
          </p>

          <ul className="mt-7 flex flex-wrap gap-2.5">
            {resumeData.contacts.map((contact) => {
              const pillClass =
                "inline-flex max-w-full items-center gap-2 rounded-full border border-stroke bg-surface/40 px-3.5 py-2.5 text-xs text-grey-100 transition-colors duration-200";
              const content = (
                <>
                  <ContactIcon kind={contact.kind} />
                  <span className="break-all">{contact.value}</span>
                </>
              );

              return (
                <li key={contact.kind} className="min-w-0">
                  {contact.href ? (
                    <a
                      href={contact.href}
                      {...(contact.external
                        ? { target: "_blank", rel: "noopener noreferrer" }
                        : {})}
                      className={`${pillClass} hover:border-orange-500/40 hover:text-text-primary ${FOCUS_RING}`}
                    >
                      {content}
                    </a>
                  ) : (
                    <span className={pillClass}>{content}</span>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="no-print mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <a
              href={CV_HREF}
              download={CV_FILENAME}
              aria-label="Download Zain Akram's CV as PDF"
              className={`group relative inline-flex min-h-[48px] items-center justify-center rounded-full p-[1.5px] transition-transform duration-300 hover:scale-[1.02] ${FOCUS_RING}`}
            >
              <span
                aria-hidden="true"
                className="accent-gradient pointer-events-none absolute inset-0 rounded-full"
              />
              <span className="relative inline-flex min-h-[45px] items-center justify-center gap-2 rounded-full bg-bg px-6 text-sm font-medium text-text-primary transition-colors duration-300 group-hover:bg-surface">
                <Download
                  aria-hidden="true"
                  className="h-4 w-4 text-orange-400"
                />
                <span>Download CV</span>
              </span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-stroke bg-surface/40 px-6 text-sm text-grey-100 transition-colors duration-200 hover:border-orange-500/40 hover:text-text-primary ${FOCUS_RING}`}
            >
              <Printer aria-hidden="true" className="h-4 w-4 text-orange-400" />
              <span>Print / Save PDF</span>
            </button>
          </div>
        </header>

        <main>
          <ResumeSection id="profile" index="01" title="Profile">
            <p className="max-w-3xl text-sm leading-relaxed text-grey-100 md:text-base md:leading-[1.8]">
              {resumeData.profile}
            </p>
          </ResumeSection>

          <ResumeSection id="experience" index="02" title="Work Experience">
            <div className="space-y-9 md:space-y-10">
              {resumeData.experience.map((entry) => (
                <article
                  key={`${entry.company}-${entry.role}`}
                  className="resume-entry grid grid-cols-1 gap-4 md:grid-cols-12 md:gap-8"
                >
                  <div className="md:col-span-4">
                    <h3 className="text-lg font-medium text-text-primary md:text-xl">
                      {entry.company}
                    </h3>
                    <p className="mt-1 text-sm text-orange-300">{entry.role}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">
                      {entry.context}
                    </p>
                  </div>

                  <ul className="space-y-3 md:col-span-8">
                    {entry.bullets.map((bullet, index) => (
                      <li
                        key={index}
                        className="relative pl-5 text-sm leading-relaxed text-grey-100"
                      >
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-0 top-[0.6em] h-1.5 w-1.5 rounded-full bg-orange-500"
                        />
                        {bullet}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </ResumeSection>

          <ResumeSection id="skills" index="03" title="Skills">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {resumeData.skills.map((group, index) => (
                <div
                  key={group.label}
                  className={`resume-card rounded-2xl border border-stroke bg-surface/30 p-5 md:p-6 ${
                    index === resumeData.skills.length - 1 &&
                    resumeData.skills.length % 2 === 1
                      ? "sm:col-span-2"
                      : ""
                  }`}
                >
                  <h3 className="mb-3 text-sm font-medium text-text-primary">
                    {group.label}
                  </h3>
                  <ul className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5 text-xs leading-relaxed text-grey-100 md:text-[13px]">
                    {group.items.map((item, itemIndex) => (
                      <li
                        key={item}
                        className="inline-flex items-baseline gap-2"
                      >
                        <span>{item}</span>
                        {itemIndex < group.items.length - 1 && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none text-muted"
                          >
                            ·
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </ResumeSection>

          <ResumeSection id="education" index="04" title="Education">
            <div className="resume-card rounded-2xl border border-stroke bg-surface/30 p-5 md:p-6">
              <h3 className="text-lg font-medium text-text-primary md:text-xl">
                {resumeData.education.degree}
              </h3>
              <p className="mt-1 text-sm text-orange-300">
                {resumeData.education.institution}
              </p>
              <p className="mt-4 text-xs leading-relaxed text-grey-100 md:text-[13px]">
                <span className="text-muted">Relevant Coursework: </span>
                {resumeData.education.coursework.join(", ")}
              </p>
            </div>
          </ResumeSection>

          <ResumeSection
            id="certifications"
            index="05"
            title="Certifications"
          >
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {resumeData.certifications.map((certification, index) => (
                <li
                  key={certification}
                  className="resume-card flex items-start gap-3 rounded-2xl border border-stroke bg-surface/30 p-4"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none mt-0.5 font-display text-lg italic accent-gradient-text"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="text-sm leading-relaxed text-grey-100">
                    {certification}
                  </span>
                </li>
              ))}
            </ul>
          </ResumeSection>

          <ResumeSection id="beyond" index="06" title="Beyond the Brief">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {resumeData.beyondTheBrief.map((item, index) => (
                <div
                  key={item.title}
                  className="resume-card rounded-2xl border border-stroke bg-surface/30 p-5 md:p-6"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none mb-3 block font-display text-2xl italic accent-gradient-text"
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h3 className="mb-2 text-sm font-medium text-text-primary">
                    {item.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-grey-100 md:text-[13px]">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </ResumeSection>
        </main>

        <footer className="no-print mt-12 flex flex-col items-center justify-between gap-4 border-t border-stroke/70 pt-8 sm:flex-row">
          <p className="text-xs text-muted">
            Zain Akram — Visual Designer &amp; Brand Strategist
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={CV_HREF}
              download={CV_FILENAME}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border border-stroke bg-surface/40 px-4 py-2 text-xs text-grey-100 transition-colors duration-200 hover:border-orange-500/40 hover:text-text-primary ${FOCUS_RING}`}
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5 text-orange-400" />
              <span>Download CV</span>
            </a>
            <BackButton onBack={onBack} />
          </div>
        </footer>
      </div>
    </motion.div>
  );
}
