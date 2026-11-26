import { Fragment, useState } from 'react';
import { FieldGroup, type Config } from '@puckeditor/core';

type HeroProps = {
  eyebrow: string;
  title: string;
  description: string;
  buttonLabel: string;
  buttonUrl: string;
};

type TextProps = {
  eyebrow: string;
  title: string;
  body: string;
};

type FeatureGridProps = {
  title: string;
  itemOneTitle: string;
  itemOneBody: string;
  itemTwoTitle: string;
  itemTwoBody: string;
  itemThreeTitle: string;
  itemThreeBody: string;
};

type CallToActionProps = {
  title: string;
  body: string;
  buttonLabel: string;
  buttonUrl: string;
};

type ContactProps = {
  title: string;
  email: string;
  phone: string;
  location: string;
};

function NavigationWidget(props: any) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className={`avio-site-navigation avio-site-navigation--${props.variant || 'minimal'} ${props.sticky ? 'is-sticky' : ''}`} style={{ background: props.background || '#ffffff', color: props.textColor || '#172438' }}>
      <div className="avio-site-navigation__inner">
        <a href={props.logoUrl || '/'} className="avio-site-navigation__brand">{props.brand || 'Your brand'}</a>
        <button type="button" className="avio-site-navigation__toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}><span /><span /><span /></button>
        <nav className={menuOpen ? 'is-open' : ''} aria-label="Main navigation">
          {(props.links || []).map((item: { label: string; url: string }, index: number) => <a key={index} href={item.url || '#'} onClick={() => setMenuOpen(false)}>{item.label}</a>)}
          {props.buttonLabel && <a className="avio-site-navigation__cta" href={props.buttonUrl || '#contact'} onClick={() => setMenuOpen(false)}>{props.buttonLabel}</a>}
        </nav>
      </div>
    </header>
  );
}

function FooterWidget(props: any) {
  return (
    <footer className={`avio-site-footer avio-site-footer--${props.variant || 'minimal'}`} style={{ background: props.background || '#101827', color: props.textColor || '#ffffff' }}>
      <div className="avio-site-footer__inner">
        <div className="avio-site-footer__intro"><strong>{props.brand || 'Your brand'}</strong><p>{props.description}</p></div>
        <div className="avio-site-footer__links">{(props.links || []).map((item: { label: string; url: string }, index: number) => <a key={index} href={item.url || '#'}>{item.label}</a>)}</div>
      </div>
      <div className="avio-site-footer__bottom">{props.copyright || '© Your business. All rights reserved.'}</div>
    </footer>
  );
}

const colorField = (label: string) => ({
  type: 'custom' as const,
  label,
  render: ({ name, value, onChange }: { name: string; value: unknown; onChange: (nextValue: string) => void }) => {
    const textValue = typeof value === 'string' ? value : '';
    const pickerValue = /^#[0-9a-fA-F]{6}$/.test(textValue) ? textValue : '#ffffff';
    return (
      <label className="avio-color-field">
        <span>{label}</span>
        <div className="avio-color-field__controls">
          <input aria-label={label + ' picker'} type="color" value={pickerValue} onChange={(event) => onChange(event.currentTarget.value)} />
          <input id={name + '-text'} type="text" value={textValue} placeholder="#ffffff or CSS colour" onChange={(event) => onChange(event.currentTarget.value)} />
        </div>
      </label>
    );
  },
});

export const websitePuckConfig: Config = {
  root: {
    fields: {
      pageTitle: { type: 'text', label: 'Page title' },
      seoDescription: { type: 'textarea', label: 'SEO description' },
      pageBackground: colorField('Page background'),
      pageTextColor: colorField('Default text colour'),
      pageLinkColor: colorField('Link colour'),
      pageFont: { type: 'select', label: 'Typography', options: [{ label: 'Modern sans', value: 'Inter, ui-sans-serif, system-ui, sans-serif' }, { label: 'Classic sans', value: 'Arial, Helvetica, sans-serif' }, { label: 'Editorial serif', value: 'Georgia, serif' }] },
      pageContentWidth: { type: 'select', label: 'Content width', options: [{ label: 'Full width', value: '100%' }, { label: 'Wide', value: '1440px' }, { label: 'Standard', value: '1200px' }, { label: 'Narrow', value: '960px' }] },
    },
    defaultProps: {
      pageTitle: 'Home',
      seoDescription: 'Welcome to our website.',
      pageBackground: '#ffffff',
      pageTextColor: '#1e293b',
      pageLinkColor: '#e65a25',
      pageFont: 'Inter, ui-sans-serif, system-ui, sans-serif',
      pageContentWidth: '100%',
    },
    renderFields: ({ fields }: { fields: Record<string, React.ReactNode> }) => (
      <>
        <FieldGroup label="Page information">{fields.pageTitle}{fields.seoDescription}</FieldGroup>
        <FieldGroup label="Global design">{fields.pageBackground}{fields.pageTextColor}{fields.pageLinkColor}{fields.pageFont}{fields.pageContentWidth}</FieldGroup>
      </>
    ),
    render: ({ children, pageBackground, pageTextColor, pageLinkColor, pageFont, pageContentWidth }: any) => (
      <div className="avio-page-root" style={{ backgroundColor: pageBackground || '#fff', color: pageTextColor || '#1e293b', fontFamily: pageFont || 'Inter, ui-sans-serif, system-ui, sans-serif', ['--avio-link-color' as any]: pageLinkColor || '#e65a25' }}>
        <main className="avio-page-root__content" style={{ maxWidth: pageContentWidth || '100%', marginInline: 'auto' }}>{children}</main>
      </div>
    ),
  },
  categories: {
    sections: {
      title: 'Sections',
      components: ['HeroSection', 'TextSection', 'FeatureGrid', 'StatsBar', 'Testimonials', 'FaqSection', 'PricingTable', 'ContactSection', 'CallToAction'],
      defaultExpanded: true,
    },
    content: {
      title: 'Content elements',
      components: ['Heading', 'Paragraph', 'Button', 'Image', 'ImageGallery', 'IconList', 'ProgressBar', 'VideoEmbed', 'MapEmbed', 'SocialLinks'],
      defaultExpanded: true,
    },
    layout: {
      title: 'Layout & spacing',
      components: ['Container', 'Columns', 'Spacer', 'Divider'],
      defaultExpanded: false,
    },
    siteParts: {
      title: 'Site parts',
      components: ['Navigation', 'FooterSection'],
      defaultExpanded: false,
    },
  },
  components: {
    HeroSection: {
      label: 'Hero section',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow' },
        title: { type: 'textarea', label: 'Main heading' },
        description: { type: 'textarea', label: 'Supporting text' },
        buttonLabel: { type: 'text', label: 'Button label' },
        buttonUrl: { type: 'text', label: 'Button link' },
      },
      defaultProps: {
        eyebrow: 'WELCOME TO YOUR BUSINESS',
        title: 'A better space for your business.',
        description: 'Introduce your business with a clear message that helps the right people take the next step.',
        buttonLabel: 'Get in touch',
        buttonUrl: '#contact',
      } satisfies HeroProps,
      render: ({ eyebrow, title, description, buttonLabel, buttonUrl }) => (
        <section className="bg-slate-950 px-8 py-20 text-white sm:px-14 sm:py-28">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-300">{eyebrow}</p>
          <h1 className="mt-5 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">{title}</h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-300">{description}</p>
          <a href={buttonUrl || "#"} className="mt-9 inline-flex rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-950 no-underline">{buttonLabel}</a>
        </section>
      ),
    },
    TextSection: {
      label: 'Text section',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow' },
        title: { type: 'textarea', label: 'Heading' },
        body: { type: 'textarea', label: 'Body text' },
      },
      defaultProps: {
        eyebrow: 'OUR APPROACH',
        title: 'Built around what matters.',
        body: 'Explain what makes your business different. Keep the message focused on the people you serve and the value you provide.',
      } satisfies TextProps,
      render: ({ eyebrow, title, body }) => (
        <section className="mx-auto max-w-5xl px-8 py-16 sm:px-14 sm:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">{eyebrow}</p>
          <h2 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{title}</h2>
          <p className="mt-5 max-w-3xl whitespace-pre-line text-base leading-8 text-slate-600">{body}</p>
        </section>
      ),
    },
    FeatureGrid: {
      label: 'Service cards',
      fields: {
        title: { type: 'text', label: 'Section heading' },
        intro: { type: 'textarea', label: 'Intro text' },
        columns: { type: 'select', label: 'Desktop columns', options: [{ label: '2 columns', value: '2' }, { label: '3 columns', value: '3' }, { label: '4 columns', value: '4' }] },
        background: { type: 'text', label: 'Section background colour' },
        items: { type: 'array', label: 'Cards', arrayFields: { title: { type: 'text', label: 'Card title' }, body: { type: 'textarea', label: 'Card text' } }, defaultItemProps: { title: 'Thoughtful service', body: 'Describe the value this service provides.' }, getItemSummary: (item) => item.title || 'Card', min: 1, max: 12 },
      },
      defaultProps: {
        title: 'How we can help',
        intro: 'A clear overview of what you offer.',
        columns: '3',
        background: '#f8fafc',
        items: [
          { title: 'Thoughtful service', body: 'Describe your first core service and the value it creates.' },
          { title: 'Clear communication', body: 'Explain another way you make the customer experience better.' },
          { title: 'Reliable delivery', body: 'Show visitors what they can expect when they work with you.' },
        ],
      },
      render: (props: any) => {
        const cards = props.items?.length ? props.items : [
          { title: props.itemOneTitle, body: props.itemOneBody },
          { title: props.itemTwoTitle, body: props.itemTwoBody },
          { title: props.itemThreeTitle, body: props.itemThreeBody },
        ];
        return (
          <section className="avio-feature-section px-8 py-16 sm:px-14 sm:py-20" style={{ background: props.background || '#f8fafc' }}>
            <div className="mx-auto max-w-6xl">
              <h2 className="text-3xl font-semibold tracking-tight text-slate-950">{props.title}</h2>
              {props.intro && <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">{props.intro}</p>}
              <div className="avio-feature-grid mt-8 grid gap-4" style={{ '--avio-columns': props.columns || '3' } as React.CSSProperties}>
                {cards.map((item: { title: string; body: string }, index: number) => (
                  <article key={index} className="rounded-2xl border border-slate-200 bg-white p-6">
                    <h3 className="text-lg font-semibold text-slate-950">{item.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-slate-600">{item.body}</p>
                  </article>
                ))}
              </div>
            </div>
          </section>
        );
      },
    },
    CallToAction: {
      label: 'Call to action',
      fields: {
        title: { type: 'text', label: 'Heading' },
        body: { type: 'textarea', label: 'Supporting text' },
        buttonLabel: { type: 'text', label: 'Button label' },
        buttonUrl: { type: 'text', label: 'Button link' },
      },
      defaultProps: {
        title: 'Ready to take the next step?',
        body: 'Give visitors one clear action to take next.',
        buttonLabel: 'Contact us',
        buttonUrl: '#contact',
      } satisfies CallToActionProps,
      render: ({ title, body, buttonLabel, buttonUrl }) => (
        <section className="bg-slate-900 px-8 py-16 text-center text-white sm:px-14">
          <h2 className="text-3xl font-semibold tracking-tight">{title}</h2>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-slate-300">{body}</p>
          <a href={buttonUrl || "#contact"} className="mt-7 inline-flex rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-950 no-underline">{buttonLabel}</a>
        </section>
      ),
    },
    ContactSection: {
      label: 'Contact details',
      fields: {
        title: { type: 'text', label: 'Heading' },
        email: { type: 'text', label: 'Email address' },
        phone: { type: 'text', label: 'Phone number' },
        location: { type: 'text', label: 'Location' },
      },
      defaultProps: {
        title: 'Let’s start a conversation.',
        email: 'hello@example.com',
        phone: '+27 00 000 0000',
        location: 'Your city',
      } satisfies ContactProps,
      render: ({ title, email, phone, location }) => (
        <section id="contact" className="mx-auto grid max-w-5xl gap-8 px-8 py-16 sm:grid-cols-2 sm:px-14">
          <h2 className="text-3xl font-semibold tracking-tight text-slate-950">{title}</h2>
          <div className="space-y-3 text-sm text-slate-600">
            <p>{email}</p>
            <p>{phone}</p>
            <p>{location}</p>
          </div>
        </section>
      ),
    },

    Heading: {
      label: 'Heading',
      fields: { text: { type: 'textarea', label: 'Heading text' }, level: { type: 'select', label: 'HTML tag', options: [{ label: 'H1', value: 'h1' }, { label: 'H2', value: 'h2' }, { label: 'H3', value: 'h3' }, { label: 'H4', value: 'h4' }] }, align: { type: 'radio', label: 'Alignment', options: [{ label: 'Left', value: 'left' }, { label: 'Centre', value: 'center' }, { label: 'Right', value: 'right' }] }, color: { type: 'text', label: 'Text colour' } },
      defaultProps: { text: 'Your heading goes here', level: 'h2', align: 'left', color: '#0f172a' },
      render: (props) => { const Tag = props.level as 'h1' | 'h2' | 'h3' | 'h4'; return <div className="px-8 py-3 sm:px-14" style={{ textAlign: props.align as any, color: props.color }}><Tag className="text-3xl font-semibold tracking-tight">{props.text}</Tag></div>; },
    },
    Paragraph: {
      label: 'Text editor',
      fields: { text: { type: 'textarea', label: 'Text' }, align: { type: 'radio', label: 'Alignment', options: [{ label: 'Left', value: 'left' }, { label: 'Centre', value: 'center' }, { label: 'Right', value: 'right' }] }, color: { type: 'text', label: 'Text colour' } },
      defaultProps: { text: 'Write your paragraph here. Explain your offer clearly and make it easy for visitors to understand what to do next.', align: 'left', color: '#475569' },
      render: (props) => <div className="px-8 py-3 sm:px-14"><p className="whitespace-pre-line text-base leading-8" style={{ textAlign: props.align as any, color: props.color }}>{props.text}</p></div>,
    },
    Button: {
      label: 'Button',
      fields: { label: { type: 'text', label: 'Button label' }, url: { type: 'text', label: 'Link URL' }, style: { type: 'select', label: 'Style', options: [{ label: 'Solid', value: 'solid' }, { label: 'Outline', value: 'outline' }, { label: 'Text', value: 'text' }] }, align: { type: 'radio', label: 'Alignment', options: [{ label: 'Left', value: 'left' }, { label: 'Centre', value: 'center' }, { label: 'Right', value: 'right' }] } },
      defaultProps: { label: 'Learn more', url: '#', style: 'solid', align: 'left' },
      render: (props) => <div className="px-8 py-3 sm:px-14" style={{ textAlign: props.align as any }}><a href={props.url || '#'} className={`inline-flex rounded-full px-6 py-3 text-sm font-semibold no-underline ${props.style === 'outline' ? 'border border-slate-400 text-slate-900' : props.style === 'text' ? 'text-slate-900 underline underline-offset-4' : 'bg-slate-950 text-white'}`}>{props.label}</a></div>,
    },
    Image: {
      label: 'Image',
      fields: { src: { type: 'text', label: 'Image URL' }, alt: { type: 'text', label: 'Alternative text' }, caption: { type: 'text', label: 'Caption' }, width: { type: 'select', label: 'Image width', options: [{ label: 'Small', value: '50%' }, { label: 'Medium', value: '75%' }, { label: 'Full', value: '100%' }] } },
      defaultProps: { src: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=1400', alt: 'Modern workspace', caption: '', width: '100%' },
      render: (props) => <figure className="px-8 py-5 sm:px-14"><img src={props.src} alt={props.alt} loading="lazy" className="mx-auto h-auto rounded-2xl object-cover" style={{ width: props.width, maxWidth: '100%' }} />{props.caption && <figcaption className="mt-3 text-center text-xs text-slate-500">{props.caption}</figcaption>}</figure>,
    },
    Spacer: {
      label: 'Spacer',
      fields: { height: { type: 'number', label: 'Height (px)', min: 0, max: 400 } },
      defaultProps: { height: 48 },
      render: (props) => <div aria-hidden="true" style={{ height: `${props.height}px` }} />,
    },
    Divider: {
      label: 'Divider',
      fields: { width: { type: 'select', label: 'Width', options: [{ label: 'Narrow', value: '35%' }, { label: 'Half', value: '50%' }, { label: 'Full', value: '100%' }] }, color: { type: 'text', label: 'Colour' }, thickness: { type: 'number', label: 'Thickness (px)', min: 1, max: 12 } },
      defaultProps: { width: '100%', color: '#e2e8f0', thickness: 1 },
      render: (props) => <div className="px-8 py-4 sm:px-14"><hr className="mx-auto border-0" style={{ width: props.width, height: props.thickness, background: props.color }} /></div>,
    },
    StatsBar: {
      label: 'Statistics',
      fields: { items: { type: 'array', label: 'Statistics', arrayFields: { value: { type: 'text', label: 'Value' }, label: { type: 'text', label: 'Label' } }, defaultItemProps: { value: '100+', label: 'Happy clients' }, getItemSummary: (item) => item.label || 'Statistic', min: 1, max: 6 } },
      defaultProps: { items: [{ value: '10+', label: 'Years experience' }, { value: '250+', label: 'Projects delivered' }, { value: '98%', label: 'Client satisfaction' }] },
      render: (props: any) => <section className="grid grid-cols-2 gap-6 bg-slate-950 px-8 py-12 text-center text-white sm:grid-cols-3 sm:px-14">{props.items.map((item: { value: string; label: string }, index: number) => <div key={index}><p className="text-3xl font-semibold tracking-tight">{item.value}</p><p className="mt-2 text-xs text-slate-300">{item.label}</p></div>)}</section>,
    },
    Testimonials: {
      label: 'Testimonials',
      fields: { title: { type: 'text', label: 'Section heading' }, items: { type: 'array', label: 'Testimonials', arrayFields: { quote: { type: 'textarea', label: 'Quote' }, name: { type: 'text', label: 'Name' }, role: { type: 'text', label: 'Role / company' } }, defaultItemProps: { quote: 'The team made the whole process simple and delivered exactly what we needed.', name: 'Client name', role: 'Company' }, getItemSummary: (item) => item.name || 'Testimonial', min: 1, max: 9 } },
      defaultProps: { title: 'What our clients say', items: [{ quote: 'The team made the whole process simple and delivered exactly what we needed.', name: 'Client name', role: 'Company' }, { quote: 'Professional, responsive and thoughtful from start to finish.', name: 'Client name', role: 'Company' }] },
      render: (props: any) => <section className="bg-slate-50 px-8 py-16 sm:px-14"><div className="mx-auto max-w-6xl"><h2 className="text-3xl font-semibold tracking-tight text-slate-950">{props.title}</h2><div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">{props.items.map((item: { quote: string; name: string; role: string }, index: number) => <figure key={index} className="rounded-2xl border border-slate-200 bg-white p-6"><blockquote className="text-sm leading-7 text-slate-700">“{item.quote}”</blockquote><figcaption className="mt-6"><p className="text-sm font-semibold text-slate-950">{item.name}</p><p className="mt-1 text-xs text-slate-500">{item.role}</p></figcaption></figure>)}</div></div></section>,
    },
    FaqSection: {
      label: 'FAQ accordion',
      fields: { title: { type: 'text', label: 'Section heading' }, items: { type: 'array', label: 'Questions', arrayFields: { question: { type: 'text', label: 'Question' }, answer: { type: 'textarea', label: 'Answer' } }, defaultItemProps: { question: 'How does it work?', answer: 'Add a clear answer to this frequently asked question.' }, getItemSummary: (item) => item.question || 'Question', min: 1, max: 20 } },
      defaultProps: { title: 'Frequently asked questions', items: [{ question: 'How do I get started?', answer: 'Contact our team and we will guide you through the next steps.' }, { question: 'How long does a project take?', answer: 'Timing depends on the scope and requirements of your project.' }] },
      render: (props: any) => <section className="px-8 py-16 sm:px-14"><div className="mx-auto max-w-4xl"><h2 className="text-3xl font-semibold tracking-tight text-slate-950">{props.title}</h2><div className="mt-7 divide-y divide-slate-200 border-y border-slate-200">{props.items.map((item: { question: string; answer: string }, index: number) => <details key={index} className="py-5"><summary className="cursor-pointer text-sm font-semibold text-slate-900">{item.question}</summary><p className="mt-3 text-sm leading-7 text-slate-600">{item.answer}</p></details>)}</div></div></section>,
    },
    PricingTable: {
      label: 'Pricing table',
      fields: { title: { type: 'text', label: 'Section heading' }, currency: { type: 'text', label: 'Currency symbol' }, items: { type: 'array', label: 'Plans', arrayFields: { name: { type: 'text', label: 'Plan name' }, price: { type: 'text', label: 'Price' }, period: { type: 'text', label: 'Billing period' }, description: { type: 'textarea', label: 'Description' }, features: { type: 'textarea', label: 'Features (one per line)' }, buttonLabel: { type: 'text', label: 'Button label' }, buttonUrl: { type: 'text', label: 'Button link' }, featured: { type: 'radio', label: 'Featured plan', options: [{ label: 'Yes', value: true }, { label: 'No', value: false }] } }, defaultItemProps: { name: 'Standard', price: '999', period: 'once-off', description: 'A clear package for growing businesses.', features: 'Feature one\nFeature two\nFeature three', buttonLabel: 'Get started', buttonUrl: '#contact', featured: false }, getItemSummary: (item) => item.name || 'Plan', min: 1, max: 4 } },
      defaultProps: { title: 'Simple, transparent pricing', currency: 'R', items: [{ name: 'Starter', price: '999', period: 'once-off', description: 'Everything you need to get started.', features: 'Responsive website\nContact form\nBasic SEO', buttonLabel: 'Choose starter', buttonUrl: '#contact', featured: false }, { name: 'Growth', price: '2499', period: 'once-off', description: 'More room to grow your business.', features: 'Everything in Starter\nMore pages\nAnalytics setup', buttonLabel: 'Choose growth', buttonUrl: '#contact', featured: true }] },
      render: (props: any) => <section className="bg-slate-50 px-8 py-16 sm:px-14"><div className="mx-auto max-w-6xl"><h2 className="text-center text-3xl font-semibold tracking-tight text-slate-950">{props.title}</h2><div className="mt-9 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{props.items.map((item: { name: string; price: string; period: string; description: string; features: string; buttonLabel: string; buttonUrl: string; featured: boolean }, index: number) => <article key={index} className={`rounded-2xl border bg-white p-7 ${item.featured ? 'border-slate-900 shadow-lg' : 'border-slate-200'}`}><h3 className="text-lg font-semibold text-slate-950">{item.name}</h3><p className="mt-4 text-3xl font-semibold tracking-tight text-slate-950">{props.currency}{item.price}<span className="ml-1 text-xs font-normal text-slate-500">/ {item.period}</span></p><p className="mt-3 text-sm leading-6 text-slate-600">{item.description}</p><ul className="my-6 space-y-2 text-sm text-slate-700">{item.features.split('\n').filter(Boolean).map((feature: string, i: number) => <li key={i}>✓ {feature}</li>)}</ul><a href={item.buttonUrl || '#contact'} className="inline-flex w-full justify-center rounded-full bg-slate-950 px-5 py-3 text-sm font-semibold text-white no-underline">{item.buttonLabel}</a></article>)}</div></div></section>,
    },
    ImageGallery: {
      label: 'Image gallery',
      fields: { columns: { type: 'select', label: 'Columns', options: [{ label: '2 columns', value: '2' }, { label: '3 columns', value: '3' }, { label: '4 columns', value: '4' }] }, items: { type: 'array', label: 'Gallery images', arrayFields: { src: { type: 'text', label: 'Image URL' }, alt: { type: 'text', label: 'Alternative text' }, caption: { type: 'text', label: 'Caption' } }, defaultItemProps: { src: '', alt: '', caption: '' }, getItemSummary: (item) => item.caption || 'Gallery image', min: 1, max: 24 } },
      defaultProps: { columns: '3', items: [{ src: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=900', alt: 'Workspace', caption: 'Our workspace' }, { src: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=900', alt: 'Meeting space', caption: 'Collaborative spaces' }, { src: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=900', alt: 'Office interior', caption: 'Designed for focus' }] },
      render: (props: any) => <section className="avio-gallery px-8 py-10 sm:px-14"><div className="mx-auto grid max-w-6xl gap-4" style={{ gridTemplateColumns: 'repeat(' + (props.columns || 3) + ', minmax(0, 1fr))' }}>{props.items.map((item: { src: string; alt: string; caption: string }, index: number) => <figure key={index} className="overflow-hidden rounded-xl bg-slate-100"><img src={item.src} alt={item.alt} loading="lazy" className="aspect-[4/3] h-auto w-full object-cover" />{item.caption && <figcaption className="px-3 py-2 text-xs text-slate-600">{item.caption}</figcaption>}</figure>)}</div></section>,
    },
    IconList: {
      label: 'Icon / feature list',
      fields: { title: { type: 'text', label: 'Heading' }, items: { type: 'array', label: 'List items', arrayFields: { icon: { type: 'text', label: 'Icon name' }, title: { type: 'text', label: 'Title' }, body: { type: 'textarea', label: 'Description' } }, defaultItemProps: { icon: 'check', title: 'A useful feature', body: 'Explain this benefit briefly.' }, getItemSummary: (item) => item.title || 'List item', min: 1, max: 16 } },
      defaultProps: { title: 'What you can expect', items: [{ icon: 'check', title: 'Clear process', body: 'Know what happens at every stage.' }, { icon: 'shield-check', title: 'Reliable support', body: 'Get help when you need it.' }, { icon: 'sparkles', title: 'Thoughtful details', body: 'A considered experience from start to finish.' }] },
      render: (props: any) => <section className="px-8 py-12 sm:px-14"><div className="mx-auto max-w-4xl"><h2 className="text-2xl font-semibold text-slate-950">{props.title}</h2><div className="mt-6 grid gap-5 sm:grid-cols-2">{props.items.map((item: { icon: string; title: string; body: string }, index: number) => <div key={index} className="flex gap-3"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">✓</span><div><h3 className="text-sm font-semibold text-slate-950">{item.title}</h3><p className="mt-1 text-sm leading-6 text-slate-600">{item.body}</p></div></div>)}</div></div></section>,
    },
    ProgressBar: {
      label: 'Progress bar',
      fields: { title: { type: 'text', label: 'Label' }, value: { type: 'number', label: 'Progress (%)', min: 0, max: 100 }, color: { type: 'text', label: 'Bar colour' } },
      defaultProps: { title: 'Project completion', value: 75, color: '#f15a24' },
      render: (props: any) => <section className="px-8 py-5 sm:px-14"><div className="mx-auto max-w-4xl"><div className="mb-2 flex justify-between gap-4 text-sm"><span className="font-medium text-slate-800">{props.title}</span><span className="tabular-nums text-slate-500">{props.value}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: String(Math.max(0, Math.min(100, props.value || 0))) + '%', background: props.color }} /></div></div></section>,
    },
    SocialLinks: {
      label: 'Social links',
      fields: { title: { type: 'text', label: 'Accessible label' }, items: { type: 'array', label: 'Social profiles', arrayFields: { network: { type: 'text', label: 'Network name' }, url: { type: 'text', label: 'Profile URL' } }, defaultItemProps: { network: 'Instagram', url: 'https://instagram.com/' }, getItemSummary: (item) => item.network || 'Social link', min: 1, max: 12 } },
      defaultProps: { title: 'Follow us', items: [{ network: 'Instagram', url: 'https://instagram.com/' }, { network: 'Facebook', url: 'https://facebook.com/' }, { network: 'LinkedIn', url: 'https://linkedin.com/' }] },
      render: (props: any) => <nav aria-label={props.title || 'Social links'} className="flex flex-wrap items-center gap-3 px-8 py-5 sm:px-14">{props.items.map((item: { network: string; url: string }, index: number) => <a key={index} href={item.url} target="_blank" rel="noreferrer" className="rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50">{item.network}</a>)}</nav>,
    },
    MapEmbed: {
      label: 'Map embed',
      fields: { title: { type: 'text', label: 'Map title' }, embedUrl: { type: 'text', label: 'Google Maps embed URL' }, height: { type: 'number', label: 'Height (px)', min: 180, max: 800 } },
      defaultProps: { title: 'Find us', embedUrl: 'https://www.google.com/maps?q=Johannesburg&output=embed', height: 360 },
      render: (props: any) => <section className="px-8 py-8 sm:px-14"><div className="mx-auto max-w-6xl overflow-hidden rounded-2xl bg-slate-100"><iframe title={props.title} src={props.embedUrl} loading="lazy" className="w-full border-0" style={{ height: String(props.height || 360) + 'px' }} referrerPolicy="no-referrer-when-downgrade" /></div></section>,
    },
    Navigation: {
      label: 'Site navigation',
      fields: {
        brand: { type: 'text', label: 'Brand name' },
        variant: { type: 'select', label: 'Header layout', options: [{ label: 'Minimal', value: 'minimal' }, { label: 'Centered', value: 'centered' }, { label: 'Split navigation', value: 'split' }, { label: 'Transparent overlay', value: 'transparent' }, { label: 'Dark premium', value: 'dark' }, { label: 'Corporate', value: 'corporate' }, { label: 'E-commerce', value: 'ecommerce' }, { label: 'Agency', value: 'agency' }, { label: 'Compact', value: 'compact' }, { label: 'Mobile-first', value: 'mobile-first' }] },
        logoUrl: { type: 'text', label: 'Brand link' },
        links: { type: 'array', label: 'Navigation links', arrayFields: { label: { type: 'text', label: 'Link label' }, url: { type: 'text', label: 'Link URL' } }, defaultItemProps: { label: 'New page', url: '#' }, getItemSummary: (item) => item.label || 'Navigation link', min: 1, max: 8 },
        buttonLabel: { type: 'text', label: 'CTA label' },
        buttonUrl: { type: 'text', label: 'CTA link' },
        background: { type: 'text', label: 'Background colour' },
        textColor: { type: 'text', label: 'Text colour' },
        sticky: { type: 'checkbox', label: 'Sticky navigation' },
      },
      defaultProps: { brand: 'Your brand', variant: 'minimal', logoUrl: '/', links: [{ label: 'Home', url: '/' }, { label: 'Services', url: '#services' }, { label: 'About', url: '#about' }, { label: 'Contact', url: '#contact' }], buttonLabel: 'Get in touch', buttonUrl: '#contact', background: '#ffffff', textColor: '#172438', sticky: false },
      render: (props: any) => <NavigationWidget {...props} />,
    },
    FooterSection: {
      label: 'Site footer',
      fields: {
        brand: { type: 'text', label: 'Brand name' },
        variant: { type: 'select', label: 'Footer layout', options: [{ label: 'Minimal', value: 'minimal' }, { label: 'Multi-column', value: 'columns' }, { label: 'Agency', value: 'agency' }, { label: 'Contact-focused', value: 'contact' }, { label: 'Dark premium', value: 'dark' }, { label: 'E-commerce', value: 'ecommerce' }, { label: 'Social links', value: 'social' }, { label: 'Centered', value: 'centered' }, { label: 'Sitemap', value: 'sitemap' }, { label: 'Compact', value: 'compact' }] },
        description: { type: 'textarea', label: 'Description' },
        links: { type: 'array', label: 'Footer links', arrayFields: { label: { type: 'text', label: 'Link label' }, url: { type: 'text', label: 'Link URL' } }, defaultItemProps: { label: 'Privacy policy', url: '#' }, getItemSummary: (item) => item.label || 'Footer link', min: 1, max: 12 },
        copyright: { type: 'text', label: 'Copyright text' },
        background: { type: 'text', label: 'Background colour' },
        textColor: { type: 'text', label: 'Text colour' },
      },
      defaultProps: { brand: 'Your brand', variant: 'minimal', description: 'A short description of your business and what you stand for.', links: [{ label: 'Privacy policy', url: '#' }, { label: 'Terms', url: '#' }, { label: 'Contact', url: '#contact' }], copyright: '© Your business. All rights reserved.', background: '#101827', textColor: '#ffffff' },
      render: (props: any) => <FooterWidget {...props} />,
    },
    Container: {
      label: 'Container',
      fields: {
        content: { type: 'slot' },
        layout: { type: 'select', label: 'Layout', options: [{ label: 'Vertical stack', value: 'column' }, { label: 'Horizontal flex', value: 'row' }, { label: 'Grid', value: 'grid' }] },
        columns: { type: 'select', label: 'Grid columns', options: [{ label: '1 column', value: '1' }, { label: '2 columns', value: '2' }, { label: '3 columns', value: '3' }, { label: '4 columns', value: '4' }] },
        gap: { type: 'number', label: 'Gap (px)', min: 0, max: 120 },
        maxWidth: { type: 'select', label: 'Maximum width', options: [{ label: 'Full width', value: '100%' }, { label: 'Wide (1280px)', value: '1280px' }, { label: 'Standard (1080px)', value: '1080px' }, { label: 'Narrow (760px)', value: '760px' }] },
        alignment: { type: 'select', label: 'Alignment', options: [{ label: 'Start', value: 'flex-start' }, { label: 'Centre', value: 'center' }, { label: 'End', value: 'flex-end' }, { label: 'Stretch', value: 'stretch' }] },
      },
      defaultProps: { content: [], layout: 'column', columns: '2', gap: 24, maxWidth: '100%', alignment: 'stretch' },
      render: ({ content: Content, layout, columns, gap, maxWidth, alignment }: any) => (
        <section className="avio-layout-container">
          <Content
            className="avio-layout-container__content"
            style={{
              display: layout === 'grid' ? 'grid' : 'flex',
              flexDirection: layout === 'row' ? 'row' : 'column',
              gridTemplateColumns: layout === 'grid' ? 'repeat(' + (columns || 2) + ', minmax(0, 1fr))' : undefined,
              gap: Number(gap) || 0,
              alignItems: alignment || 'stretch',
              width: '100%',
              maxWidth: maxWidth || '100%',
              marginInline: 'auto',
            }}
          />
        </section>
      ),
    },
    Columns: {
      label: 'Columns',
      fields: {
        leftColumn: { type: 'slot' },
        middleColumn: { type: 'slot' },
        rightColumn: { type: 'slot' },
        columnCount: { type: 'select', label: 'Number of columns', options: [{ label: '2 columns', value: '2' }, { label: '3 columns', value: '3' }] },
        gap: { type: 'number', label: 'Column gap (px)', min: 0, max: 100 },
        verticalAlign: { type: 'select', label: 'Vertical alignment', options: [{ label: 'Top', value: 'start' }, { label: 'Centre', value: 'center' }, { label: 'Bottom', value: 'end' }, { label: 'Stretch', value: 'stretch' }] },
      },
      defaultProps: { leftColumn: [], middleColumn: [], rightColumn: [], columnCount: '2', gap: 24, verticalAlign: 'start' },
      render: ({ leftColumn: Left, middleColumn: Middle, rightColumn: Right, columnCount, gap, verticalAlign }: any) => (
        <div className="avio-columns" style={{ display: 'grid', gridTemplateColumns: 'repeat(' + (columnCount === '3' ? 3 : 2) + ', minmax(0, 1fr))', gap: Number(gap) || 0, alignItems: verticalAlign || 'start' }}>
          <div className="avio-column"><Left /></div>
          {columnCount === '3' && <div className="avio-column"><Middle /></div>}
          <div className="avio-column"><Right /></div>
        </div>
      ),
    },
    VideoEmbed: {
      label: 'Video embed',
      fields: { url: { type: 'text', label: 'YouTube / Vimeo embed URL' }, title: { type: 'text', label: 'Video title' } },
      defaultProps: { url: 'https://www.youtube.com/embed/dQw4w9WgXcQ', title: 'Business introduction video' },
      render: (props) => <section className="px-8 py-8 sm:px-14"><div className="mx-auto max-w-5xl"><div className="aspect-video overflow-hidden rounded-2xl bg-slate-100"><iframe src={props.url} title={props.title} loading="lazy" className="h-full w-full border-0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /></div></div></section>,
    },
  },
};


/**
 * Enable Puck's native inline text editing for the highest-value page content.
 * This keeps the same field data as the inspector while letting customers edit
 * headings, copy and CTA labels directly on the canvas.
 */
const inlineEditableFieldMap: Record<string, string[]> = {
  HeroSection: ['eyebrow', 'title', 'description', 'buttonLabel'],
  TextSection: ['eyebrow', 'title', 'body'],
  FeatureGrid: ['title', 'intro'],
  CallToAction: ['title', 'body', 'buttonLabel'],
  ContactSection: ['title'],
  Heading: ['text'],
  Paragraph: ['text'],
  Button: ['label'],
  Navigation: ['brand', 'buttonLabel'],
  FooterSection: ['brand', 'description', 'copyright'],
};

for (const [componentName, fieldNames] of Object.entries(inlineEditableFieldMap)) {
  const fields = (websitePuckConfig.components as any)[componentName]?.fields;
  for (const fieldName of fieldNames) {
    const field = fields?.[fieldName];
    if (field && ['text', 'textarea', 'richtext'].includes(field.type)) {
      field.contentEditable = true;
    }
  }
}

/**
 * AVIO-wide design controls. Each widget keeps its own content fields while
 * sharing consistent spacing, surface, border, and responsive visibility.
 * This is stored in the Puck document, so drafts and revisions preserve it.
 */
const avioDesignFields = {
  avioBackgroundColor: colorField('Background colour'),
  avioTextColor: colorField('Text colour'),
  avioPaddingTop: { type: 'number' as const, label: 'Top spacing (px)', min: 0, max: 240 },
  avioPaddingBottom: { type: 'number' as const, label: 'Bottom spacing (px)', min: 0, max: 240 },
  avioPaddingInline: { type: 'number' as const, label: 'Side spacing (px)', min: 0, max: 120 },
  avioBorderRadius: { type: 'number' as const, label: 'Corner radius (px)', min: 0, max: 64 },
  avioBorderColor: colorField('Border colour'),
  avioBorderWidth: { type: 'number' as const, label: 'Border width (px)', min: 0, max: 12 },
  avioAnchorId: { type: 'text' as const, label: 'HTML anchor ID' },
  avioCustomClass: { type: 'text' as const, label: 'Custom CSS class' },
  avioHideDesktop: { type: 'checkbox' as const, label: 'Hide on desktop' },
  avioHideTablet: { type: 'checkbox' as const, label: 'Hide on tablet' },
  avioHideMobile: { type: 'checkbox' as const, label: 'Hide on mobile' },
};

for (const component of Object.values(websitePuckConfig.components) as any[]) {
  const originalFields = component.fields || {};
  const originalRender = component.render;
  const contentKeys = Object.keys(originalFields);
  component.fields = { ...originalFields, ...avioDesignFields };
  component.defaultProps = {
    ...(component.defaultProps || {}),
    avioBackgroundColor: '',
    avioTextColor: '',
    avioPaddingTop: 0,
    avioPaddingBottom: 0,
    avioPaddingInline: 0,
    avioBorderRadius: 0,
    avioBorderColor: '',
    avioBorderWidth: 0,
    avioAnchorId: '',
    avioCustomClass: '',
    avioHideDesktop: false,
    avioHideTablet: false,
    avioHideMobile: false,
  };
  component.renderFields = ({ fields }: { fields: Record<string, React.ReactNode> }) => (
    <>
      <FieldGroup label="Content">
        {contentKeys.map((key) => <Fragment key={key}>{fields[key]}</Fragment>)}
      </FieldGroup>
      <FieldGroup label="Style">
        {fields.avioBackgroundColor}
        {fields.avioTextColor}
        {fields.avioPaddingTop}
        {fields.avioPaddingBottom}
        {fields.avioPaddingInline}
        {fields.avioBorderRadius}
        {fields.avioBorderColor}
        {fields.avioBorderWidth}
      </FieldGroup>
      <FieldGroup label="Advanced">
        {fields.avioAnchorId}
        {fields.avioCustomClass}
        {fields.avioHideDesktop}
        {fields.avioHideTablet}
        {fields.avioHideMobile}
      </FieldGroup>
    </>
  );
  component.render = (props: any) => {
    const {
      avioBackgroundColor, avioTextColor, avioPaddingTop, avioPaddingBottom,
      avioPaddingInline, avioBorderRadius, avioBorderColor, avioBorderWidth,
      avioAnchorId, avioCustomClass, avioHideDesktop, avioHideTablet, avioHideMobile,
      ...contentProps
    } = props;
    const classes = [
      'avio-widget-shell',
      avioHideDesktop ? 'avio-hide-desktop' : '',
      avioHideTablet ? 'avio-hide-tablet' : '',
      avioHideMobile ? 'avio-hide-mobile' : '',
      typeof avioCustomClass === 'string' ? avioCustomClass : '',
    ].filter(Boolean).join(' ');
    const style: React.CSSProperties = {
      backgroundColor: avioBackgroundColor || undefined,
      color: avioTextColor || undefined,
      paddingTop: Number(avioPaddingTop) > 0 ? Number(avioPaddingTop) : undefined,
      paddingBottom: Number(avioPaddingBottom) > 0 ? Number(avioPaddingBottom) : undefined,
      paddingLeft: Number(avioPaddingInline) > 0 ? Number(avioPaddingInline) : undefined,
      paddingRight: Number(avioPaddingInline) > 0 ? Number(avioPaddingInline) : undefined,
      borderRadius: Number(avioBorderRadius) > 0 ? Number(avioBorderRadius) : undefined,
      borderColor: avioBorderColor || undefined,
      borderWidth: Number(avioBorderWidth) > 0 ? Number(avioBorderWidth) : undefined,
      borderStyle: Number(avioBorderWidth) > 0 ? 'solid' : undefined,
    };
    return <div id={typeof avioAnchorId === 'string' && avioAnchorId ? avioAnchorId : typeof contentProps.id === 'string' ? contentProps.id : undefined} className={classes} style={style}>{originalRender(contentProps)}</div>;
  };
}

export const initialWebsiteData = {
  root: { props: {} },
  content: [
    {
      type: 'Navigation',
      props: {
        id: 'navigation-home',
        brand: 'Your brand',
        logoUrl: '/',
        links: [{ label: 'Home', url: '/' }, { label: 'Services', url: '#services-home' }, { label: 'About', url: '#intro-home' }, { label: 'Contact', url: '#contact' }],
        buttonLabel: 'Get in touch',
        buttonUrl: '#contact',
        background: '#ffffff',
        textColor: '#172438',
        sticky: false,
      },
    },
    {
      type: 'HeroSection',
      props: {
        id: 'hero-home',
        eyebrow: 'WELCOME TO YOUR BUSINESS',
        title: 'A better space for your business.',
        description: 'Thoughtful service. Clear communication. Work that moves your business forward.',
        buttonLabel: 'Get in touch',
        buttonUrl: '#contact',
      },
    },
    {
      type: 'TextSection',
      props: {
        id: 'intro-home',
        eyebrow: 'OUR APPROACH',
        title: 'Built around what matters.',
        body: 'Introduce your business, explain what makes it different and help visitors take the next step.',
      },
    },
    {
      type: 'FeatureGrid',
      props: {
        id: 'services-home',
        title: 'What we do',
        itemOneTitle: 'Service one',
        itemOneBody: 'Describe your first service.',
        itemTwoTitle: 'Service two',
        itemTwoBody: 'Describe your second service.',
        itemThreeTitle: 'Service three',
        itemThreeBody: 'Describe your third service.',
      },
    },
    {
      type: 'CallToAction',
      props: {
        id: 'cta-home',
        title: 'Ready to take the next step?',
        body: 'Give visitors one clear action to take next.',
        buttonLabel: 'Contact us',
        buttonUrl: '#contact',
      },
    },
    {
      type: 'ContactSection',
      props: {
        id: 'contact-home',
        title: 'Let’s start a conversation.',
        email: 'hello@example.com',
        phone: '+27 00 000 0000',
        location: 'Your city',
      },
    },
    {
      type: 'FooterSection',
      props: {
        id: 'footer-home',
        brand: 'Your brand',
        description: 'A short description of your business and what you stand for.',
        links: [{ label: 'Privacy policy', url: '#' }, { label: 'Terms', url: '#' }, { label: 'Contact', url: '#contact' }],
        copyright: '© Your business. All rights reserved.',
        background: '#101827',
        textColor: '#ffffff',
      },
    },

  ],
};

export const websitePageTemplates = [
  {
    id: 'service-business',
    name: 'Service business',
    description: 'A clear homepage for a company selling professional services.',
    data: {
      root: { props: {} },
      content: [
        { type: 'HeroSection', props: { id: 'tpl-service-hero', eyebrow: 'YOUR BUSINESS, MADE CLEAR', title: 'Professional service. A better experience.', description: 'Introduce your business, explain who you help and make the next step obvious.', buttonLabel: 'Request a consultation', buttonUrl: '#contact' } },
        { type: 'FeatureGrid', props: { id: 'tpl-service-offer', title: 'How we help', intro: 'Show visitors the main ways you can help them.', columns: '3', items: [{ title: 'Plan', body: 'Understand the challenge and define the right approach.' }, { title: 'Build', body: 'Deliver the work with care and clear communication.' }, { title: 'Support', body: 'Stay available as your business grows.' }] } },
        { type: 'TextSection', props: { id: 'tpl-service-about', eyebrow: 'WHY CHOOSE US', title: 'A team that takes the details seriously.', body: 'Share your story, your values and the reasons customers trust your business.' } },
        { type: 'Testimonials', props: { id: 'tpl-service-testimonials', title: 'Trusted by our clients', items: [{ quote: 'The process was clear, professional and easy from beginning to end.', name: 'Client name', role: 'Business owner' }] } },
        { type: 'FaqSection', props: { id: 'tpl-service-faq', title: 'Common questions', items: [{ question: 'How do we get started?', answer: 'Get in touch and we will arrange an initial conversation.' }, { question: 'Can the service be tailored?', answer: 'We will recommend an approach based on your requirements.' }] } },
        { type: 'CallToAction', props: { id: 'tpl-service-cta', title: 'Ready to move forward?', body: 'Tell us what you need and we will help you plan the next step.', buttonLabel: 'Contact our team', buttonUrl: '#contact' } },
        { type: 'ContactSection', props: { id: 'tpl-service-contact', title: 'Let’s talk about your project', email: 'hello@example.com', phone: '+27 00 000 0000', location: 'Your location' } },
      ],
    },
  },
  {
    id: 'creative-portfolio',
    name: 'Creative portfolio',
    description: 'A visual layout for studios, designers, photographers and makers.',
    data: {
      root: { props: {} },
      content: [
        { type: 'HeroSection', props: { id: 'tpl-portfolio-hero', eyebrow: 'INDEPENDENT CREATIVE STUDIO', title: 'Ideas made tangible.', description: 'A short introduction to your creative practice and the work you do.', buttonLabel: 'View selected work', buttonUrl: '#work', align: 'center' } },
        { type: 'TextSection', props: { id: 'tpl-portfolio-intro', eyebrow: 'THE STUDIO', title: 'Thoughtful work, made with intention.', body: 'Introduce your approach, the people behind the work and the kinds of projects you take on.', align: 'center', maxWidth: '60rem' } },
        { type: 'ImageGallery', props: { id: 'tpl-portfolio-gallery', columns: '3', items: [{ src: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=900', alt: 'Studio project', caption: 'Project one' }, { src: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=900', alt: 'Creative workspace', caption: 'Project two' }, { src: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=900', alt: 'Interior project', caption: 'Project three' }] } },
        { type: 'StatsBar', props: { id: 'tpl-portfolio-stats', items: [{ value: '08+', label: 'Years creating' }, { value: '120+', label: 'Projects completed' }, { value: '06', label: 'Creative disciplines' }] } },
        { type: 'CallToAction', props: { id: 'tpl-portfolio-cta', title: 'Have a project in mind?', body: 'Let’s make something meaningful together.', buttonLabel: 'Start a conversation', buttonUrl: '#contact' } },
        { type: 'ContactSection', props: { id: 'tpl-portfolio-contact', title: 'Get in touch', email: 'studio@example.com', phone: '+27 00 000 0000', location: 'Your location' } },
      ],
    },
  },
  {
    id: 'local-business',
    name: 'Local business',
    description: 'A welcoming homepage for restaurants, shops and local services.',
    data: {
      root: { props: {} },
      content: [
        { type: 'HeroSection', props: { id: 'tpl-local-hero', eyebrow: 'WELCOME — WE’RE GLAD YOU’RE HERE', title: 'Good people. Great service. Right around the corner.', description: 'Tell the neighbourhood what makes your business worth visiting.', buttonLabel: 'Get in touch', buttonUrl: '#contact', align: 'left' } },
        { type: 'ImageGallery', props: { id: 'tpl-local-gallery', columns: '3', items: [{ src: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=900', alt: 'Restaurant interior', caption: 'Our space' }, { src: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?w=900', alt: 'Food served fresh', caption: 'Made with care' }, { src: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=900', alt: 'Dining area', caption: 'Come visit' }] } },
        { type: 'FeatureGrid', props: { id: 'tpl-local-services', title: 'What you’ll find here', intro: 'Highlight your most popular products, services or experiences.', columns: '3', items: [{ title: 'Quality', body: 'Tell people what makes your offer special.' }, { title: 'Convenience', body: 'Explain how customers can find or order from you.' }, { title: 'Community', body: 'Show how you make customers feel welcome.' }] } },
        { type: 'FaqSection', props: { id: 'tpl-local-faq', title: 'Good to know', items: [{ question: 'Where are you located?', answer: 'Add your street address and directions here.' }, { question: 'When are you open?', answer: 'Add your current business hours here.' }] } },
        { type: 'CallToAction', props: { id: 'tpl-local-cta', title: 'We look forward to seeing you.', body: 'Reach out with a question or plan your visit.', buttonLabel: 'Contact us', buttonUrl: '#contact' } },
        { type: 'ContactSection', props: { id: 'tpl-local-contact', title: 'Find us', email: 'hello@example.com', phone: '+27 00 000 0000', location: 'Your street address, suburb and city' } },
      ],
    },
  },
];

const sitePartLinks = [
  { label: 'Home', url: '/' },
  { label: 'About', url: '#about' },
  { label: 'Services', url: '#services' },
  { label: 'Contact', url: '#contact' },
];

const sitePartFooterLinks = [
  { label: 'Privacy', url: '/privacy' },
  { label: 'Terms', url: '/terms' },
  { label: 'Contact', url: '#contact' },
];

export const websiteSitePartTemplates = [
  { id: 'header-minimal', kind: 'header', name: 'Minimal', description: 'A clean logo-left navigation with a simple call to action.', componentType: 'Navigation', variant: 'minimal', props: { brand: 'Your brand', logoUrl: '/', links: sitePartLinks, buttonLabel: 'Get in touch', buttonUrl: '#contact', background: '#ffffff', textColor: '#172438', sticky: false } },
  { id: 'header-centered', kind: 'header', name: 'Centered', description: 'Centered brand with navigation beneath for an editorial feel.', componentType: 'Navigation', variant: 'centered', props: { brand: 'YOUR BRAND', logoUrl: '/', links: sitePartLinks, buttonLabel: 'Explore', buttonUrl: '#services', background: '#ffffff', textColor: '#172438', sticky: false } },
  { id: 'header-split', kind: 'header', name: 'Split navigation', description: 'Brand on the left, navigation in the middle and CTA on the right.', componentType: 'Navigation', variant: 'split', props: { brand: 'Your brand', logoUrl: '/', links: sitePartLinks, buttonLabel: 'Book a call', buttonUrl: '#contact', background: '#f8fafc', textColor: '#172438', sticky: true } },
  { id: 'header-transparent', kind: 'header', name: 'Transparent overlay', description: 'A transparent header designed to sit over a dark hero image.', componentType: 'Navigation', variant: 'transparent', props: { brand: 'Your brand', logoUrl: '/', links: sitePartLinks, buttonLabel: 'Discover', buttonUrl: '#services', background: 'transparent', textColor: '#ffffff', sticky: false } },
  { id: 'header-dark', kind: 'header', name: 'Dark premium', description: 'A refined dark navigation for premium brands and studios.', componentType: 'Navigation', variant: 'dark', props: { brand: 'ATELIER', logoUrl: '/', links: sitePartLinks, buttonLabel: 'Enquire', buttonUrl: '#contact', background: '#101827', textColor: '#ffffff', sticky: false } },
  { id: 'header-corporate', kind: 'header', name: 'Corporate', description: 'A restrained business header with clear navigation and contact action.', componentType: 'Navigation', variant: 'corporate', props: { brand: 'Company name', logoUrl: '/', links: sitePartLinks, buttonLabel: 'Contact sales', buttonUrl: '#contact', background: '#ffffff', textColor: '#183153', sticky: true } },
  { id: 'header-ecommerce', kind: 'header', name: 'E-commerce', description: 'A storefront-friendly header with compact navigation and a strong action.', componentType: 'Navigation', variant: 'ecommerce', props: { brand: 'STORE', logoUrl: '/', links: [{ label: 'Shop', url: '#shop' }, { label: 'Collections', url: '#collections' }, { label: 'About', url: '#about' }], buttonLabel: 'View basket', buttonUrl: '#cart', background: '#ffffff', textColor: '#111827', sticky: true } },
  { id: 'header-agency', kind: 'header', name: 'Agency', description: 'A bold studio-style header with confident typography and contrast.', componentType: 'Navigation', variant: 'agency', props: { brand: 'STUDIO / 01', logoUrl: '/', links: sitePartLinks, buttonLabel: 'Start a project', buttonUrl: '#contact', background: '#111827', textColor: '#ffffff', sticky: false } },
  { id: 'header-compact', kind: 'header', name: 'Compact', description: 'A low-profile sticky navigation for content-heavy websites.', componentType: 'Navigation', variant: 'compact', props: { brand: 'Your brand', logoUrl: '/', links: sitePartLinks, buttonLabel: 'Contact', buttonUrl: '#contact', background: '#ffffff', textColor: '#172438', sticky: true } },
  { id: 'header-mobile-first', kind: 'header', name: 'Mobile-first', description: 'A simplified navigation that prioritises the mobile menu pattern.', componentType: 'Navigation', variant: 'mobile-first', props: { brand: 'Your brand', logoUrl: '/', links: sitePartLinks, buttonLabel: 'Get started', buttonUrl: '#contact', background: '#f8fafc', textColor: '#172438', sticky: true } },
  { id: 'footer-minimal', kind: 'footer', name: 'Minimal', description: 'A simple brand signature with essential links and copyright.', componentType: 'FooterSection', variant: 'minimal', props: { brand: 'Your brand', description: 'A short description of your business and what you stand for.', links: sitePartFooterLinks, copyright: '© Your business. All rights reserved.', background: '#ffffff', textColor: '#334155' } },
  { id: 'footer-columns', kind: 'footer', name: 'Multi-column', description: 'A spacious footer with a clear brand area and grouped links.', componentType: 'FooterSection', variant: 'columns', props: { brand: 'Your brand', description: 'Useful information for customers and partners.', links: [{ label: 'Company', url: '#about' }, { label: 'Services', url: '#services' }, { label: 'Resources', url: '#resources' }, { label: 'Contact', url: '#contact' }], copyright: '© Your business. All rights reserved.', background: '#f8fafc', textColor: '#172438' } },
  { id: 'footer-agency', kind: 'footer', name: 'Agency', description: 'A bold studio footer with oversized brand treatment.', componentType: 'FooterSection', variant: 'agency', props: { brand: 'STUDIO / 01', description: 'Independent thinking. Thoughtful digital work.', links: sitePartFooterLinks, copyright: '© Studio. All rights reserved.', background: '#111827', textColor: '#ffffff' } },
  { id: 'footer-contact', kind: 'footer', name: 'Contact-focused', description: 'A practical footer that puts the next conversation first.', componentType: 'FooterSection', variant: 'contact', props: { brand: 'Let’s talk.', description: 'Have a question or a project in mind? Get in touch and we’ll help you find the right next step.', links: [{ label: 'Email us', url: 'mailto:hello@example.com' }, { label: 'Call us', url: 'tel:+27000000000' }, { label: 'Contact form', url: '#contact' }], copyright: '© Your business. All rights reserved.', background: '#172438', textColor: '#ffffff' } },
  { id: 'footer-dark', kind: 'footer', name: 'Dark premium', description: 'A restrained dark footer for premium and professional brands.', componentType: 'FooterSection', variant: 'dark', props: { brand: 'Your brand', description: 'A concise statement of what your business stands for.', links: sitePartFooterLinks, copyright: '© Your business. All rights reserved.', background: '#0b1220', textColor: '#f8fafc' } },
  { id: 'footer-ecommerce', kind: 'footer', name: 'E-commerce', description: 'A storefront footer with quick links to customer information.', componentType: 'FooterSection', variant: 'ecommerce', props: { brand: 'STORE', description: 'Helpful information for a confident shopping experience.', links: [{ label: 'Shipping', url: '#shipping' }, { label: 'Returns', url: '#returns' }, { label: 'Support', url: '#support' }, { label: 'Contact', url: '#contact' }], copyright: '© Store. All rights reserved.', background: '#ffffff', textColor: '#111827' } },
  { id: 'footer-social', kind: 'footer', name: 'Social links', description: 'A compact social-first footer with a short brand statement.', componentType: 'FooterSection', variant: 'social', props: { brand: 'Your brand', description: 'Follow along for updates, news and new work.', links: [{ label: 'Instagram', url: '#' }, { label: 'Facebook', url: '#' }, { label: 'LinkedIn', url: '#' }, { label: 'YouTube', url: '#' }], copyright: '© Your business. All rights reserved.', background: '#f1f5f9', textColor: '#172438' } },
  { id: 'footer-centered', kind: 'footer', name: 'Centered', description: 'A centered, balanced footer for simple landing pages.', componentType: 'FooterSection', variant: 'centered', props: { brand: 'Your brand', description: 'A short line about your business.', links: sitePartFooterLinks, copyright: '© Your business. All rights reserved.', background: '#ffffff', textColor: '#334155' } },
  { id: 'footer-sitemap', kind: 'footer', name: 'Sitemap', description: 'A link-rich footer for larger websites with more destinations.', componentType: 'FooterSection', variant: 'sitemap', props: { brand: 'Your brand', description: 'Explore the website and find the information you need.', links: [{ label: 'Home', url: '/' }, { label: 'About', url: '#about' }, { label: 'Services', url: '#services' }, { label: 'Portfolio', url: '#portfolio' }, { label: 'Resources', url: '#resources' }, { label: 'FAQ', url: '#faq' }, { label: 'Privacy', url: '/privacy' }, { label: 'Contact', url: '#contact' }], copyright: '© Your business. All rights reserved.', background: '#101827', textColor: '#ffffff' } },
  { id: 'footer-compact', kind: 'footer', name: 'Compact', description: 'A small, low-profile footer for short pages and landing sites.', componentType: 'FooterSection', variant: 'compact', props: { brand: 'Your brand', description: '', links: sitePartFooterLinks, copyright: '© Your business.', background: '#f8fafc', textColor: '#334155' } },
];
