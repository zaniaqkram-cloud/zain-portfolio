export type ResumeContactKind =
  | "email"
  | "phone"
  | "linkedin"
  | "portfolio"
  | "location";

export interface ResumeContact {
  kind: ResumeContactKind;
  value: string;
  href?: string;
  external?: boolean;
}

export interface ResumeExperience {
  company: string;
  role: string;
  context: string;
  bullets: string[];
}

export interface ResumeSkillGroup {
  label: string;
  items: string[];
}

export interface ResumeEducation {
  degree: string;
  institution: string;
  coursework: string[];
}

export interface ResumeHighlight {
  title: string;
  description: string;
}

export interface ResumeData {
  name: string;
  title: string;
  contacts: ResumeContact[];
  profile: string;
  experience: ResumeExperience[];
  skills: ResumeSkillGroup[];
  education: ResumeEducation;
  certifications: string[];
  beyondTheBrief: ResumeHighlight[];
}

export const resumeData: ResumeData = {
  name: "ZAIN AKRAM",
  title: "Visual Designer & Brand Strategist",
  contacts: [
    {
      kind: "email",
      value: "zaniaqkram@gmail.com",
      href: "mailto:zaniaqkram@gmail.com",
    },
    {
      kind: "phone",
      value: "+92 318-3508841",
      href: "tel:+923183508841",
    },
    {
      kind: "linkedin",
      value: "linkedin.com/in/zain-uiuxdesigner",
      href: "https://www.linkedin.com/in/zain-uiuxdesigner/",
      external: true,
    },
    {
      kind: "portfolio",
      value: "zain-portfolio-lovat.vercel.app",
      href: "https://zain-portfolio-lovat.vercel.app",
      external: true,
    },
    {
      kind: "location",
      value: "Lahore, Punjab",
    },
  ],
  profile:
    "Creative leader and brand strategist with 3+ years of experience directing visual design across agency, startup, and in-house environments. Proven track record of building brand systems from zero, leading multi-format campaigns, and delivering commercially effective creative for premium product launches and international business development. Combines sharp aesthetic instincts with strategic thinking to ensure every design decision serves a clear business outcome.",
  experience: [
    {
      company: "Technovate Global",
      role: "Graphic Designer",
      context: "B2B technology company serving international markets",
      bullets: [
        "Spearheaded the design of investor-grade pitch decks that translated complex technical narratives into compelling visual stories, directly supporting high-value business development and partner acquisition.",
        "Architected and delivered a complete partner program suite — decks, print collateral, branded templates, and proposal systems — enabling consistent brand representation across global markets.",
        "Directed social media and campaign visual strategy, establishing a cohesive content system reinforcing the company's positioning as an emerging technology leader.",
        "Oversaw editorial design and publication production for branded books and long-form articles, bringing publication-grade precision to internal and external communications.",
        "Produced high-impact project proposals combining structured data presentation with strategic visual language to drive client acquisition outcomes.",
      ],
    },
    {
      company: "Fusion Engineering (Pvt.) Ltd",
      role: "Visual Designer - Creative Lead",
      context: "Engineering and product company — EV brand division",
      bullets: [
        "Led end-to-end creative direction for ZEEHO Electric Scooter's Pakistan launch — a global premium EV brand — owning the complete visual identity from concept through showroom environment and campaign execution.",
        "Directed showroom branding and environmental design including large-format wall graphics, signage, interior display systems, and launch event collateral positioning the brand as internationally premium.",
        "Built a comprehensive visual system across digital and physical touchpoints — product creatives, campaign key visuals, social media templates, and print collateral — ensuring total brand consistency at scale.",
        "Directed product photography and post-production, applying advanced compositing and lighting techniques to achieve commercial-grade visual standards competing with international EV brand benchmarks.",
        "Integrated AI-assisted design workflows (Adobe Firefly, Midjourney) into ideation phases, significantly accelerating creative output without compromising quality or depth.",
      ],
    },
    {
      company: "Lark Creatives",
      role: "Graphic Designer",
      context: "Creative agency — multi-industry client portfolio",
      bullets: [
        "Managed creative output for a diverse portfolio of clients across multiple industries, delivering brand-aligned visual assets across social media, print, digital advertising, and campaign formats.",
        "Established scalable design systems and asset libraries that standardised production workflows, reduced turnaround times, and maintained cross-platform brand consistency across accounts.",
        "Delivered UI elements, campaign visuals, and print designs consistently under tight deadlines, demonstrating strong project management and creative adaptability.",
      ],
    },
  ],
  skills: [
    {
      label: "Creative Leadership",
      items: [
        "Brand Direction",
        "Campaign Strategy",
        "Creative Briefing",
        "Stakeholder Presentation",
        "Cross-functional Collaboration",
      ],
    },
    {
      label: "Design & Production",
      items: [
        "Adobe Photoshop",
        "Illustrator",
        "Lightroom",
        "Figma",
        "Adobe XD",
        "CapCut",
        "Canva",
        "PowerPoint",
      ],
    },
    {
      label: "Core Competencies",
      items: [
        "Brand Identity Systems",
        "Visual Strategy",
        "Campaign Design",
        "Social Media Design",
        "Pitch Deck Design",
        "Editorial & Print",
        "Showroom & Environmental Branding",
      ],
    },
    {
      label: "UI/UX",
      items: [
        "User Research",
        "Information Architecture",
        "Wireframing",
        "Prototyping",
        "Interaction Design",
        "Design Systems",
      ],
    },
    {
      label: "Emerging Tools",
      items: [
        "Higgsfield",
        "Midjourney",
        "Claude AI",
        "prompt-driven ideation and generative visual concepting",
      ],
    },
  ],
  education: {
    degree: "Bachelor of Software Engineering",
    institution: "COMSATS University Islamabad",
    coursework: [
      "Human-Computer Interaction",
      "Visual Design",
      "Mobile App Design",
      "Software Development",
    ],
  },
  certifications: [
    "Google UX Design Certificate — Coursera",
    "Adobe Lightroom Mastery — Udemy (2024)",
    "Internship Certificate — Lark Creatives (2024)",
  ],
  beyondTheBrief: [
    {
      title: "Creative Competitions",
      description:
        "Active participant in design hackathons — thrives under pressure, treats constraints as strategic fuel for stronger ideas.",
    },
    {
      title: "Industry Curiosity",
      description:
        "Continuously studies emerging design trends, AI-driven creative tools, and visual storytelling across global markets.",
    },
    {
      title: "Design Philosophy",
      description:
        "Great design is never decoration — it is the point where strategy becomes visible.",
    },
  ],
};
